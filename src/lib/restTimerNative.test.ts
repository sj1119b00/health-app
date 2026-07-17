import { describe, it, expect, vi, beforeEach } from 'vitest'

// vi.mock 팩토리는 호이스팅되므로 참조할 mock은 vi.hoisted로 감싼다(localSnapshot.test.ts와 동일).
const { cancelMock, removeDeliveredMock, removeAllDeliveredMock, checkExactMock, changeExactMock } = vi.hoisted(() => ({
  cancelMock: vi.fn(async () => {}),
  removeDeliveredMock: vi.fn(async () => {}),
  removeAllDeliveredMock: vi.fn(async () => {}),
  checkExactMock: vi.fn(async () => ({ exact_alarm: 'granted' as string })),
  changeExactMock: vi.fn(async () => ({ exact_alarm: 'granted' as string })),
}))
let native = false
let platform = 'web'

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native, getPlatform: () => platform },
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    cancel: cancelMock,
    removeDeliveredNotifications: removeDeliveredMock,
    removeAllDeliveredNotifications: removeAllDeliveredMock,
    checkExactNotificationSetting: checkExactMock,
    changeExactNotificationSetting: changeExactMock,
    checkPermissions: vi.fn(async () => ({ display: 'granted' })),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    schedule: vi.fn(async () => {}),
  },
}))
vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: vi.fn(async () => {}) },
  ImpactStyle: { Medium: 'MEDIUM' },
}))

import {
  restNotificationSchedule,
  scheduleRestEndNotification,
  cancelRestEndNotification,
  clearDeliveredRestNotification,
  hasExactAlarmPermission,
  requestExactAlarmPermission,
  restEndHaptic,
} from './restTimerNative'

beforeEach(() => { vi.clearAllMocks(); native = false; platform = 'web' })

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

  it('웹에선 트레이 정리도 no-op (웹은 서비스워커가 담당)', async () => {
    await expect(clearDeliveredRestNotification()).resolves.toBeUndefined()
    expect(removeDeliveredMock).not.toHaveBeenCalled()
  })
})

// 정확한 알람은 안드로이드 12+에서 기본 거부라 사용자가 설정에서 켜야 한다.
// (USE_EXACT_ALARM은 Play 제한 권한이라 쓰지 않음 — 매니페스트 주석 참고)
describe('정확한 알람 권한', () => {
  it('안드로이드: 켜져 있으면 true', async () => {
    native = true; platform = 'android'
    checkExactMock.mockResolvedValueOnce({ exact_alarm: 'granted' })
    expect(await hasExactAlarmPermission()).toBe(true)
  })

  it('안드로이드: 꺼져 있으면 false', async () => {
    native = true; platform = 'android'
    checkExactMock.mockResolvedValueOnce({ exact_alarm: 'denied' })
    expect(await hasExactAlarmPermission()).toBe(false)
  })

  // 안드로이드 전용 개념이라 다른 곳에선 물어볼 게 없다 = 켜져 있는 것으로 취급(배너 안 뜸).
  it('웹·iOS에선 물어볼 게 없으므로 true, 요청은 no-op', async () => {
    platform = 'ios'; native = true
    expect(await hasExactAlarmPermission()).toBe(true)
    expect(checkExactMock).not.toHaveBeenCalled()
    await expect(requestExactAlarmPermission()).resolves.toBeUndefined()
    expect(changeExactMock).not.toHaveBeenCalled()
  })

  it('안드로이드: 요청하면 설정 화면을 띄운다', async () => {
    native = true; platform = 'android'
    await requestExactAlarmPermission()
    expect(changeExactMock).toHaveBeenCalled()
  })

  // 권한 조회가 실패해도 배너를 띄워 사용자를 헷갈리게 하지 않는다.
  it('조회 실패는 true로 취급(배너 안 띄움)', async () => {
    native = true; platform = 'android'
    checkExactMock.mockRejectedValueOnce(new Error('boom'))
    expect(await hasExactAlarmPermission()).toBe(true)
  })
})

// 안드로이드에서 알림을 탭하지 않고 앱으로 돌아오면 "휴식 끝!"이 트레이에 남는다.
// cancel()은 '예약된' 알림만 지우므로 '이미 뜬' 알림은 removeDeliveredNotifications가 필요하다.
describe('clearDeliveredRestNotification (네이티브)', () => {
  it('이미 뜬 휴식 알림만 트레이에서 지운다', async () => {
    native = true
    await clearDeliveredRestNotification()
    expect(removeDeliveredMock).toHaveBeenCalledWith({
      notifications: [expect.objectContaining({ id: 1 })],
    })
  })

  // removeAllDeliveredNotifications는 cancelAll()이라 휴식 오버레이 포그라운드 서비스
  // 알림(id 42)까지 건드린다 — 휴식 알림만 지정해서 지워야 한다.
  it('앱의 다른 알림까지 싹 지우지는 않는다', async () => {
    native = true
    await clearDeliveredRestNotification()
    expect(removeAllDeliveredMock).not.toHaveBeenCalled()
  })
})
