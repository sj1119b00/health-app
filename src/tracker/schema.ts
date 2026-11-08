import { FIELD_TYPES, MAX_FIELDS, TRACKER_ICONS, TRACKER_KINDS, type FieldType, type Tracker, type TrackerField, type TrackerGoal, type TrackerIcon, type TrackerKind, type TrackerSpec } from './types'
import type { ChangeRow, Fact } from '../chat/types'

/**
 * 기록장 설계도 검사(스펙 17.3). AI는 칸 구성(JSON)만 낸다 — 실행 코드는 없다. 앱이 엄격히 검사하고, 칸 key(f1…)는 앱이 만든다.
 * 목표 값은 모델이 지어내지 않는다: 이번 대화에서 사용자가 말한 숫자(user) 또는 앱 계산 id(calc:*)만. 둘 다 아니면 목표 없이.
 */
export interface SchemaCtx { userTexts: string[]; facts: Record<string, Fact> }
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
// eslint-disable-next-line no-control-regex
const UNSAFE = /[<>{}\u0000-\u001f`|]|https?:|javascript:|data:|www\.|=>/i
function label(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s && s.length <= max && !UNSAFE.test(s) ? s : null
}
const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

function field(v: unknown, i: number, entryMode: 'multi' | 'daily', key: string): TrackerField | null {
  if (!isObj(v)) return null
  const name = label(v.name, 20), type = v.type as FieldType
  if (!name || !FIELD_TYPES.includes(type)) return null
  const f: TrackerField = { key, name, type, required: typeof v.required === 'boolean' ? v.required : i === 0 }
  if (type === 'number') {
    if (v.unit !== undefined) { const u = label(v.unit, 6); if (!u) return null; f.unit = u }
    if (v.min !== undefined) { if (!fin(v.min)) return null; f.min = v.min as number }
    if (v.max !== undefined) { if (!fin(v.max)) return null; f.max = v.max as number }
    if (f.min !== undefined && f.max !== undefined && f.min >= f.max) return null
    if (v.decimals !== undefined) { if (![0, 1, 2].includes(v.decimals as number)) return null; f.decimals = v.decimals as 0 | 1 | 2 }
    const summary = v.summary ?? (entryMode === 'daily' ? 'last' : 'sum')
    if (!['sum', 'avg', 'last'].includes(summary as string)) return null
    f.summary = summary as TrackerField['summary']
  }
  if (type === 'choice') {
    if (!Array.isArray(v.options) || v.options.length < 2 || v.options.length > 8) return null
    const opts = v.options.map((o) => label(o, 20))
    if (opts.some((o) => !o) || new Set(opts).size !== opts.length) return null
    f.options = opts as string[]
  }
  return f
}

function goal(v: unknown, fields: TrackerField[], ctx: SchemaCtx): TrackerGoal | undefined {
  if (!isObj(v)) return undefined
  const target = typeof v.field === 'number' ? fields[v.field] : fields.find((f) => f.key === v.field)
  if (!target || target.type !== 'number' || target.hidden) return undefined
  const per = v.per === 'week' ? 'week' : 'day'
  if (typeof v.calc === 'string') {
    const fact = ctx.facts[v.calc]
    if (!v.calc.startsWith('calc:') || !fact) return undefined
    return { key: target.key, per, lo: fact.value, ...(fact.hi !== undefined ? { hi: fact.hi } : {}), source: 'calc', calcId: v.calc }
  }
  if (fin(v.value) && (v.value as number) > 0) {
    const said = ctx.userTexts.join('\n'), n = String(v.value)
    if (!said.includes(n)) return undefined
    return { key: target.key, per, lo: v.value as number, source: 'user' }
  }
  return undefined
}

export function parseTrackerSpec(v: unknown, ctx: SchemaCtx): TrackerSpec | null {
  if (!isObj(v) || Object.keys(v).some((k) => !['t', 'name', 'icon', 'kind', 'entryMode', 'fields', 'goal'].includes(k))) return null
  const name = label(v.name, 20)
  if (!name || !TRACKER_ICONS.includes(v.icon as TrackerIcon) || !TRACKER_KINDS.includes(v.kind as TrackerKind)) return null
  const entryMode = v.entryMode === 'daily' ? 'daily' : 'multi'
  if (!Array.isArray(v.fields) || !v.fields.length || v.fields.length > MAX_FIELDS) return null
  const fields = v.fields.map((f, i) => field(f, i, entryMode, `f${i + 1}`))
  if (fields.some((f) => !f) || new Set(fields.map((f) => f!.name)).size !== fields.length) return null
  const g = goal(v.goal, fields as TrackerField[], ctx)
  return { name, icon: v.icon as TrackerIcon, kind: v.kind as TrackerKind, entryMode, fields: fields as TrackerField[], ...(g ? { goal: g } : {}) }
}

/**
 * 이미 있는 기록장 바꾸기(스펙 17.2-5): 이름·칸 이름·칸 추가·칸 빼기(지우지 않고 숨김 — 이전 기록 보존)·단위·목표.
 * 바뀌는 게 없으면 null. 삭제는 AI가 제안하지 않는다(사용자가 기록장 화면에서 직접).
 */
export function parseTrackerChange(v: unknown, t: Tracker, ctx: SchemaCtx): { next: TrackerSpec; rows: ChangeRow[] } | null {
  if (!isObj(v) || Object.keys(v).some((k) => !['t', 'trackerUid', 'name', 'renameFields', 'addFields', 'removeFields', 'unitFields', 'goal'].includes(k))) return null
  const fields = t.fields.map((f) => ({ ...f }))
  const rows: ChangeRow[] = []
  let name = t.name
  if (v.name !== undefined) { const n = label(v.name, 20); if (!n) return null; if (n !== t.name) { rows.push({ kind: 'tracker', from: t.name, to: n }); name = n } }
  const list = (x: unknown) => (x === undefined ? [] : Array.isArray(x) ? x : null)
  const renames = list(v.renameFields), adds = list(v.addFields), removes = list(v.removeFields), units = list(v.unitFields)
  if (!renames || !adds || !removes || !units) return null
  for (const r of renames) {
    if (!isObj(r)) return null
    const f = fields.find((x) => x.key === r.key && !x.hidden), n = label(r.name, 20)
    if (!f || !n) return null
    if (n !== f.name) { rows.push({ kind: 'rename', key: f.key, from: f.name, to: n }); f.name = n }
  }
  for (const r of units) {
    if (!isObj(r)) return null
    const f = fields.find((x) => x.key === r.key && !x.hidden && x.type === 'number'), u = label(r.unit, 6)
    if (!f || !u) return null
    if (u !== f.unit) { rows.push({ kind: 'unit', key: f.key, from: f.unit ?? '', to: u }); f.unit = u }
  }
  for (const k of removes) {
    const f = fields.find((x) => x.key === k && !x.hidden)
    if (!f) return null
    f.hidden = true; rows.push({ kind: 'remove', key: f.key, from: f.name })
  }
  let next = Math.max(0, ...fields.map((f) => Number(f.key.slice(1)) || 0))
  for (const a of adds) {
    const f = field(a, 1, t.entryMode, `f${++next}`)
    if (!f) return null
    fields.push(f); rows.push({ kind: 'add', key: f.key, to: f.name })
  }
  const visible = fields.filter((f) => !f.hidden)
  if (!visible.length || visible.length > MAX_FIELDS || new Set(visible.map((f) => f.name)).size !== visible.length) return null
  let g = t.goal && !fields.find((f) => f.key === t.goal!.key)?.hidden ? t.goal : undefined
  if (v.goal !== undefined) {
    const ng = v.goal === null ? undefined : goal(v.goal, fields, ctx)
    if (JSON.stringify(ng ?? null) !== JSON.stringify(g ?? null)) { rows.push({ kind: 'goal', from: g ? String(g.lo) : '', to: ng ? String(ng.lo) : '' }); g = ng }
  }
  if (!rows.length) return null
  return { next: { name, icon: t.icon, kind: t.kind, entryMode: t.entryMode, fields, ...(g ? { goal: g } : {}) }, rows }
}
