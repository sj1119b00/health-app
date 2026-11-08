import { describe, expect, it } from 'vitest'
import { KNOWLEDGE, proteinRange, mealRange } from './knowledge'

describe('일반 기준표(스펙 7.2a) — 숫자는 검증된 출처에서만', () => {
  it('protein range for 72 kg is 115-160 g, split per meal like the canvas', () => {
    expect(proteinRange(72)).toEqual({ lo: 115, hi: 160 })
    expect(mealRange(proteinRange(72), 3)).toEqual({ lo: 40, hi: 55 })
    expect(mealRange(proteinRange(72), 4)).toEqual({ lo: 30, hi: 40 })
  })
  it('every entry has a source and a k: id', () => {
    for (const [id, k] of Object.entries(KNOWLEDGE)) {
      expect(id).toMatch(/^k:[a-z]+\.[A-Za-z]+$/)
      expect(k.src.trim().length).toBeGreaterThan(3)
      expect(k.hi === undefined || k.hi > k.lo).toBe(true)
    }
    expect(KNOWLEDGE['k:protein.gPerKg']).toMatchObject({ lo: 1.6, hi: 2.2, unit: 'g/kg' })
    expect(KNOWLEDGE['k:sets.perMuscleWeek']).toMatchObject({ lo: 10 })
  })
})
