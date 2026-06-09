import { describe, it, expect } from 'vitest'
import { suggestNextTargets } from './suggest'
import type { Exercise, Routine, Session } from '../types'

const bench: Exercise = { id: 1, name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const pullup: Exercise = { id: 2, name: '풀업', equipment: 'bodyweight', muscle: '등', incrementKg: 0 }
const byId = { 1: bench, 2: pullup }

const routine: Routine = {
  id: 10, name: '상체', order: 0,
  exercises: [
    { exerciseId: 1, targetWeight: 60, targetReps: 12, targetSets: 4, restSeconds: 90 },
    { exerciseId: 2, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 60 },
  ],
}

function session(sets: Session['entries'][number]['sets']): Session {
  return {
    id: 99, routineId: 10, date: '2026-06-01T10:00:00Z', note: '',
    entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 12, targetSets: 4, sets }],
  }
}

describe('suggestNextTargets', () => {
  it('최근 세션 없으면 루틴 기준값, raised=false', () => {
    const s = suggestNextTargets(routine, null, byId)
    expect(s[0]).toMatchObject({ exerciseId: 1, suggestedWeight: 60, raised: false })
  })

  it('모든 세트 done이면 +increment 제안(raised=true)', () => {
    const allDone = Array(4).fill({ status: 'done', weight: 60, reps: 12 })
    const s = suggestNextTargets(routine, session(allDone), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 62.5, raised: true, lastTargetWeight: 60 })
    expect(s[0].lastSets).toHaveLength(4)
  })

  it('하나라도 modified/skipped면 무게 유지(raised=false)', () => {
    const mixed = [
      { status: 'done', weight: 60, reps: 12 },
      { status: 'modified', weight: 50, reps: 10 },
      { status: 'skipped', weight: 0, reps: 0 },
      { status: 'skipped', weight: 0, reps: 0 },
    ] as Session['entries'][number]['sets']
    const s = suggestNextTargets(routine, session(mixed), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 60, raised: false })
  })

  it('맨몸 운동은 무게 제안 없음(raised=false, suggestedWeight 0)', () => {
    const s = suggestNextTargets(routine, null, byId)
    expect(s[1]).toMatchObject({ exerciseId: 2, suggestedWeight: 0, raised: false })
  })
})
