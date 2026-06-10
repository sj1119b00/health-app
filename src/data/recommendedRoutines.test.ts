import { describe, it, expect } from 'vitest'
import { RECOMMENDED_ROUTINES } from './recommendedRoutines'
import { DEFAULT_EXERCISES } from './defaultExercises'

const catalogByName = new Map(DEFAULT_EXERCISES.map((e) => [e.name, e]))
const allExercises = RECOMMENDED_ROUTINES.flatMap((r) => r.routine.exercises)

describe('RECOMMENDED_ROUTINES', () => {
  it('보디빌더 10명, 이름·루틴명 중복 없음', () => {
    expect(RECOMMENDED_ROUTINES).toHaveLength(10)
    expect(new Set(RECOMMENDED_ROUTINES.map((r) => r.bodybuilder)).size).toBe(10)
    expect(new Set(RECOMMENDED_ROUTINES.map((r) => r.routine.name)).size).toBe(10)
  })

  it('모든 운동은 기본 카탈로그에 있는 이름을 쓴다(중복 운동 생성 방지)', () => {
    for (const e of allExercises) {
      expect(catalogByName.has(e.name), `카탈로그에 없는 운동: ${e.name}`).toBe(true)
    }
  })

  it('부위/장비가 카탈로그와 일치한다', () => {
    for (const e of allExercises) {
      const cat = catalogByName.get(e.name)!
      expect(e.muscle, `${e.name} 부위 불일치`).toBe(cat.muscle)
      expect(e.equipment, `${e.name} 장비 불일치`).toBe(cat.equipment)
    }
  })

  it('무게는 모두 0(사용자가 직접 입력)', () => {
    for (const e of allExercises) expect(e.weight).toBe(0)
  })

  it('횟수·세트는 양의 정수, 루틴마다 운동 4개 이상', () => {
    for (const r of RECOMMENDED_ROUTINES) {
      expect(r.routine.exercises.length).toBeGreaterThanOrEqual(4)
      expect(r.routine.exercises.length, `${r.routine.name} 루틴 내 운동 중복`).toBe(
        new Set(r.routine.exercises.map((e) => e.name)).size,
      )
    }
    for (const e of allExercises) {
      expect(Number.isInteger(e.reps) && e.reps > 0).toBe(true)
      expect(Number.isInteger(e.sets) && e.sets > 0).toBe(true)
    }
  })
})
