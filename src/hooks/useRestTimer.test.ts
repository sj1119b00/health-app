import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useRestTimer } from './useRestTimer'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useRestTimer', () => {
  it('start하면 카운트다운하고 0에서 onComplete 호출', () => {
    const onComplete = vi.fn()
    const { result } = renderHook(() => useRestTimer(onComplete))

    act(() => result.current.start(3))
    expect(result.current.secondsLeft).toBe(3)
    expect(result.current.running).toBe(true)

    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current.secondsLeft).toBe(0)
    expect(result.current.running).toBe(false)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('skip하면 즉시 정지', () => {
    const { result } = renderHook(() => useRestTimer(() => {}))
    act(() => result.current.start(10))
    act(() => result.current.skip())
    expect(result.current.running).toBe(false)
  })

  it('addTime은 남은 시간을 늘린다', () => {
    const { result } = renderHook(() => useRestTimer(() => {}))
    act(() => result.current.start(5))
    act(() => result.current.addTime(30))
    expect(result.current.secondsLeft).toBe(35)
  })

  it('resume은 저장된 종료시각으로 복원, 지난 시각은 무시', () => {
    const { result } = renderHook(() => useRestTimer(() => {}))
    act(() => result.current.resume(Date.now() + 10000))
    expect(result.current.running).toBe(true)
    expect(result.current.secondsLeft).toBe(10)

    act(() => result.current.skip())
    act(() => result.current.resume(Date.now() - 5000)) // 이미 지난 시각
    expect(result.current.running).toBe(false)
  })

  it('endsAt을 노출해 저장에 쓸 수 있다', () => {
    const { result } = renderHook(() => useRestTimer(() => {}))
    act(() => result.current.start(60))
    expect(result.current.endsAt).toBeGreaterThan(Date.now())
  })
})
