import { describe, it, expect } from 'vitest'
import { elapsedDays, detrainFactor } from './detraining'

describe('elapsedDays', () => {
  it('ISO 날짜와 현재(ms) 차이를 일수로', () => {
    const now = Date.parse('2026-06-25T00:00:00Z')
    expect(elapsedDays('2026-06-01T00:00:00Z', now)).toBe(24)
  })
})

describe('detrainFactor', () => {
  it('21일 이하면 1(감량 없음)', () => {
    expect(detrainFactor(21)).toBe(1)
    expect(detrainFactor(10)).toBe(1)
  })
  it('22일(4주째) → 1 − 1×2.5% = 0.975', () => {
    expect(detrainFactor(22)).toBeCloseTo(0.975, 5)
  })
  it('최대 −20% 캡', () => {
    expect(detrainFactor(400)).toBeCloseTo(0.8, 5)
  })
})
