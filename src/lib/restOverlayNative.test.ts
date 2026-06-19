import { describe, it, expect } from 'vitest'
import { overlayShouldRun, startRestOverlay, stopRestOverlay, hasOverlayPermission } from './restOverlayNative'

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
