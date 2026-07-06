import { describe, it, expect } from 'vitest'
import { liveActivityShouldRun, startRestLiveActivity, stopRestLiveActivity } from './restLiveActivityNative'

describe('liveActivityShouldRun (순수)', () => {
  it('미래 endsAt이면 true', () => {
    expect(liveActivityShouldRun(2000, 1000)).toBe(true)
  })
  it('과거/같은 시각/null이면 false', () => {
    expect(liveActivityShouldRun(1000, 1000)).toBe(false)
    expect(liveActivityShouldRun(500, 1000)).toBe(false)
    expect(liveActivityShouldRun(null, 1000)).toBe(false)
  })
})

describe('네이티브 래퍼 (웹/비-iOS 환경에선 no-op)', () => {
  it('웹(jsdom)에선 예외 없이 resolve', async () => {
    await expect(startRestLiveActivity(Date.now() + 60_000)).resolves.toBeUndefined()
    await expect(stopRestLiveActivity()).resolves.toBeUndefined()
  })
})
