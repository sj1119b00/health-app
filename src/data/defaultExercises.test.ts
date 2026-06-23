import { describe, it, expect } from 'vitest'
import { DEFAULT_EXERCISES } from './defaultExercises'
import { MUSCLES } from '../types'

describe('DEFAULT_EXERCISES catalog', () => {
  it('모든 부위가 빠짐없이 포함된다', () => {
    const present = new Set(DEFAULT_EXERCISES.map((e) => e.muscle))
    for (const m of MUSCLES) expect(present.has(m)).toBe(true)
  })

  it('맨몸 운동은 증가폭 0, 무게 운동은 양수', () => {
    for (const e of DEFAULT_EXERCISES) {
      if (e.equipment === 'bodyweight') expect(e.incrementKg).toBe(0)
      else expect(e.incrementKg).toBeGreaterThan(0)
    }
  })

  it('증가폭: 고립 1.25, 하체 컴파운드 5, 그 외 컴파운드 2.5', () => {
    for (const e of DEFAULT_EXERCISES) {
      if (e.equipment === 'bodyweight') continue
      const expected = e.isolation ? 1.25 : e.muscle === '하체' ? 5 : 2.5
      expect(e.incrementKg).toBe(expected)
    }
  })

  it('이름 중복이 없다', () => {
    const names = DEFAULT_EXERCISES.map((e) => e.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('모든 운동에 isolation 플래그(boolean)가 있다', () => {
    for (const e of DEFAULT_EXERCISES) expect(typeof e.isolation).toBe('boolean')
  })

  it('이두 운동은 전부 고립운동이다', () => {
    for (const e of DEFAULT_EXERCISES) {
      if (e.muscle === '이두') expect(e.isolation).toBe(true)
    }
  })

  it('주요 컴파운드는 고립으로 분류되지 않는다', () => {
    const compounds = ['벤치프레스', '백스쿼트', '데드리프트', '오버헤드 프레스(바벨)']
    for (const name of compounds) {
      const e = DEFAULT_EXERCISES.find((x) => x.name === name)
      expect(e?.isolation).toBe(false)
    }
  })
})
