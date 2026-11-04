import { beforeEach, it, expect } from 'vitest'
import { db } from '../db'
import { applyDraft, loadCoach, saveCoach, initialCoach } from './storage'
import type { Plan } from './domain'
const draft: Plan = { kind: 'plan', reason: 'reason', schedule: 'Mon', routines: [{ name: 'New', exercises: [{ exerciseId: 1, targetWeight: 10, targetReps: 8, targetSets: 3, restSeconds: 90, loadNote: 'From known load' }] }] }
beforeEach(async () => { localStorage.clear(); await db.routines.clear(); await db.exercises.clear(); await db.exercises.add({ id: 1, name: 'Squat', equipment: 'freeweight', muscle: '하체', incrementKg: 5 }) })
it('persists conversation and draft without credentials and resumes', () => {
 const state = { ...initialCoach(), answers: 4, draft, messages: [{ role: 'user' as const, text: 'goal' }] }
 saveCoach(state); expect(loadCoach()).toEqual(state)
})
it.each([
 { consent: 'yes' }, { autoDaily: 1 }, { messages: [{ role: 'alien', text: 'bad' }] },
 { messages: Array.from({ length: 201 }, () => ({ role: 'user', text: 'x' })) },
 { draft: { kind: 'plan', routines: [null] } }, { pending: { kind: 'question', text: 'x', choices: [null] } },
 { daily: { key: 'x', plan: { kind: 'plan' } } },
])('rejects corrupt nested persisted state before rendering: %j', invalid => {
 localStorage.setItem('gritset.ai.coach.v1', JSON.stringify({ ...initialCoach(), ...invalid }))
 expect(loadCoach()).toEqual(initialCoach())
})
it('atomically appends NEW routines preserving old and rejects unknown loads without partial writes', async () => {
 await db.routines.add({ id: 20, name: 'Old', order: 7, exercises: [] })
 const ids = await applyDraft(draft)
 expect(ids).toHaveLength(1); expect(ids[0]).not.toBe(20)
 expect((await db.routines.get(20))?.name).toBe('Old')
 expect((await db.routines.get(ids[0]))?.order).toBe(8)
 await expect(applyDraft({ ...draft, routines: [...draft.routines, { name: 'Invalid', exercises: [{ ...draft.routines[0].exercises[0], targetWeight: null }] }] })).rejects.toThrow('UNKNOWN_LOAD')
 expect(await db.routines.count()).toBe(2)
 await db.exercises.delete(1)
 await expect(applyDraft(draft)).rejects.toThrow()
 expect(await db.routines.count()).toBe(2)
})
