import { db } from '../db'
import { parseReply, type Plan, type Message, type Reply } from './domain'
export interface CoachState {
 version: 1; welcomed?: boolean; consent: boolean; autoDaily: boolean; showDaily: boolean; model: string; answers: number;
 messages: Message[]; pending?: Extract<Reply, { kind: 'question' }>; draft?: Plan; consulted: boolean;
 daily?: { key: string; plan: Plan }; lastDailyAttempt?: string; applied?: string;
}
const KEY = 'gritset.ai.coach.v1'
export function initialCoach(): CoachState { return { version: 1, consent: false, autoDaily: false, showDaily: false, model: '', answers: 0, messages: [], consulted: false } }
export function loadCoach(): CoachState {
 try {
  const raw = localStorage.getItem(KEY) || 'null'
  if (raw.length > 2000000) return initialCoach()
  const v = JSON.parse(raw)
  if (v?.version !== 1 || !Number.isInteger(v.answers) || v.answers < 0 || v.answers > 5) return initialCoach()
  for (const k of ['consent', 'autoDaily', 'showDaily', 'consulted']) if (typeof v[k] !== 'boolean') return initialCoach()
  if (typeof v.model !== 'string' || v.model.length > 200 || !Array.isArray(v.messages) || v.messages.length > 200) return initialCoach()
  const bounded = (s: unknown, max: number) => typeof s === 'string' && s.length <= max
  const messages: Message[] = v.messages.map((m: Message) => {
   if (!m || !['user', 'assistant'].includes(m.role) || !bounded(m.text, 10000) || (m.intent !== undefined && !['start', 'answer', 'clarify', 'revise', 'daily'].includes(m.intent))) throw new Error('INVALID_STATE')
   return { role: m.role, text: m.text, ...(m.intent ? { intent: m.intent } : {}) }
  })
  // Structural validation now; actual catalog membership is rechecked transactionally on apply.
  const validatePlan = (p: Plan): Plan => {
   const catalog = p.routines.flatMap(r => r.exercises.map(e => ({ id: e.exerciseId })))
   const parsed = parseReply(JSON.stringify(p), catalog as Parameters<typeof parseReply>[1], 5)
   if (parsed.kind !== 'plan') throw new Error('INVALID_STATE')
   return parsed
  }
  const result: CoachState = { version: 1, consent: v.consent, autoDaily: v.autoDaily, showDaily: v.showDaily, consulted: v.consulted, model: v.model, answers: v.answers, messages }
  if (v.draft !== undefined) result.draft = validatePlan(v.draft)
  if (v.pending !== undefined) {
   const pending = parseReply(JSON.stringify(v.pending), [], 0)
   if (pending.kind !== 'question') throw new Error('INVALID_STATE')
   result.pending = pending
  }
  if (v.daily !== undefined) {
   if (!bounded(v.daily.key, 1000000)) throw new Error('INVALID_STATE')
   result.daily = { key: v.daily.key, plan: validatePlan(v.daily.plan) }
  }
  for (const k of ['lastDailyAttempt', 'applied'] as const) if (v[k] !== undefined) {
   if (!bounded(v[k], 1000000)) throw new Error('INVALID_STATE')
   result[k] = v[k]
  }
  if (v.welcomed !== undefined) { if (typeof v.welcomed !== 'boolean') throw new Error('INVALID_STATE'); result.welcomed = v.welcomed }
  return result
 } catch { /* Keep corrupt data untouched; never display or apply it. */ }
 return initialCoach()
}
// Keep authorization generations separate from the coach schema and conversation saves.
const ACCESS_KEY = 'gritset.ai.coach.accessRevision.v1'
let accessRevision = 0
let accessSnapshot: string | undefined
function accessSignature(raw: string | null): string {
 try { const v = JSON.parse(raw || 'null'); return JSON.stringify([v?.consent === true, typeof v?.model === 'string' ? v.model : '']) } catch { return JSON.stringify([false, '']) }
}
function persistedRevision(): number {
 const value = Number(localStorage.getItem(ACCESS_KEY)); return Number.isSafeInteger(value) && value >= 0 ? value : 0
}
function advanceAccessRevision(): void {
 accessRevision = Math.max(accessRevision, persistedRevision()) + 1
 localStorage.setItem(ACCESS_KEY, String(accessRevision))
}
export function getCoachAccessRevision(): number {
 accessRevision = Math.max(accessRevision, persistedRevision())
 const signature = accessSignature(localStorage.getItem(KEY))
 if (accessSnapshot !== undefined && accessSnapshot !== signature) advanceAccessRevision()
 accessSnapshot = signature
 return accessRevision
}
window.addEventListener('gritset-coach', () => { getCoachAccessRevision() })
window.addEventListener('storage', event => {
 // Use event payloads: current storage may already contain a later regrant.
 if ((event.key === KEY && accessSignature(event.oldValue) !== accessSignature(event.newValue)) || (event.key === null && accessSnapshot !== undefined && accessSnapshot !== accessSignature(null))) advanceAccessRevision()
 if (event.key === KEY || event.key === ACCESS_KEY || event.key === null) getCoachAccessRevision()
})
export function saveCoach(v: CoachState): void { getCoachAccessRevision(); localStorage.setItem(KEY, JSON.stringify(v)); window.dispatchEvent(new Event('gritset-coach')) }
export async function applyDraft(plan: Plan): Promise<number[]> {
 return db.transaction('rw', db.routines, db.exercises, async () => {
  const validated = parseReply(JSON.stringify(plan), await db.exercises.toArray(), 5) as Plan
  if (validated.routines.some(r => r.exercises.some(e => e.targetWeight === null))) throw new Error('UNKNOWN_LOAD')
  const existing = await db.routines.toArray()
  const order = existing.reduce((max, r) => Math.max(max, r.order), -1) + 1
  return db.routines.bulkAdd(validated.routines.map((r, i) => ({ name: r.name, order: order + i, exercises: r.exercises.map(e => ({ exerciseId: e.exerciseId, targetWeight: e.targetWeight!, targetReps: e.targetReps, targetSets: e.targetSets, restSeconds: e.restSeconds })) })), { allKeys: true })
 })
}
