import { describe, it, expect } from 'vitest'
import { suggestNextTargets } from './suggest'
import type { Exercise, Routine, Session, Settings, SetRecord } from '../types'

const bench: Exercise = { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const pullup: Exercise = { id: 2, name: '풀업', equipment: 'bodyweight', muscle: '등', incrementKg: 0 }
const legpress: Exercise = { id: 3, name: '레그프레스', equipment: 'machine', muscle: '하체', incrementKg: 5 }
const byId: Record<number, Exercise> = { 1: bench, 2: pullup, 3: legpress }

const settings: Settings = { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }
const NOW = Date.parse('2026-06-15T00:00:00Z')

const routine: Routine = {
  id: 10, name: '루틴', order: 0,
  exercises: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
}

const set = (s: SetRecord['status'], w: number, r: number): SetRecord => ({ status: s, weight: w, reps: r })
function sess(date: string, sets: SetRecord[], over: Partial<Session> = {}): Session {
  return { id: 1, routineId: 10, date, note: '', entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets }], ...over }
}
const full = () => [set('done', 60, 10), set('done', 60, 10), set('done', 60, 10)]

describe('suggestNextTargets', () => {
  it('맨몸 운동은 basis=none, 무게 0', () => {
    const r: Routine = { ...routine, exercises: [{ exerciseId: 2, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 60 }] }
    const s = suggestNextTargets(r, [], byId, settings, NOW)
    expect(s[0]).toMatchObject({ exerciseId: 2, suggestedWeight: 0, basis: 'none' })
  })

  it('기록 없음 + 신체정보 없음 → basis=none, 안내', () => {
    const r: Routine = { ...routine, exercises: [{ exerciseId: 3, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 90 }] }
    const s = suggestNextTargets(r, [], byId, settings, NOW)
    expect(s[0].basis).toBe('none')
    expect(s[0].reason).toContain('기록이 쌓이면')
  })

  it('기록 없음 + 신체정보 → 목표별 처방(prescription, lowConfidence)', () => {
    const r: Routine = { ...routine, exercises: [{ exerciseId: 3, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 90 }] }
    const s = suggestNextTargets(r, [], byId, { ...settings, sex: 'male', bodyWeightKg: 80 }, NOW)
    expect(s[0].basis).toBe('prescription')
    expect(s[0].lowConfidence).toBe(true)
    expect(s[0].targetReps).toBe(10)
    expect(s[0].suggestedWeight).toBeGreaterThan(0)
  })

  it('최근 2회 연속 성공 → 증량(raised)', () => {
    const sessions = [sess('2026-06-08', full()), sess('2026-06-12', full())]
    const s = suggestNextTargets(routine, sessions, byId, settings, NOW)
    expect(s[0]).toMatchObject({ suggestedWeight: 62.5, raised: true, basis: 'progression' })
  })

  it('1회뿐이면 유지(raised=false)', () => {
    const s = suggestNextTargets(routine, [sess('2026-06-12', full())], byId, settings, NOW)
    expect(s[0]).toMatchObject({ suggestedWeight: 60, raised: false, basis: 'progression' })
  })

  it('오래 쉼(>21일) → 디트레이닝 감량, basis=detraining', () => {
    // 마지막 수행 2026-05-01 → 45일 경과(ceil=7주). reduction=(7-3)*2.5%=10% → 60×0.9=54 → 2.5단위 반올림 55
    const s = suggestNextTargets(routine, [sess('2026-05-01', full())], byId, settings, NOW)
    expect(s[0].basis).toBe('detraining')
    expect(s[0].lowered).toBe(true)
    expect(s[0].suggestedWeight).toBeLessThan(60)
  })

  it('신호 우선순위: 기록이 생기면 신체정보 추정 대신 기록 기반', () => {
    const withBody = { ...settings, sex: 'male' as const, bodyWeightKg: 80 }
    const s = suggestNextTargets(routine, [sess('2026-06-12', full())], byId, withBody, NOW)
    expect(s[0].basis).toBe('progression') // prescription 아님
  })
})
