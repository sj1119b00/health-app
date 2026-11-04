import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { routineExercisesFromSession, isOrphan, dedupeByComposition } from './historyRoutine'

const s = (id: number, date: string, routineId: number, entries: Session['entries']): Session => ({ id, date, routineId, note: '', entries })
const e = (exerciseId: number, sets: Session['entries'][number]['sets']) => ({ exerciseId, targetWeight: 0, targetReps: 0, targetSets: sets.length, sets })

describe('routineExercisesFromSession', () => {
  it('drops skipped sets and keeps uniform sets as plain targets', () => {
    const out = routineExercisesFromSession(s(1, '2026-10-31', 3, [e(1, [{ status: 'done', weight: 100, reps: 5 }, { status: 'done', weight: 100, reps: 5 }, { status: 'skipped', weight: 100, reps: 5 }])]), () => 120)
    expect(out).toEqual([{ exerciseId: 1, targetWeight: 100, targetReps: 5, targetSets: 2, restSeconds: 120 }])
  })
  it('keeps per-set differences and drops as setTargets', () => {
    const out = routineExercisesFromSession(s(1, '2026-10-31', 3, [e(2, [{ status: 'done', weight: 60, reps: 10 }, { status: 'modified', weight: 50, reps: 12, drops: [{ weight: 50, reps: 12 }, { weight: 40, reps: 10 }] }])]), () => 90)
    expect(out[0].setTargets).toEqual([{ weight: 60, reps: 10 }, { weight: 50, reps: 12, drops: [{ weight: 50, reps: 12 }, { weight: 40, reps: 10 }] }])
  })
  it('skips exercises with no completed set', () => {
    expect(routineExercisesFromSession(s(1, 'x', 3, [e(3, [{ status: 'skipped', weight: 1, reps: 1 }])]), () => 90)).toEqual([])
  })
})

describe('list helpers', () => {
  it('orphan = routine not in the active list', () => {
    expect(isOrphan(s(1, 'x', 9, []), [{ id: 1, name: 'A', order: 0, exercises: [] }])).toBe(true)
  })
  it('keeps only the most recent session per composition', () => {
    const d = (id: number, date: string) => s(id, date, 3, [e(1, [{ status: 'done', weight: 1, reps: 1 }])])
    expect(dedupeByComposition([d(1, '2026-10-01'), d(2, '2026-10-20'), d(3, '2026-10-10')]).map((x) => x.id)).toEqual([2])
  })
})
