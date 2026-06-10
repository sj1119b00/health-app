import { describe, it, expect } from 'vitest'
import { monthCells, dateKey, sessionDateKey } from './calendar'

describe('calendar', () => {
  it('monthCells: 1일의 요일만큼 앞을 비우고 말일까지 채운다', () => {
    // 2026년 6월 1일은 월요일 → 앞에 null 1개, 30일까지
    const cells = monthCells(2026, 5)
    expect(cells[0]).toBeNull()
    expect(cells[1]).toEqual({ day: 1, dateKey: '2026-06-01' })
    expect(cells).toHaveLength(1 + 30)
    expect(cells[cells.length - 1]).toEqual({ day: 30, dateKey: '2026-06-30' })
  })

  it('monthCells: 윤년 2월은 29일', () => {
    const cells = monthCells(2024, 1).filter(Boolean)
    expect(cells).toHaveLength(29)
  })

  it('dateKey: 한 자리 월/일을 0으로 채운다', () => {
    expect(dateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('sessionDateKey: ISO 문자열을 로컬 날짜 키로 바꾼다', () => {
    const local = new Date(2026, 5, 10, 14, 30)
    expect(sessionDateKey(local.toISOString())).toBe(dateKey(local))
  })
})
