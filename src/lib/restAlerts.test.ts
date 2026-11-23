import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls: string[] = []
vi.mock('./restTimerNative', () => ({
  cancelRestEndNotification: vi.fn(async () => { calls.push('cancel') }),
  clearDeliveredRestNotification: vi.fn(async () => { calls.push('delivered') }),
}))
vi.mock('./restOverlayNative', () => ({ stopRestOverlay: vi.fn(async () => { calls.push('overlay') }) }))
vi.mock('./restLiveActivityNative', () => ({ stopRestLiveActivity: vi.fn(async () => { throw new Error('no activity') }) }))
vi.mock('./notify', () => ({ clearRestNotification: vi.fn(async () => { calls.push('web') }) }))

import { stopRestAlerts } from './restAlerts'

describe('stopRestAlerts', () => {
  beforeEach(() => { calls.length = 0 })

  it('예약 알림·뜬 알림·팝업·웹 알림을 모두 끈다(하나가 실패해도 나머지는 끈다)', async () => {
    stopRestAlerts()
    await Promise.resolve()
    expect(calls.sort()).toEqual(['cancel', 'delivered', 'overlay', 'web'])
  })
})
