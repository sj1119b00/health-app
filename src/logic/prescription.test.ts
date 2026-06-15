import { describe, it, expect } from 'vitest'
import { prescribe, roundToIncrement } from './prescription'

describe('roundToIncrement', () => {
  it('2.5 단위로 반올림', () => expect(roundToIncrement(63.7, 2.5)).toBe(62.5))
  it('increment 0이면 그대로', () => expect(roundToIncrement(63.7, 0)).toBe(63.7))
  it('최소 increment 보장(음수/0 방지)', () => expect(roundToIncrement(0.4, 2.5)).toBe(2.5))
})

describe('prescribe', () => {
  it('근비대: 1RM 100 → 72% × 10회, 2.5 단위', () => {
    expect(prescribe('hypertrophy', 100, 2.5)).toEqual({ weight: 72.5, reps: 10 })
  })
  it('근력: 1RM 100 → 85% × 5회', () => {
    expect(prescribe('strength', 100, 2.5)).toEqual({ weight: 85, reps: 5 })
  })
  it('근지구력: 1RM 100 → 60% × 15회', () => {
    expect(prescribe('endurance', 100, 2.5)).toEqual({ weight: 60, reps: 15 })
  })
})
