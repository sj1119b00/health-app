import { describe, it, expect } from 'vitest'
import { gritTier, GRIT_TIERS } from './grit'

describe('gritTier', () => {
  it('0점은 시동, 다음 칭호는 꾸준(50)', () => {
    const t = gritTier(0)
    expect(t.name).toBe('시동')
    expect(t.next).toEqual({ name: '꾸준', min: 50 })
  })
  it('경계값은 해당 칭호로 진입한다 (150 = 성실)', () => {
    expect(gritTier(150).name).toBe('성실')
    expect(gritTier(149).name).toBe('꾸준')
  })
  it('최고 구간은 next가 null (1000+ 괴물)', () => {
    const t = gritTier(1200)
    expect(t.name).toBe('괴물')
    expect(t.next).toBeNull()
  })
  it('구간 순서는 오름차순', () => {
    for (let i = 1; i < GRIT_TIERS.length; i++) {
      expect(GRIT_TIERS[i].min).toBeGreaterThan(GRIT_TIERS[i - 1].min)
    }
  })
})
