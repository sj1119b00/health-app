import { describe, it, expect, vi, beforeEach } from 'vitest'

// vi.mock 팩토리는 호이스팅되므로 참조할 mock은 vi.hoisted로 감싼다(restTimerNative.test.ts와 동일 관례).
const { startRestOverlayMock } = vi.hoisted(() => ({
  startRestOverlayMock: vi.fn(async () => {}),
}))
let platform = 'web'

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => platform, isNativePlatform: () => platform !== 'web' },
  registerPlugin: () => ({
    hasOverlayPermission: vi.fn(async () => ({ granted: false })),
    requestOverlayPermission: vi.fn(async () => {}),
    startRestOverlay: startRestOverlayMock,
    stopRestOverlay: vi.fn(async () => {}),
  }),
}))

import { overlayShouldRun, startRestOverlay, stopRestOverlay, hasOverlayPermission } from './restOverlayNative'

beforeEach(() => { vi.clearAllMocks(); platform = 'web' })

describe('overlayShouldRun (순수)', () => {
  it('미래 endsAt이면 true', () => {
    expect(overlayShouldRun(2000, 1000)).toBe(true)
  })
  it('과거/같은 시각/null이면 false', () => {
    expect(overlayShouldRun(1000, 1000)).toBe(false)
    expect(overlayShouldRun(500, 1000)).toBe(false)
    expect(overlayShouldRun(null, 1000)).toBe(false)
  })
})

describe('네이티브 래퍼 (웹 환경에선 no-op)', () => {
  it('웹(jsdom)에선 예외 없이 resolve, 권한은 false', async () => {
    await expect(startRestOverlay(Date.now() + 60_000)).resolves.toBeUndefined()
    await expect(stopRestOverlay()).resolves.toBeUndefined()
    await expect(hasOverlayPermission()).resolves.toBe(false)
  })
})

// notifTitle/channelName이 t()로 번역된 값으로 실리는지는 웹 no-op 테스트로는 잡히지 않는다 — 안드로이드 경로를 직접 확인.
describe('startRestOverlay 페이로드 (안드로이드)', () => {
  it('t()로 번역된 알림 제목·채널명을 실어 보낸다(ko 기본)', async () => {
    platform = 'android'
    await startRestOverlay(Date.now() + 60_000)
    expect(startRestOverlayMock).toHaveBeenCalledWith({
      remainingMs: expect.any(Number),
      notifTitle: '휴식 중',
      channelName: '휴식 타이머',
    })
  })
})
