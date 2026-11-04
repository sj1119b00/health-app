import { beforeEach, expect, it, vi } from 'vitest'
import { authorizeTrainerApply, reviewPreWorkout } from './preWorkout'
import { initialCoach, saveCoach } from './storage'
import type { Provider } from './controller'
const context = { routine: {}, entries: [{ exerciseId: 1, targetWeight: 20, targetReps: 10, restSeconds: 90, sets: [null], drafts: [{ weight: 20, reps: 10 }] }], catalog: [{ id: 1, name: 'Bench', equipment: 'barbell' }], localSuggestions: [], recentSessions: [], suggestWeight: true }
const raw = JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 25, reps: 8 }], reason: 'Recent performance' }] })
const grant = () => saveCoach({ ...initialCoach(), consent: true, model: 'real' })
const cycle = () => { saveCoach(initialCoach()); grant() }
function provider(): Provider { return { getChatGPTConnection: vi.fn().mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a', registrationId: 'generation' }), requestChatGPT: vi.fn().mockResolvedValue(raw), listChatGPTModels: vi.fn().mockResolvedValue([{ slug: 'real', displayName: 'Real' }]), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn() } }
beforeEach(() => { localStorage.clear(); grant() })
it('rejects a late old response after same-model revoke and regrant', async () => {
 const p = provider(); vi.mocked(p.requestChatGPT).mockImplementation(async () => { cycle(); return raw })
 await expect(reviewPreWorkout(context, p)).rejects.toThrow('CONSENT_CHANGED')
})
it('rejects a preview after same-model revoke and regrant before apply', async () => {
 const result = await reviewPreWorkout(context, provider()); if (result.kind !== 'changes') throw new Error('Expected changes')
 cycle(); await expect(authorizeTrainerApply(result.changes)).rejects.toThrow('CONSENT_CHANGED')
})
it('retains the native busy lock after timeout until the old inference settles', async () => {
 vi.useFakeTimers()
 try {
  const p = provider(); let finish!: (raw: string) => void
  vi.mocked(p.requestChatGPT).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const old = reviewPreWorkout(context, p, { timeoutMs: 20 }); const rejected = expect(old).rejects.toThrow('TIMEOUT')
  await vi.advanceTimersByTimeAsync(21); await rejected
  await expect(reviewPreWorkout(context, p)).rejects.toThrow('BUSY')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
  finish(raw); await vi.advanceTimersByTimeAsync(0)
  expect((await reviewPreWorkout(context, p)).kind).toBe('changes')
 } finally { vi.useRealTimers() }
})
it('does not send after revoke and regrant during model discovery', async () => {
 const p = provider(); vi.mocked(p.listChatGPTModels).mockImplementation(async () => { cycle(); return [{ slug: 'real', displayName: 'Real' }] })
 await expect(reviewPreWorkout(context, p)).rejects.toThrow('CONSENT_CHANGED'); expect(p.requestChatGPT).not.toHaveBeenCalled()
})
