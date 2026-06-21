import { describe, it, expect } from 'vitest'
import { formatDuration, formatElapsed } from './duration'

describe('formatDuration (완료·기록용 "N분")', () => {
  it('1분 미만은 0분', () => {
    expect(formatDuration(0)).toBe('0분')
    expect(formatDuration(59)).toBe('0분')
  })
  it('분 단위로 내림', () => {
    expect(formatDuration(60)).toBe('1분')
    expect(formatDuration(90)).toBe('1분')
    expect(formatDuration(2280)).toBe('38분')
  })
  it('음수·소수는 안전하게 처리', () => {
    expect(formatDuration(-5)).toBe('0분')
    expect(formatDuration(61.9)).toBe('1분')
  })
})

describe('formatElapsed (상단바 실시간 mm:ss)', () => {
  it('1시간 미만은 m:ss', () => {
    expect(formatElapsed(0)).toBe('0:00')
    expect(formatElapsed(31)).toBe('0:31')
    expect(formatElapsed(1471)).toBe('24:31')
  })
  it('1시간 이상은 h:mm:ss', () => {
    expect(formatElapsed(3600)).toBe('1:00:00')
    expect(formatElapsed(3661)).toBe('1:01:01')
  })
})
