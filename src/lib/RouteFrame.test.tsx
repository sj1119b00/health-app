import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { RouteFrame } from './RouteFrame'
import AppDialog from '../components/AppDialog'
import { appConfirm, clearDialogs } from './dialog'
import { MOTION_VISIBLE } from './motion'

// main #11 MotionViewport 테스트를 2026-11 리디자인의 RouteFrame(경로 전환 모션)으로 옮긴 것.
afterEach(() => { act(() => clearDialogs()); vi.unstubAllGlobals(); vi.useRealTimers(); document.querySelectorAll('.rd-ghost').forEach((g) => g.remove()) })
function Frame({ children }: { children: ReactNode }) {
  const location = useLocation(), navType = useNavigationType()
  return <RouteFrame path={location.pathname} navType={navType} visit={location.key}>{children}</RouteFrame>
}
function Form() {
  const [value, setValue] = useState(''), nav = useNavigate()
  return <><input aria-label="draft" value={value} onChange={e => setValue(e.target.value)} /><button onClick={() => nav('/detail', { state: { visit: true } })}>revisit</button></>
}
function Go({ to, label }: { to: string; label: string }) { const nav = useNavigate(); return <button onClick={() => nav(to)}>{label}</button> }
function Routed() {
  const location = useLocation()
  return (
    <Frame>
      <Routes location={location}>
        <Route path="/detail" element={<Form />} />
        <Route path="/" element={<Go to="/routines" label="to routines" />} />
        <Route path="/routines" element={<Go to="/" label="to home" />} />
      </Routes>
    </Frame>
  )
}

describe('route frame motion', () => {
  it('keeps unsaved input on same-path navigation', () => {
    render(<MemoryRouter initialEntries={['/detail']}><Routed /></MemoryRouter>)
    const input = screen.getByLabelText('draft')
    fireEvent.change(input, { target: { value: 'unsaved workout' } })
    fireEvent.click(screen.getByText('revisit'))
    expect(screen.getByLabelText('draft')).toBe(input)
    expect(input).toHaveValue('unsaved workout')
  })

  it('slides tabs in their direction and removes the non-clickable ghost afterwards', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter initialEntries={['/']}><Routed /></MemoryRouter>)
    fireEvent.click(screen.getByText('to routines')) // 홈(0) → 루틴(1): 새 화면은 오른쪽에서
    expect(container.querySelector('.screen-anim.m-in-r')).not.toBeNull()
    const ghost = document.body.querySelector<HTMLElement>('.rd-ghost.m-out-r')!
    expect(ghost).not.toBeNull()
    expect(ghost.style.pointerEvents).toBe('none')
    expect(ghost).toHaveAttribute('aria-hidden', 'true')
    act(() => { vi.advanceTimersByTime(450) })
    expect(document.body.querySelector('.rd-ghost')).toBeNull()
    fireEvent.click(screen.getByText('to home')) // 루틴 → 홈: 왼쪽에서
    expect(container.querySelector('.screen-anim.m-in-l')).not.toBeNull()
  })

  it('replays uncovered screen motion after a global dialog closes', async () => {
    const callbacks: IntersectionObserverCallback[] = []
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { callbacks.push(cb) } observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn() })
    const { container } = render(<MemoryRouter><Frame><div data-motion-count /></Frame><AppDialog /></MemoryRouter>)
    const target = container.querySelector('[data-motion-count]')!, replay = vi.fn()
    target.addEventListener(MOTION_VISIBLE, replay)
    const visible = (yes: boolean) => callbacks[0]([{ target, isIntersecting: yes } as IntersectionObserverEntry], {} as IntersectionObserver)
    act(() => visible(true)); expect(replay).toHaveBeenCalledTimes(1)
    let answer: Promise<boolean> | undefined
    await act(async () => { answer = appConfirm('Keep draft?', { cancelText: 'Cancel' }) })
    act(() => { visible(false); visible(true) })
    expect(replay).toHaveBeenCalledTimes(1)
    await act(async () => fireEvent.click(screen.getByText('Cancel')))
    expect(await answer).toBe(false)
    expect(replay).toHaveBeenCalledTimes(2)
  })
})
