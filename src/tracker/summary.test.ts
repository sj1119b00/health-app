import { describe, expect, it } from 'vitest'
import { daysLogged, fieldStats, goalDays, streak } from './summary'
import type { Tracker, TrackerEntry } from './types'

const t: Tracker = { uid: 't1', name: '단백질', icon: 'protein', kind: 'nutrition', entryMode: 'multi', createdAt: '', updatedAt: '', goal: { key: 'f1', per: 'day', lo: 100, source: 'user' }, fields: [{ key: 'f1', name: '단백질', type: 'number', unit: 'g', required: true, summary: 'sum' }] } // i18n-ok: 테스트 데이터
let n = 0
const e = (date: string, f1: number): TrackerEntry => ({ uid: `e${n++}`, trackerUid: 't1', date, at: `${date}T12:00:00.000Z`, values: { f1 } })
const now = new Date('2026-11-08T20:00:00')
const entries = [e('2026-11-08', 40), e('2026-11-08', 70), e('2026-11-07', 90), e('2026-11-06', 120), e('2026-11-04', 100), e('2026-10-20', 50)]

describe('기록장 요약(앱 계산, 스펙 17.3)', () => {
  it('daily sums, today, 7-day sum and average over logged days', () => {
    const s = fieldStats(t, entries, 'f1', now)
    expect(s.today).toBe(110)
    expect(s.daily7).toEqual([null, null, 100, null, 120, 90, 110])
    expect(s.sum7).toBe(420)
    expect(s.avg7).toBe(105)
    expect(s.avg28).toBe(94)
  })
  it('streak counts consecutive logged days up to today', () => {
    expect(streak(entries, now)).toBe(3)
    expect(streak(entries.filter((x) => x.date !== '2026-11-08'), now)).toBe(2) // 오늘 아직 안 적었으면 어제부터
    expect(daysLogged(entries, now, 7)).toBe(4)
  })
  it('goal days compare each day with the goal', () => {
    expect(goalDays(t, entries, now, 7)).toBe(3) // 11-04(100), 11-06(120), 11-08(110)
  })
})
