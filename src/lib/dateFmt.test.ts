import { beforeEach, describe, expect, it } from 'vitest'
import { dowLabel, monthDayLabel, shortMonthDay, monthTitle } from './dateFmt'

describe('dateFmt (언어 인지 날짜 표기)', () => {
  beforeEach(() => localStorage.clear())

  it('ko 기본', () => {
    expect(monthDayLabel('2026-08-11')).toBe('8월 11일')
    expect(dowLabel(0)).toBe('일')
    expect(monthTitle(2026, 7)).toBe('2026년 8월')
  })

  it('en 세팅 후', () => {
    localStorage.setItem('health:lang', 'en')
    expect(monthDayLabel('2026-08-11')).toBe('Aug 11')
    expect(dowLabel(0)).toBe('Sun')
    expect(monthTitle(2026, 7)).toBe('August 2026')
  })

  it('shortMonthDay는 언어 공통', () => {
    expect(shortMonthDay('2026-08-11')).toBe('8/11')
    localStorage.setItem('health:lang', 'en')
    expect(shortMonthDay('2026-08-11')).toBe('8/11')
  })
})
