import { describe, it, expect } from 'vitest'
import { nextRoutine } from './nextRoutine'
import type { Routine, Session } from '../types'

const r = (id: number, name: string): Routine => ({ id, name, order: id, exercises: [] })
const s = (routineId: number, date: string): Session => ({ routineId, date, entries: [], note: '' }) as unknown as Session

describe('nextRoutine', () => {
  const push = r(1, '푸시'), pull = r(2, '풀'), legs = r(3, '하체')

  it('마지막으로 한 루틴의 다음을 고른다', () => {
    expect(nextRoutine([push, pull, legs], [s(1, '2026-11-01'), s(2, '2026-11-02')])?.name).toBe('하체')
  })

  // 페르소나 시뮬 11/22: 자유 운동이 남긴 날짜 루틴이 분할 순서를 처음으로 되돌리던 문제
  it('자유 운동이 남긴 날짜 루틴은 순환에서 빠진다', () => {
    const free = r(4, '2026년 11월 23일 루틴'), freeEn = r(5, 'Nov 24, 2026 Routine (2)')
    const routines = [push, pull, legs, free, freeEn]
    // 풀 다음에 자유 운동을 했어도 다음 차례는 하체
    expect(nextRoutine(routines, [s(2, '2026-11-22'), s(4, '2026-11-23'), s(5, '2026-11-24')])?.name).toBe('하체')
    // 하체 바로 다음이어도 날짜 루틴이 '다음 차례'가 되지 않는다
    expect(nextRoutine(routines, [s(3, '2026-11-22')])?.name).toBe('푸시')
  })

  it('날짜 루틴뿐이면 다음 차례가 없다', () => {
    expect(nextRoutine([r(4, '2026년 11월 23일 루틴')], [s(4, '2026-11-23')])).toBeUndefined()
  })

  it('이름을 바꾼 날짜 루틴은 진짜 루틴으로 돈다', () => {
    expect(nextRoutine([push, r(4, '팔 운동')], [s(1, '2026-11-23')])?.name).toBe('팔 운동')
  })
})
