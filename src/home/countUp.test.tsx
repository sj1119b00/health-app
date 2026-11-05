import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CountUpContext, useCountUpText } from './countUp'
import { MOTION_VISIBLE } from '../lib/motion'
function Probe({ text }: { text: string }) { return <span data-testid="n">{useCountUpText(text)}</span> }
afterEach(() => vi.unstubAllGlobals())
// 홈 카드가 보였다 숨었다 할 때마다 숫자가 0으로 돌아가 다시 굴러 "두 번 도는" 느낌이 났다 → 켜지는 순간 한 번만(값이 바뀌면 그 값으로 다시).
it('counts once when enabled, ignores visibility replays, recounts only for new data, cancels RAF on unmount', () => {
  let cb: FrameRequestCallback = () => {}; const raf = vi.fn((next: FrameRequestCallback) => { cb = next; return 1 }), cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', raf); vi.stubGlobal('cancelAnimationFrame', cancel)
  const ui = (on: boolean, text: string) => <CountUpContext.Provider value={on}><Probe text={text} /></CountUpContext.Provider>
  const { rerender, unmount } = render(ui(false, '1,200.0'))
  expect(screen.getByTestId('n').textContent).toBe('1,200.0'); expect(raf).not.toHaveBeenCalled()
  rerender(ui(true, '1,200.0'))
  expect(screen.getByTestId('n').textContent).toBe('0.0'); expect(raf).toHaveBeenCalledTimes(1)
  act(() => cb(0)); act(() => cb(900)); expect(screen.getByTestId('n').textContent).toBe('1,200.0')
  const calls = raf.mock.calls.length
  act(() => { screen.getByTestId('n').dispatchEvent(new Event(MOTION_VISIBLE, { bubbles: true })) })
  expect(screen.getByTestId('n').textContent).toBe('1,200.0'); expect(raf).toHaveBeenCalledTimes(calls)
  rerender(ui(true, '2,000.5'))
  expect(screen.getByTestId('n').textContent).toBe('0.0')
  unmount(); expect(cancel).toHaveBeenCalled()
})
