import { describe, it, expect } from 'vitest'
import { summarizeDone } from './setSummary'
import type { SetRecord } from '../types'

const d = (weight: number, reps: number, status: SetRecord['status'] = 'done'): SetRecord => ({ status, weight, reps })

describe('summarizeDone', () => {
  it('균일하면 무게·횟수', () => {
    expect(summarizeDone([d(100, 5), d(100, 5), d(100, 5)], true)).toBe('100kg · 5회')
  })
  it('맨몸은 횟수만', () => {
    expect(summarizeDone([d(0, 12), d(0, 12)], false)).toBe('12회')
  })
  it('값이 다르면 N세트', () => {
    expect(summarizeDone([d(100, 5), d(90, 5)], true)).toBe('2세트')
  })
  it('건너뛴 세트가 섞이면 N세트(완료한 수)', () => {
    expect(summarizeDone([d(100, 5), d(100, 5), d(0, 0, 'skipped')], true)).toBe('2세트')
  })
  it('전부 건너뛰면 건너뜀', () => {
    expect(summarizeDone([d(0, 0, 'skipped'), d(0, 0, 'skipped')], true)).toBe('건너뜀')
  })
})
