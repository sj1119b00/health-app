import { describe, it, expect } from 'vitest'
import { setVolume, incrementFor, DEFAULT_SETTINGS, type SetRecord } from './types'

describe('Settings 선택 필드', () => {
  it('DEFAULT_SETTINGS는 새 선택필드를 강제하지 않는다(기존 동작 유지)', () => {
    expect(DEFAULT_SETTINGS.suggestWeight).toBeUndefined()
    expect(DEFAULT_SETTINGS.bodyLogEnabled).toBeUndefined()
    expect(DEFAULT_SETTINGS.bodyLogFields).toBeUndefined()
  })
})

describe('incrementFor', () => {
  it('고립/대근육/머신/맨몸 구분', () => {
    expect(incrementFor('하체', false, 'freeweight')).toBe(5)
    expect(incrementFor('가슴', false, 'freeweight')).toBe(2.5)
    expect(incrementFor('어깨', false, 'freeweight')).toBe(2.5)
    expect(incrementFor('이두', true, 'freeweight')).toBe(1.25)
    expect(incrementFor('하체', true, 'machine')).toBe(1.25) // 고립 우선
    expect(incrementFor('가슴', false, 'bodyweight')).toBe(0)
  })
})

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
