import { describe, it, expect } from 'vitest'
import { representativeWeight, metTarget, shouldRaise } from './progression'
import type { SessionEntry, SetRecord } from '../types'

const set = (status: SetRecord['status'], weight: number, reps: number): SetRecord => ({ status, weight, reps })

const entry = (sets: SetRecord[], over: Partial<SessionEntry> = {}): SessionEntry =>
  ({ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets, ...over })

describe('representativeWeight', () => {
  it('가장 많이 든 무게(동률이면 높은 쪽)', () => {
    expect(representativeWeight([set('done', 60, 10), set('done', 50, 8), set('done', 60, 9)])).toBe(60)
  })
})

describe('metTarget', () => {
  it('모든 세트가 목표 무게·횟수 이상, 스킵 없음 → true', () => {
    expect(metTarget(entry([set('done', 60, 10), set('done', 60, 11)]))).toBe(true)
  })
  it('세트 수 부족 → false', () => {
    expect(metTarget(entry([set('done', 60, 10)], { targetSets: 3 }))).toBe(false)
  })
  it('스킵 있으면 false', () => {
    expect(metTarget(entry([set('done', 60, 10), set('skipped', 0, 0)]))).toBe(false)
  })
  it('횟수 미달이면 false', () => {
    expect(metTarget(entry([set('done', 60, 8), set('done', 60, 10)]))).toBe(false)
  })
})

describe('shouldRaise (2-for-2)', () => {
  const ok = entry([set('done', 60, 10), set('done', 60, 10)])
  const bad = entry([set('done', 60, 8), set('done', 60, 10)])
  it('최근 2회 연속 달성 → true', () => expect(shouldRaise([ok, ok])).toBe(true))
  it('1회뿐이면 false', () => expect(shouldRaise([ok])).toBe(false))
  it('직전이 미달이면 false', () => expect(shouldRaise([bad, ok])).toBe(false)) // [newest, prev]
})
