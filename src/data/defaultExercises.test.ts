import { describe, it, expect } from 'vitest'
import { DEFAULT_EXERCISES } from './defaultExercises'
import { MUSCLES } from '../types'

describe('DEFAULT_EXERCISES catalog', () => {
  it('6개 부위가 모두 포함된다', () => {
    const present = new Set(DEFAULT_EXERCISES.map((e) => e.muscle))
    for (const m of MUSCLES) expect(present.has(m)).toBe(true)
  })

  it('맨몸 운동은 증가폭 0, 무게 운동은 양수', () => {
    for (const e of DEFAULT_EXERCISES) {
      if (e.equipment === 'bodyweight') expect(e.incrementKg).toBe(0)
      else expect(e.incrementKg).toBeGreaterThan(0)
    }
  })

  it('하체 무게 운동의 증가폭은 5, 그 외는 2.5', () => {
    for (const e of DEFAULT_EXERCISES) {
      if (e.equipment === 'bodyweight') continue
      expect(e.incrementKg).toBe(e.muscle === '하체' ? 5 : 2.5)
    }
  })

  it('이름 중복이 없다', () => {
    const names = DEFAULT_EXERCISES.map((e) => e.name)
    expect(new Set(names).size).toBe(names.length)
  })
})
