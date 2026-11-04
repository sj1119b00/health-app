import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { MotionViewport } from './MotionViewport'
import AppDialog from '../components/AppDialog'
import { appConfirm, clearDialogs } from './dialog'
import { MOTION_VISIBLE } from './motion'
afterEach(() => { act(() => clearDialogs()); vi.unstubAllGlobals() })
function Form() {
  const [value, setValue] = useState(''), nav = useNavigate()
  return <><input aria-label="draft" value={value} onChange={e => setValue(e.target.value)} /><button onClick={() => nav('/detail', { state: { visit: true } })}>revisit</button></>
}
function RoutedForm() {
  const location = useLocation()
  return <MotionViewport><Routes location={location} key={location.pathname}><Route path="/detail" element={<Form />} /></Routes></MotionViewport>
}
function Probe() {
  const nav = useNavigate(), [n, setN] = useState(0)
  return <MotionViewport><button onClick={() => setN(n + 1)}>value {n}</button><button onClick={() => nav('/detail')}>push</button><button onClick={() => nav(-1)}>back</button><button onClick={() => nav('/detail', { state: { visit: true } })}>same</button></MotionViewport>
}
describe('navigation motion boundary', () => {
  it('preserves input owned by a real Routes child on same-path navigation', () => {
    render(<MemoryRouter initialEntries={['/detail']}><RoutedForm /></MemoryRouter>)
    const input = screen.getByLabelText('draft')
    fireEvent.change(input, { target: { value: 'unsaved workout' } })
    fireEvent.click(screen.getByText('revisit'))
    expect(screen.getByLabelText('draft')).toBe(input)
    expect(input).toHaveValue('unsaved workout')
  })
  it('replays uncovered screen after actual global sibling AppDialog, excluding covered content', async () => {
    const callbacks: IntersectionObserverCallback[] = []
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { callbacks.push(cb) } observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn() })
    const { container } = render(<MemoryRouter><MotionViewport><div data-motion-count /></MotionViewport><AppDialog /></MemoryRouter>)
    const target = container.querySelector('[data-motion-count]')!, replay = vi.fn()
    target.addEventListener(MOTION_VISIBLE, replay)
    const visible = (yes: boolean) => callbacks[0]([{ target, isIntersecting: yes } as IntersectionObserverEntry], {} as IntersectionObserver)
    act(() => visible(true)); expect(replay).toHaveBeenCalledTimes(1)
    let answer: Promise<boolean> | undefined
    await act(async () => { answer = appConfirm('Keep draft?', { cancelText: 'Cancel' }) })
    expect(screen.getByRole('alertdialog')).toHaveAttribute('aria-modal', 'true')
    act(() => { visible(false); visible(true) })
    expect(replay).toHaveBeenCalledTimes(1)
    await act(async () => fireEvent.click(screen.getByText('Cancel')))
    expect(await answer).toBe(false)
    expect(replay).toHaveBeenCalledTimes(2)
  })
  it('initial, push, POP and same-path navigation replay without resetting child state', () => {
    const { container } = render(<MemoryRouter><Probe /></MemoryRouter>)
    expect(container.querySelector('.anim-fade')).not.toBeNull()
    fireEvent.click(screen.getByText('value 0')); fireEvent.click(screen.getByText('push'))
    expect(container.querySelector('.anim-pushR')).not.toBeNull()
    expect(screen.getByText('value 1')).toBeTruthy()
    fireEvent.click(screen.getByText('same'))
    expect(screen.getByText('value 1')).toBeTruthy()
    fireEvent.click(screen.getByText('back'))
    expect(container.querySelector('.anim-pushL')).not.toBeNull()
    fireEvent.click(screen.getByText('back'))
    expect(container.querySelector('.anim-fade')).not.toBeNull()
  })
})
