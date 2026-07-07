import { describe, it, expect } from 'vitest'
import { buildStartSuggestions } from './startSuggestions'
import type { Exercise, Routine, Session, Settings, SetRecord } from '../types'

const bench: Exercise = { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const incline: Exercise = { id: 2, name: '인클라인 프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const byId: Record<number, Exercise> = { 1: bench, 2: incline }
const settings: Settings = { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }
const NOW = Date.parse('2026-06-15T00:00:00Z')

const routine: Routine = {
  id: 10, name: '가슴', order: 0,
  exercises: [
    { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 },
    { exerciseId: 2, targetWeight: 40, targetReps: 10, targetSets: 3, restSeconds: 90 },
  ],
}
const set = (s: SetRecord['status'], w: number, r: number): SetRecord => ({ status: s, weight: w, reps: r })
// 콜드스타트 천장(목표 10 + 2 = 12)까지 채운 세션 → 정체 시 증량 트리거.
const full = (w: number) => [set('done', w, 12), set('done', w, 12), set('done', w, 12)]
function sess(date: string, exId: number, w: number): Session {
  return { id: 1, routineId: 10, date, note: '', entries: [{ exerciseId: exId, targetWeight: w, targetReps: 10, targetSets: 3, sets: full(w) }] }
}

describe('buildStartSuggestions', () => {
  it('변화 없으면 빈 배열', () => {
    // 기록 없음 → 둘 다 basis progression 유지(변화 아님)
    const { rows } = buildStartSuggestions(routine, [], byId, settings, NOW, {})
    expect(rows).toEqual([])
  })

  it('천장 정체한 운동만 행으로(raised), base=직전 수행, 목표 횟수 동봉', () => {
    const sessions = [sess('2026-06-08', 1, 60), sess('2026-06-12', 1, 60)]
    const lastPerf = { 1: { weight: 60, reps: 12 } }
    const { rows } = buildStartSuggestions(routine, sessions, byId, settings, NOW, lastPerf)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ exerciseId: 1, name: '벤치프레스', baseWeight: 60, suggestedWeight: 62.5, raised: true })
    expect(rows[0].targetReps).toBe(8) // §4.1: 증량 후 리셋 = 범위 하한(8~12의 8)
    expect(rows[0].reason).toContain('올려')
  })

  it('base는 lastPerf 없으면 루틴 저장값 폴백', () => {
    const sessions = [sess('2026-06-08', 1, 60), sess('2026-06-12', 1, 60)]
    const { rows } = buildStartSuggestions(routine, sessions, byId, settings, NOW, {})
    expect(rows[0].baseWeight).toBe(60) // re.targetWeight
  })

  it('오래 쉰 운동은 lowered 행으로 포함된다(디트레이닝, 목표 횟수 동봉)', () => {
    // 마지막 수행 2026-05-01 → 45일 경과 → 디트레이닝 감량(lowered)
    const sessions = [sess('2026-05-01', 1, 60)]
    const { rows } = buildStartSuggestions(routine, sessions, byId, settings, NOW, { 1: { weight: 60, reps: 10 } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ exerciseId: 1, lowered: true, raised: false })
    expect(rows[0].suggestedWeight).toBeLessThan(60)
    expect(rows[0].targetReps).toBe(8) // §4.1 P2-7: 복귀는 범위 바닥부터
  })

  it('§4.2: 같은 부위를 다른 종목으로 계속 훈련했으면 행 대신 카드 노트', () => {
    // 벤치는 45일 전이지만 인클라인(같은 가슴)을 3일 전에 함 → 벤치 감량 오발 금지
    const sessions = [sess('2026-05-01', 1, 60), sess('2026-06-12', 2, 40)]
    const { rows, cardNotes } = buildStartSuggestions(routine, sessions, byId, settings, NOW, { 1: { weight: 60, reps: 10 } })
    expect(rows.some((r) => r.exerciseId === 1)).toBe(false) // ▼ 행 없음
    expect(cardNotes[1]).toContain('가슴')
    expect(cardNotes[1]).toContain('60kg')
  })

  it('base는 예전 최고가 아니라 직전 세션 기준(엔진과 일치)', () => {
    // 예전 70kg(한 번) 뒤, 최근 2회 연속 60kg 성공 → 직전 세션 기준 60에서 +2.5
    const sessions = [sess('2026-05-20', 1, 70), sess('2026-06-08', 1, 60), sess('2026-06-12', 1, 60)]
    const lastPerf = { 1: { weight: 70, reps: 10 } } // 전 세션 통틀어 최고는 70
    const { rows } = buildStartSuggestions(routine, sessions, byId, settings, NOW, lastPerf)
    expect(rows[0].baseWeight).toBe(60) // 70 아님 — 직전 세션 대표 무게
    expect(rows[0].suggestedWeight).toBe(62.5)
    expect(rows[0].raised).toBe(true)
  })

  it('setTargets(세트별 목표)가 있는 운동은 제안 행에서 제외된다', () => {
    const sessions = [sess('2026-06-08', 1, 60), sess('2026-06-12', 1, 60)]
    const lastPerf = { 1: { weight: 60, reps: 10 } }
    // 원래는 벤치프레스(1)가 raised로 뜬다
    expect(buildStartSuggestions(routine, sessions, byId, settings, NOW, lastPerf)
      .rows.some((r) => r.exerciseId === 1)).toBe(true)
    // 세트별 목표를 켜면 그 운동은 빠진다
    const withPerSet: Routine = {
      ...routine,
      exercises: routine.exercises.map((re) =>
        re.exerciseId === 1
          ? { ...re, setTargets: [{ weight: 60, reps: 10 }, { weight: 60, reps: 10 }, { weight: 60, reps: 10 }] }
          : re),
    }
    expect(buildStartSuggestions(withPerSet, sessions, byId, settings, NOW, lastPerf)
      .rows.some((r) => r.exerciseId === 1)).toBe(false)
  })

  it('맨몸 운동은 제외된다', () => {
    const pullup: Exercise = { id: 3, name: '풀업', equipment: 'bodyweight', muscle: '등', incrementKg: 0 }
    const r: Routine = { ...routine, exercises: [{ exerciseId: 3, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 60 }] }
    const { rows } = buildStartSuggestions(r, [], { 3: pullup }, settings, NOW, {})
    expect(rows).toEqual([])
  })
})
