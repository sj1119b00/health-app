import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '../db'
import { initialCoach, saveCoach } from '../ai/storage'
import { createAgentActionExecutor } from './actions'
import type { AgentAction } from './types'

vi.mock('../lib/chatgptNative', () => ({ getChatGPTConnection: vi.fn() }))
const ex = { exerciseId: 1, targetWeight: 20, targetReps: 8, targetSets: 3, restSeconds: 90 }
let state = { supported: true, connected: true, planEnabled: true, account: 'account-a', registrationId: 'registration-a' }
const provider = vi.fn(async () => ({ ...state }))
let executor: ReturnType<typeof createAgentActionExecutor>
beforeEach(async () => {
  await db.delete(); await db.open(); localStorage.clear()
  state = { supported: true, connected: true, planEnabled: true, account: 'account-a', registrationId: 'registration-a' }; provider.mockReset(); provider.mockImplementation(async () => ({ ...state }))
  saveCoach({ ...initialCoach(), consent: true })
  await db.exercises.add({ id: 1, name: 'Squat', muscle: '하체', equipment: 'freeweight', incrementKg: 5 })
  await db.routines.add({ id: 1, name: 'Original', order: 0, exercises: [ex] })
  await db.sessions.add({ routineId: 1, date: '2026-01-01', entries: [], note: 'immutable history' })
  await db.bodyMetrics.add({ date: '2026-01-01', weightKg: 70 })
  executor = createAgentActionExecutor(provider)
})
it('requires consent and native capability for previews and performs no write before trusted approval', async () => {
  state.connected = false
  await expect(executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })).rejects.toThrow()
  state.connected = true; saveCoach(initialCoach())
  await expect(executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })).rejects.toThrow()
  saveCoach({ ...initialCoach(), consent: true })
  await executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })
  expect((await db.routines.get(1))?.aiArchived).toBeUndefined()
})
it('rejects a stale baseline without writing: the user edited the routine after the proposal (스펙 8장)', async () => {
  const baseline = (await db.routines.get(1))!
  await db.routines.update(1, { name: 'Edited by user' })
  await expect(executor.prepareAgentAction({ kind: 'action', operation: 'update', routineId: 1, name: 'AI' }, { baseline })).rejects.toThrow('ROUTINE_CHANGED')
  expect((await db.routines.get(1))?.name).toBe('Edited by user')
  const fresh = (await db.routines.get(1))!
  const preview = await executor.prepareAgentAction({ kind: 'action', operation: 'update', routineId: 1, name: 'AI' }, { baseline: fresh })
  await executor.executeAgentAction(preview.id)
  expect((await db.routines.get(1))?.name).toBe('AI')
})
it('creates, updates and archives routines while every protected table remains byte-identical', async () => {
  const protectedRows = async () => JSON.stringify(await Promise.all([db.sessions.toArray(), db.bodyMetrics.toArray(), db.exercises.toArray(), db.settings.toArray()]))
  const before = await protectedRows()
  const create = await executor.prepareAgentAction({ kind: 'action', operation: 'create', name: 'Created', exercises: [ex] })
  const id = await executor.executeAgentAction(create.id)
  expect((await db.routines.get(id!))?.name).toBe('Created')
  const update = await executor.prepareAgentAction({ kind: 'action', operation: 'update', routineId: 1, name: 'Updated' })
  await executor.executeAgentAction(update.id)
  const remove = await executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })
  await executor.executeAgentAction(remove.id)
  expect(await db.routines.get(1)).toMatchObject({ name: 'Updated', aiArchived: true })
  expect(await protectedRows()).toBe(before)
})
it.each([
  { kind: 'action', operation: 'deleteHistory', routineId: 1 },
  { kind: 'action', operation: 'delete', routineId: 1, cascade: true },
  { kind: 'action', operation: 'delete', routineId: 1, approved: true },
  { kind: 'action', operation: 'delete', routineId: 1, sessions: [] },
  { kind: 'action', operation: 'create', name: 'Bad', exercises: [{ ...ex, payload: { deleteSessions: true } }] },
  { kind: 'action', operation: 'create', name: 'Bad', exercises: [{ ...ex, targetWeight: -1 }] },
  { kind: 'action', operation: 'create', name: 'Bad', exercises: [{ ...ex, exerciseId: 999 }] },
  { kind: 'action', operation: 'update', routineId: 999, name: 'Bad' },
  { kind: 'action', operation: 'create', name: 'Bad', exercises: [{ ...ex, setTargets: [{ weight: 10, reps: 8, delete: true }] }] },
])('rejects untrusted schema/catalog: %j', async action => {
  await expect(executor.prepareAgentAction(action as AgentAction)).rejects.toThrow()
})
it('rejects cancel, invalidate, expiry, stale snapshot and replay', async () => {
  const action = { kind: 'action', operation: 'delete', routineId: 1 } as const
  const canceled = await executor.prepareAgentAction(action); executor.cancelAgentAction(canceled.id)
  await expect(executor.executeAgentAction(canceled.id)).rejects.toThrow()
  const invalidated = await executor.prepareAgentAction(action); executor.invalidateAgentActions()
  await expect(executor.executeAgentAction(invalidated.id)).rejects.toThrow()
  const expired = await executor.prepareAgentAction(action)
  const clock = vi.spyOn(Date, 'now').mockReturnValue(expired.expiresAt + 1)
  await expect(executor.executeAgentAction(expired.id)).rejects.toThrow(); clock.mockRestore()
  const stale = await executor.prepareAgentAction(action); await db.routines.update(1, { order: 99 })
  await expect(executor.executeAgentAction(stale.id)).rejects.toThrow()
  const valid = await executor.prepareAgentAction(action); await executor.executeAgentAction(valid.id)
  await expect(executor.executeAgentAction(valid.id)).rejects.toThrow()
})
it('binds internal immutable action rather than mutable preview or model input', async () => {
  const action = { kind: 'action', operation: 'update', routineId: 1, name: 'Confirmed' } as const
  const preview = await executor.prepareAgentAction(action)
  preview.action.name = 'Tampered'; preview.after!.name = 'Tampered'
  await executor.executeAgentAction(preview.id)
  expect((await db.routines.get(1))?.name).toBe('Confirmed')
})
it('rejects a full-snapshot change even when an optional field is explicitly undefined', async () => {
  const preview = await executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })
  await db.routines.put({ ...(await db.routines.get(1))!, aiArchived: undefined })
  await expect(executor.executeAgentAction(preview.id)).rejects.toThrow()
})
it('rejects hidden payload fields on exercise arrays', async () => {
  const exercises = Object.assign([ex], { deleteSessions: true })
  await expect(executor.prepareAgentAction({ kind: 'action', operation: 'create', name: 'Bad', exercises })).rejects.toThrow()
})
it('rejects cancellation while native execution capability check is in flight', async () => {
  const preview = await executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })
  let release!: (value: typeof state) => void
  provider.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  const executing = executor.executeAgentAction(preview.id)
  executor.cancelAgentAction(preview.id)
  release(state)
  await expect(executing).rejects.toThrow()
  expect((await db.routines.get(1))?.aiArchived).toBeUndefined()
})
it('rejects a previous preview after reconnecting the same account', async () => {
 const preview = await executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })
 state.registrationId = 'registration-b'
 await expect(executor.executeAgentAction(preview.id)).rejects.toThrow()
 expect((await db.routines.get(1))?.aiArchived).toBeUndefined()
})
it('rejects preview after consent was revoked then granted again', async () => {
 const preview = await executor.prepareAgentAction({ kind: 'action', operation: 'delete', routineId: 1 })
 saveCoach(initialCoach()); saveCoach({ ...initialCoach(), consent: true })
 await expect(executor.executeAgentAction(preview.id)).rejects.toThrow()
 expect((await db.routines.get(1))?.aiArchived).toBeUndefined()
})
it.each(['disconnect', 'account', 'consent', 'catalog'] as const)('rejects in-flight %s changes and burns approval', async change => {
  const preview = await executor.prepareAgentAction({ kind: 'action', operation: 'update', routineId: 1, exercises: [ex] })
  if (change === 'disconnect') state.connected = false
  if (change === 'account') state.account = 'account-b'
  if (change === 'consent') saveCoach(initialCoach())
  if (change === 'catalog') await db.exercises.delete(1)
  await expect(executor.executeAgentAction(preview.id)).rejects.toThrow()
  state.connected = true; state.account = 'account-a'; saveCoach({ ...initialCoach(), consent: true })
  await expect(executor.executeAgentAction(preview.id)).rejects.toThrow()
})
