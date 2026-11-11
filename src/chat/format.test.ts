import { afterEach, describe, expect, it } from 'vitest'
import { formatFact } from './format'
import type { Fact } from './types'

const f = (kind: Fact['kind'], value: number, extra: Partial<Fact> = {}): Fact => ({ id: 'x', kind, value, label: 'x', ...extra })
afterEach(() => localStorage.clear())

describe('사실 표시 형식 — 단위·꼬리는 앱이 정한다(스펙 7.3)', () => {
  it('kg follows the unit setting (lb users see lb)', () => {
    expect(formatFact(f('kg', 60), 'ko')).toBe('60kg')
    localStorage.setItem('health:unit', 'lb')
    expect(formatFact(f('kg', 60), 'en')).toBe('132.3lb')
  })
  it('weeksRun reads naturally in each language', () => {
    expect(formatFact(f('weeksRun', 3), 'ko')).toBe('3주째')
    expect(formatFact(f('weeksRun', 3), 'en')).toBe('3 wk')
  })
  it('per-week, sets, ranges and signed values', () => {
    expect(formatFact(f('perWeek', 2), 'ko')).toBe('주 2회')
    expect(formatFact(f('perWeek', 2.5), 'en')).toBe('2.5/wk')
    expect(formatFact(f('setsPerWeek', 9), 'ko')).toBe('주 9세트')
    expect(formatFact(f('gRange', 115, { hi: 160 }), 'ko')).toBe('115~160g')
    expect(formatFact(f('range', 1.6, { hi: 2.2, unit: 'g/kg' }), 'ko')).toBe('1.6~2.2g/kg')
    expect(formatFact(f('range', 10, { unit: 'sets/wk' }), 'ko')).toBe('주 10세트 이상')
    expect(formatFact(f('signed', -4), 'ko')).toBe('−4')
    expect(formatFact(f('signed', 18), 'en')).toBe('+18')
    expect(formatFact(f('tracker', 32.5, { unit: 'g' }), 'ko')).toBe('32.5g')
  })
})
