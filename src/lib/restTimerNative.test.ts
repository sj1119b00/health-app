import { describe, it, expect } from 'vitest'
import {
  restNotificationSchedule,
  scheduleRestEndNotification,
  cancelRestEndNotification,
  restEndHaptic,
} from './restTimerNative'

describe('restNotificationSchedule (순수)', () => {
  it('미래 시각이면 그 시각의 Date를 돌려준다', () => {
    const now = 1_000_000
    const r = restNotificationSchedule(now + 90_000, now)
    expect(r).not.toBeNull()
    expect(r!.at.getTime()).toBe(now + 90_000)
  })
  it('과거/같은 시각이면 null', () => {
    const now = 1_000_000
    expect(restNotificationSchedule(now, now)).toBeNull()
    expect(restNotificationSchedule(now - 1, now)).toBeNull()
  })
  it('endsAt이 null이면 null', () => {
    expect(restNotificationSchedule(null, 1_000_000)).toBeNull()
  })
})

describe('네이티브 래퍼 (웹 환경에선 no-op)', () => {
  it('웹(jsdom)에선 예약/취소/햅틱이 예외 없이 resolve된다', async () => {
    await expect(scheduleRestEndNotification(Date.now() + 60_000)).resolves.toBeUndefined()
    await expect(cancelRestEndNotification()).resolves.toBeUndefined()
    await expect(restEndHaptic()).resolves.toBeUndefined()
  })
})
