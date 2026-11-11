import Dexie from 'dexie'
import { db } from '../db'
import { loadCoach, getCoachAccessRevision } from '../ai/storage'
import { getChatGPTConnection, type ChatGPTConnection } from '../lib/chatgptNative'
import type { Routine, RoutineExercise } from '../types'
import type { AgentAction, AgentPreview } from './types'

const TTL = 5 * 60 * 1000
const fail = (): never => { throw new Error('AGENT_ACTION_REJECTED') }
function clone<T>(value: T): T {
  if (Array.isArray(value)) return value.map(v => clone(v)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)])) as T
  return value
}
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) return fail()
  if (Reflect.ownKeys(value).some(k => typeof k !== 'string' || !keys.includes(k))) return fail()
  if (Object.values(Object.getOwnPropertyDescriptors(value)).some(d => !('value' in d))) return fail()
  return value as Record<string, unknown>
}
function number(value: unknown, min: number, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))) return fail()
  return value
}
function array(value: unknown, max: number): asserts value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || !value.length || value.length > max) return fail()
  const keys = Reflect.ownKeys(value)
  if (keys.length !== value.length + 1 || keys.some(k => k !== 'length' && (typeof k !== 'string' || !/^(0|[1-9]\d*)$/.test(k) || Number(k) >= value.length))) return fail()
  if (Object.values(Object.getOwnPropertyDescriptors(value)).some(d => !('value' in d))) return fail()
}
function targets(value: unknown, drops = false): void {
  const v = object(value, drops ? ['weight', 'reps'] : ['weight', 'reps', 'drops'])
  number(v.weight, 0, 500); number(v.reps, 1, 100, true)
  if (v.drops !== undefined) {
    array(v.drops, 10)
    v.drops.forEach(d => targets(d, true))
  }
}
function validate(input: AgentAction): AgentAction {
  const a = object(input, ['kind', 'operation', 'routineId', 'name', 'exercises'])
  if (a.kind !== 'action' || !['create', 'update', 'delete'].includes(a.operation as string)) return fail()
  if (a.operation === 'create') { if ('routineId' in a || a.name === undefined || a.exercises === undefined) return fail() }
  else number(a.routineId, 1, Number.MAX_SAFE_INTEGER, true)
  if (a.operation === 'delete' && ('name' in a || 'exercises' in a)) return fail()
  if (a.operation === 'update' && a.name === undefined && a.exercises === undefined) return fail()
  if ('name' in a && (typeof a.name !== 'string' || !a.name.trim() || a.name.length > 120)) return fail()
  if ('exercises' in a) {
    array(a.exercises, 50)
    const ids = new Set<number>()
    for (const entry of a.exercises) {
      const e = object(entry, ['exerciseId', 'targetWeight', 'targetReps', 'targetSets', 'restSeconds', 'setTargets'])
      const id = number(e.exerciseId, 1, Number.MAX_SAFE_INTEGER, true)
      if (ids.has(id)) return fail()
      ids.add(id)
      number(e.targetWeight, 0, 500); number(e.targetReps, 1, 100, true)
      number(e.targetSets, 1, 20, true); number(e.restSeconds, 0, 900, true)
      if ('setTargets' in e) {
        array(e.setTargets, 20)
        if (e.setTargets.length !== e.targetSets) return fail()
        e.setTargets.forEach(s => targets(s))
        const first = e.setTargets[0] as { weight: number; reps: number }
        if (first.weight !== e.targetWeight || first.reps !== e.targetReps) return fail()
      }
    }
  }
  return clone(input)
}
function fingerprint(value: unknown): string {
  const encode = (v: unknown): unknown => {
    if (Array.isArray(v)) return ['array', v.map(encode)]
    if (v && typeof v === 'object') return ['object', Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, encode(x)])]
    return [typeof v, String(v)]
  }
  return JSON.stringify(encode(value))
}

/** The model receives neither this registry nor approval callbacks. Only trusted UI calls execute. */
export function createAgentActionExecutor(provider: () => Promise<ChatGPTConnection> = getChatGPTConnection) {
  type Pending = { preview: AgentPreview; account: string; accessRevision: number; catalog: string; valid: boolean; used: boolean; epoch: number }
  const pending = new Map<string, Pending>()
  let epoch = 0
  async function capability(): Promise<string> {
    if (loadCoach().consent !== true) return fail()
    const c = await provider()
    if (loadCoach().consent !== true || c.supported !== true || c.connected !== true || c.planEnabled !== true || typeof c.account !== 'string' || !c.account.trim()) return fail()
    if (typeof c.registrationId !== 'string' || !c.registrationId) return fail()
    return JSON.stringify([c.account, c.registrationId])
  }
  async function catalog(exercises: RoutineExercise[]): Promise<string> {
    const rows = await db.exercises.bulkGet(exercises.map(e => e.exerciseId))
    if (rows.some(r => !r)) return fail()
    return fingerprint(rows)
  }
  /**
   * baseline = 제안을 만들 때 본 루틴(기준 스냅샷). 주면 DB의 지금 루틴과 지문을 비교해, 그 사이 사용자가 고쳤으면
   * 적용하지 않고 ROUTINE_CHANGED를 던진다 — 제안 뒤에 고친 내용이 덮어써지지 않게(스펙 8장).
   */
  async function prepareAgentAction(input: AgentAction, opts: { baseline?: Routine } = {}): Promise<AgentPreview> {
    const action = validate(input)
    const startEpoch = epoch
    const accessRevision = getCoachAccessRevision()
    const account = await capability()
    const before = action.routineId === undefined ? undefined : await db.routines.get(action.routineId)
    if (action.operation !== 'create' && (!before || before.aiArchived)) return fail()
    if (opts.baseline !== undefined && fingerprint(before) !== fingerprint(opts.baseline)) throw new Error('ROUTINE_CHANGED')
    const exercises = action.exercises ?? before?.exercises ?? []
    const catalogSnapshot = await catalog(exercises)
    const after: Routine | undefined = action.operation === 'delete' ? undefined : {
      ...(before ?? { order: ((await db.routines.orderBy('order').last())?.order ?? -1) + 1 }),
      name: action.name ?? before!.name, exercises: clone(exercises),
    }
    if (await capability() !== account || epoch !== startEpoch || accessRevision !== getCoachAccessRevision()) return fail()
    const preview: AgentPreview = { id: crypto.randomUUID(), action, title: `${action.operation}: ${action.name ?? before?.name ?? ''}`, ...(before ? { before } : {}), ...(after ? { after } : {}), expiresAt: Date.now() + TTL }
    for (const [id, p] of pending) if (p.preview.expiresAt <= Date.now()) pending.delete(id)
    pending.set(preview.id, { preview: clone(preview), account, accessRevision, catalog: catalogSnapshot, valid: true, used: false, epoch })
    return clone(preview)
  }
  async function executeAgentAction(previewId: string): Promise<number | undefined> {
    const p = pending.get(previewId)
    if (!p || p.used) return fail()
    p.used = true // Consume synchronously, including failures and concurrent double-clicks.
    const check = () => { if (!p.valid || p.epoch !== epoch || p.accessRevision !== getCoachAccessRevision() || p.preview.expiresAt <= Date.now()) return fail() }
    try {
      check()
      if (await capability() !== p.account) return fail()
      check()
      return await db.transaction('rw', [db.routines, db.exercises], async () => {
        const { action, before, after } = p.preview
        const current = action.routineId === undefined ? undefined : await db.routines.get(action.routineId)
        if (fingerprint(current) !== fingerprint(before) || current?.aiArchived) return fail()
        if (await catalog(action.exercises ?? current?.exercises ?? []) !== p.catalog) return fail()
        // Keep IndexedDB alive during the native round-trip; check after every await.
        if (await Dexie.waitFor(capability()) !== p.account) return fail()
        check()
        if (action.operation === 'delete') {
          await db.routines.put({ ...current!, aiArchived: true, aiArchivedAt: new Date().toISOString() })
          return action.routineId
        }
        const routine = clone(after!)
        if (action.operation === 'create') routine.order = ((await db.routines.orderBy('order').last())?.order ?? -1) + 1
        check()
        return db.routines.put(routine)
      })
    } finally { pending.delete(previewId) }
  }
  function cancelAgentAction(id: string): void { const p = pending.get(id); if (p) p.valid = false; pending.delete(id) }
  function invalidateAgentActions(): void { epoch++; pending.clear() }
  return { prepareAgentAction, executeAgentAction, cancelAgentAction, invalidateAgentActions }
}
const executor = createAgentActionExecutor()
export const { prepareAgentAction, executeAgentAction, cancelAgentAction, invalidateAgentActions } = executor

/** 루틴 지문(적용 직후 상태를 기억해 두었다가 되돌리기 전에 비교) */
export function routineFingerprint(r: Routine | undefined): string { return fingerprint(r) }
/**
 * 되돌리기 신뢰 경로(스펙 8장 4). 현재 루틴이 적용 직후 그대로일 때만 before로 되돌린다 — 그 사이 사용자가 또 고쳤으면 ROUTINE_CHANGED.
 * ChatGPT 연결·동의 검사 없이 동작한다(되돌리기는 항상 되어야 한다). 새 루틴(before 없음)은 보관 처리 — 운동 기록은 그대로.
 */
export async function restoreRoutineSnapshot(before: Routine | undefined, after: { routineId: number; fingerprint: string }): Promise<'restored' | 'archived'> {
  return db.transaction('rw', db.routines, async () => {
    const cur = await db.routines.get(after.routineId)
    if (!cur || fingerprint(cur) !== after.fingerprint) throw new Error('ROUTINE_CHANGED')
    if (!before) { await db.routines.put({ ...cur, aiArchived: true, aiArchivedAt: new Date().toISOString() }); return 'archived' as const }
    if (before.id !== after.routineId) throw new Error('ROUTINE_CHANGED')
    await db.routines.put(clone(before))
    return 'restored' as const
  })
}
