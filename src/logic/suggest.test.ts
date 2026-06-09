import { describe, it, expect } from 'vitest'
import { suggestNextTargets } from './suggest'
import type { Exercise, Routine, Session, SetRecord } from '../types'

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

function session(sets: SetRecord[]): Session {
  return {
    id: 99, routineId: 10, date: '2026-06-01T10:00:00Z', note: '',
    entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 12, targetSets: 4, sets }],
  }
}

const set = (status: SetRecord['status'], weight: number, reps: number): SetRecord => ({ status, weight, reps })

describe('suggestNextTargets', () => {
  it('최근 세션 없으면 루틴 기준값, raised/lowered=false', () => {
    const s = suggestNextTargets(routine, null, byId)
    expect(s[0]).toMatchObject({ exerciseId: 1, suggestedWeight: 60, raised: false, lowered: false })
  })

  it('모든 세트 목표 달성이면 실제 최고무게 +increment 제안(raised)', () => {
    const allDone = Array.from({ length: 4 }, () => set('done', 60, 12))
    const s = suggestNextTargets(routine, session(allDone), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 62.5, raised: true, lowered: false, lastTargetWeight: 60 })
    expect(s[0].lastSets).toHaveLength(4)
  })

  it('초과 수행(더 무겁게 전 세트 완수)하면 그 무게 기준 증량', () => {
    const heavier = Array.from({ length: 4 }, () => set('modified', 65, 12))
    const s = suggestNextTargets(routine, session(heavier), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 67.5, raised: true })
  })

  it('무게를 낮춰서 했으면 낮아진 무게를 반영해 제안(lowered)', () => {
    const dropped = Array.from({ length: 4 }, () => set('modified', 50, 12))
    const s = suggestNextTargets(routine, session(dropped), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 50, raised: false, lowered: true })
  })

  it('일부만 했고 스킵 있으면 실제로 가장 많이 든 무게로 제안', () => {
    const mixed = [set('done', 60, 12), set('modified', 50, 8), set('skipped', 0, 0), set('skipped', 0, 0)]
    const s = suggestNextTargets(routine, session(mixed), byId)
    // 수행 무게 60,50 동률 → 높은 쪽 60, raised=false
    expect(s[0]).toMatchObject({ suggestedWeight: 60, raised: false })
  })

  it('맨몸 운동은 무게 제안 없음', () => {
    const s = suggestNextTargets(routine, null, byId)
    expect(s[1]).toMatchObject({ exerciseId: 2, suggestedWeight: 0, raised: false })
  })
})
