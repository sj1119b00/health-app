import { describe, it, expect } from 'vitest'
import { setVolume, type SetRecord } from './types'

describe('setVolume', () => {
  it('일반 세트는 무게×횟수', () => {
    const s: SetRecord = { status: 'done', weight: 60, reps: 10 }
    expect(setVolume(s)).toBe(600)
  })

  it('드롭세트는 모든 드롭의 합', () => {
    const s: SetRecord = {
      status: 'modified', weight: 100, reps: 2,
      drops: [{ weight: 100, reps: 2 }, { weight: 80, reps: 2 }, { weight: 60, reps: 2 }],
    }
    expect(setVolume(s)).toBe(100 * 2 + 80 * 2 + 60 * 2)
  })
})
