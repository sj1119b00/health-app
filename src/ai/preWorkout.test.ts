import { beforeEach, expect, it, vi } from 'vitest'
import { reviewPreWorkout, authorizeTrainerApply } from './preWorkout'
import { initialCoach, saveCoach } from './storage'
import type { Provider } from './controller'
const connection = { supported: true, connected: true, planEnabled: true, account: 'a' }
const context = { routine: { id: 1, name: 'A' }, entries: [{ exerciseId: 1, targetWeight: 20, targetReps: 10, restSeconds: 90, sets: [null, null], drafts: [{ weight: 20, reps: 10 }, { weight: 25, reps: 8 }] }], catalog: [{ id: 1, name: 'Bench', equipment: 'barbell' }, { id: 2, name: 'Pushup', equipment: 'bodyweight' }], localSuggestions: [], recentSessions: [], suggestWeight: true }
function provider(raw = '{"kind":"no_change"}'): Provider { return { getChatGPTConnection: vi.fn().mockResolvedValue(connection), requestChatGPT: vi.fn().mockResolvedValue(raw), listChatGPTModels: vi.fn().mockResolvedValue([{ slug: 'real', displayName: 'Real' }]), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn() } }
beforeEach(() => { localStorage.clear(); saveCoach({ ...initialCoach(), consent: true, model: 'real' }) })
it('sends selected routine and local recommendations through the selected subscription model, accepts explicit no_change', async () => {
 const p = provider(); expect(await reviewPreWorkout(context, p)).toEqual({ kind: 'no_change' })
 expect(p.requestChatGPT).toHaveBeenCalledWith(expect.stringContaining('localSuggestions'), 'real')
 expect(vi.mocked(p.requestChatGPT).mock.calls[0][0]).toContain('one short sentence')
 expect(vi.mocked(p.requestChatGPT).mock.calls[0][0]).toContain('80 characters')
 expect(vi.mocked(p.requestChatGPT).mock.calls[0][0]).toContain('40 characters in Korean')
})
it('canonicalizes entirely unchanged targets to no_change', async () => {
 const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: context.entries[0].drafts, reason: 'Already appropriate' }] }); expect(await reviewPreWorkout(context, provider(raw))).toEqual({ kind: 'no_change' })
})
it('never sends without consent or connection; preserves legacy path', async () => {
 const p = provider(); saveCoach(initialCoach()); expect(await reviewPreWorkout(context, p)).toEqual({ kind: 'legacy' }); expect(p.requestChatGPT).not.toHaveBeenCalled()
 saveCoach({ ...initialCoach(), consent: true, model: 'real' }); vi.mocked(p.getChatGPTConnection).mockResolvedValue({ ...connection, connected: false }); expect(await reviewPreWorkout(context, p)).toEqual({ kind: 'legacy' }); expect(p.requestChatGPT).not.toHaveBeenCalled()
})
it.each(['{"kind":"no_change","changes":[]}', '{"kind":"delete"}', '{"kind":"changes","changes":[{"type":"update","exerciseId":1,"targets":[{"weight":9999,"reps":10}],"reason":"x"}]}', '{"kind":"changes","changes":[{"type":"add","exerciseId":99,"targets":[{"weight":20,"reps":10}],"reason":"x"}]}', '{"kind":"changes","changes":[{"type":"update","exerciseId":1,"targets":[{"weight":20,"reps":10}],"reason":"https://evil.test"}]}'])('rejects invalid / smuggled / unsafe responses: %s', async raw => {
 await expect(reviewPreWorkout(context, provider(raw))).rejects.toThrow()
})
it.each(['Recovery improved 90%', 'Strength rose ２０%', 'Readiness is ²', 'Recovery % improved'])('rejects unsupported numerical reason claims: %s', async reason => {
 const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 22.5, reps: 8 }], reason }] })
 await expect(reviewPreWorkout(context, provider(raw))).rejects.toThrow('INVALID_RESPONSE')
})
it('canonicalizes unchanged targets regardless of draft property order', async () => {
 const entries = [{ ...context.entries[0], drafts: [{ reps: 10, weight: 20 }, { reps: 8, weight: 25 }] }]
 const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: context.entries[0].drafts, reason: 'Already appropriate' }] })
 expect(await reviewPreWorkout({ ...context, entries }, provider(raw))).toEqual({ kind: 'no_change' })
})
it('returns complete before/after targets without mutating baseline', async () => {
 const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 22.5, reps: 8 }], reason: 'Recent performance' }, { type: 'add', exerciseId: 2, targets: [{ weight: 0, reps: 12 }], reason: 'Accessory' }] })
 const result = await reviewPreWorkout(context, provider(raw)); expect(result.kind).toBe('changes'); expect(context.entries[0].drafts[1].weight).toBe(25)
})
it('rejects modifications to drop targets and disabled weight suggestions', async () => {
 const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 30, reps: 8 }], reason: 'Adjustment' }] })
 await expect(reviewPreWorkout({ ...context, suggestWeight: false }, provider(raw))).rejects.toThrow()
 await expect(reviewPreWorkout({ ...context, entries: [{ ...context.entries[0], drafts: [{ weight: 20, reps: 10, drops: [{ weight: 20, reps: 10 }, { weight: 10, reps: 10 }] }] }] }, provider(raw))).rejects.toThrow()
})
it('rejects revoked consent / changed identity after inference', async () => {
 const p = provider(); vi.mocked(p.getChatGPTConnection).mockResolvedValueOnce(connection).mockResolvedValue({ ...connection, account: 'b' }); await expect(reviewPreWorkout(context, p)).rejects.toThrow()
 const q = provider(); vi.mocked(q.requestChatGPT).mockImplementation(async () => { saveCoach(initialCoach()); return '{"kind":"no_change"}' }); await expect(reviewPreWorkout(context, q)).rejects.toThrow()
})
it('revalidates consent before applying a previously reviewed proposal', async () => {
 const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 22.5, reps: 8 }], reason: 'Recent performance' }] })
 const result = await reviewPreWorkout(context, provider(raw))
 expect(result.kind).toBe('changes')
 if (result.kind !== 'changes') throw new Error('Expected proposal')
 saveCoach(initialCoach())
 await expect(authorizeTrainerApply(result.changes)).rejects.toThrow('CONSENT_CHANGED')
})
it('allows the real subscription discovery and response a bounded minute before timeout', async () => {
 vi.useFakeTimers()
 try {
  const p = provider(); vi.mocked(p.getChatGPTConnection).mockImplementation(() => new Promise(() => {}))
  const settled = vi.fn(); const task = reviewPreWorkout(context, p).then(settled, settled)
  await vi.advanceTimersByTimeAsync(30001); expect(settled).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(30000); await task; expect(settled).toHaveBeenCalledTimes(1)
 } finally { vi.useRealTimers() }
})
it('bounds hung connection and inference and supports abort', async () => {
 vi.useFakeTimers()
 try { const p = provider(); vi.mocked(p.getChatGPTConnection).mockImplementation(() => new Promise(() => {})); const promise = reviewPreWorkout(context, p, { timeoutMs: 20 }); const assertion = expect(promise).rejects.toThrow('TIMEOUT'); await vi.advanceTimersByTimeAsync(21); await assertion
 const abort = new AbortController(); const q = provider(); const task = reviewPreWorkout(context, q, { signal: abort.signal }); abort.abort(); await expect(task).rejects.toThrow('CANCELLED')
 } finally { vi.useRealTimers() }
})
