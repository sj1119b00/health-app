import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useRef } from 'react'
import { CountUpContext, useCountUpText } from './countUp'
import { MOTION_VISIBLE } from '../lib/motion'
function Probe({ text }: { text: string }) { const ref = useRef<HTMLSpanElement>(null); return <span ref={ref} data-testid="n">{useCountUpText(text, ref)}</span> }
afterEach(() => vi.unstubAllGlobals())
it('replays retained numbers on visibility and late data, cancels RAF on unmount', () => {
  let cb: FrameRequestCallback = () => {}; const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', vi.fn((next: FrameRequestCallback) => { cb = next; return 1 })); vi.stubGlobal('cancelAnimationFrame', cancel)
  const { rerender, unmount } = render(<CountUpContext.Provider value><Probe text="1,200.0" /></CountUpContext.Provider>)
  act(() => cb(0)); act(() => cb(900)); expect(screen.getByTestId('n').textContent).toBe('1,200.0')
  act(() => screen.getByTestId('n').dispatchEvent(new Event(MOTION_VISIBLE)))
  expect(screen.getByTestId('n').textContent).toBe('0.0')
  act(() => cb(1000)); act(() => cb(1800))
  rerender(<CountUpContext.Provider value><Probe text="2,000.5" /></CountUpContext.Provider>)
  expect(screen.getByTestId('n').textContent).toBe('0.0')
  unmount(); expect(cancel).toHaveBeenCalled()
})
