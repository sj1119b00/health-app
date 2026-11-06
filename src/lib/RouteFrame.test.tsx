import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { RouteFrame } from './RouteFrame'
import AppDialog from '../components/AppDialog'
import { appConfirm, clearDialogs } from './dialog'
import { MOTION_VISIBLE } from './motion'
import { useMotionReturn } from './motionVisit'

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

  // 2026-11: 확인창이 닫힐 때 아래 화면 그림을 다시 틀면 지워졌다 다시 그려져 깜빡였다 → 처음 보일 때 한 번만(닫혀도 다시 틀지 않음)
  it('does not replay the screen under a global dialog when it closes', async () => {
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
    expect(replay).toHaveBeenCalledTimes(1)
  })
})

// 재현(2026-11 "모션이 깜빡이고 두 번 도는 느낌·꼬인 느낌"):
// · 들어오는 화면의 카드 떠오름이 화면 넘김과 겹쳐 두 번 움직였고, 뒤로 돌아온 화면은 처음 온 것처럼 등장·그리기를 다시 했다.
// · 상세의 뒤로 버튼이 탭 첫 화면으로 push하면 모션이 아예 없었다(스와이프로는 '뒤로' 모션 — 같은 동작이 다르게 보임).
// · 전환 transform 때문에 화면 안 고정 바(.rdo-foot)가 화면 끝으로 밀려 사라졌다가 전환이 끝나면 튀어나왔다.
// · 빨리 두 번 이동하면 복제본이 겹쳐 쌓였다.
describe('one motion per navigation', () => {
  type Fake = { animationName: string; playState: string; effect: { target: Element; getComputedTiming: () => { endTime: number } }; finish: () => void }
  const fakes = new Map<Element, Fake[]>()
  const animsOf = (el: Element): Fake[] => {
    if (!fakes.has(el)) fakes.set(el, (el.getAttribute('data-anim') ?? '').split(' ').filter(Boolean).map((name) => {
      const a: Fake = { animationName: name, playState: 'running', effect: { target: el, getComputedTiming: () => ({ endTime: name === 'mPulse' ? Infinity : 500 }) }, finish: vi.fn(() => { a.playState = 'finished' }) }
      return a
    }))
    return fakes.get(el)!
  }
  beforeEach(() => {
    fakes.clear()
    Object.assign(Element.prototype, { getAnimations(this: Element, o?: { subtree?: boolean }) { return [this, ...(o?.subtree ? this.querySelectorAll('[data-anim]') : [])].flatMap(animsOf) } })
  })
  afterEach(() => { delete (Element.prototype as { getAnimations?: unknown }).getAnimations })
  const anim = (el: Element | null, name: string) => animsOf(el!).find((a) => a.animationName === name)!

  function Back() { const nav = useNavigate(); return <button onClick={() => nav(-1)}>back</button> }
  function Probe() { return <i data-testid="ret">{String(useMotionReturn())}</i> }
  function App2() {
    const location = useLocation()
    return (
      <Frame>
        <Routes location={location}>
          <Route path="/" element={<><Probe /><div className="card" data-anim="mRise mPulse" /><svg><path className="line" data-anim="drawLine" /></svg><Go to="/detail" label="open" /><Go to="/routines" label="to routines" /></>} />
          <Route path="/routines" element={<><Probe /><div className="card" data-anim="mRise" /><svg><path className="line" data-anim="drawLine" /></svg></>} />
          <Route path="/detail" element={<><Probe /><Back /><Go to="/" label="home (push)" /><div className="rdo-foot" /></>} />
          <Route path="/detail/sub" element={<Go to="/detail" label="up (push)" />} />
        </Routes>
      </Frame>
    )
  }

  it('forward slide: settles the incoming entrance but keeps data motion (chart) drawing and the slide itself', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter><App2 /></MemoryRouter>)
    expect(anim(container.querySelector('.card'), 'mRise').finish).not.toHaveBeenCalled() // 앱 첫 화면은 등장 그대로
    fireEvent.click(screen.getByText('to routines'))
    const frame = container.querySelector<HTMLElement>('.screen-anim')!
    expect(frame.classList.contains('m-in-r')).toBe(true)
    expect(anim(container.querySelector('.card'), 'mRise').finish).toHaveBeenCalled()
    expect(anim(container.querySelector('.line'), 'drawLine').finish).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="ret"]')!.textContent).toBe('false')
  })

  it('back: the screen returned to shows as it was (entrance and drawing settled, endless motion untouched)', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter><App2 /></MemoryRouter>)
    fireEvent.click(screen.getByText('open'))
    act(() => { vi.advanceTimersByTime(450) })
    fireEvent.click(screen.getByText('back'))
    const card = container.querySelector('.card'), line = container.querySelector('.line')
    expect(anim(card, 'mRise').finish).toHaveBeenCalled()
    expect(anim(line, 'drawLine').finish).toHaveBeenCalled()
    expect(anim(card, 'mPulse').finish).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="ret"]')!.textContent).toBe('true')
  })

  it('settles elements that mount late (data arriving) during the transition, not after it', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter><App2 /></MemoryRouter>)
    fireEvent.click(screen.getByText('to routines'))
    const frame = container.querySelector('.screen-anim')!
    const late = document.createElement('div'); late.setAttribute('data-anim', 'mRise')
    act(() => { frame.append(late) })
    return Promise.resolve().then(() => {
      expect(anim(late, 'mRise').finish).toHaveBeenCalled()
      act(() => { vi.advanceTimersByTime(450) })
      const after = document.createElement('div'); after.setAttribute('data-anim', 'mInUp')
      frame.append(after)
      return Promise.resolve().then(() => expect(anim(after, 'mInUp').finish).not.toHaveBeenCalled())
    })
  })

  it('a detail back button that pushes to a tab root still plays the back (pop) motion', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter initialEntries={['/detail']}><App2 /></MemoryRouter>)
    fireEvent.click(screen.getByText('home (push)'))
    expect(document.body.querySelector('.rd-ghost.m-push-out.rd-pop-ghost')).not.toBeNull()
    expect(container.querySelector('.screen-anim.rd-under-back')).not.toBeNull()
    expect(container.querySelector('[data-testid="ret"]')!.textContent).toBe('true')
  })

  it('a sub-page back button that pushes to its parent path still plays the back (pop) motion', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter initialEntries={['/detail/sub']}><App2 /></MemoryRouter>)
    fireEvent.click(screen.getByText('up (push)')) // 예: 사진 가져오기 설명서 → 사진 가져오기
    expect(document.body.querySelector('.rd-ghost.m-push-out.rd-pop-ghost')).not.toBeNull()
    expect(container.querySelector('.screen-anim.rd-under-back')).not.toBeNull()
  })

  it('pins both screens to the viewport during the slide (fixed bars stay put), then restores flow and scroll', () => {
    vi.useFakeTimers()
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 640 })
    const { container } = render(<MemoryRouter><App2 /></MemoryRouter>)
    fireEvent.click(screen.getByText('open')) // 홈(스크롤 640)에서 상세로
    const live = container.querySelector<HTMLElement>('.screen-anim')!, ghost = document.body.querySelector<HTMLElement>('.rd-ghost')!
    expect(live.style.position).toBe('fixed'); expect(ghost.style.position).toBe('fixed')
    expect(parseFloat(live.style.top) + parseFloat(live.style.height)).toBe(window.innerHeight) // 화면 안 고정 바의 기준 = 뷰포트 아래 끝
    act(() => { vi.advanceTimersByTime(450) })
    expect(live.style.position).toBe(''); expect(document.body.querySelector('.rd-ghost')).toBeNull()
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0) // 상세는 맨 위에서
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 120 })
    fireEvent.click(screen.getByText('back'))
    act(() => { vi.advanceTimersByTime(450) })
    expect(scrollTo).toHaveBeenLastCalledWith(0, 640) // 뒤로 오면 떠날 때 자리
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
  })

  it('keeps the edge-swipe finger offset on the outgoing ghost (no jump back before it slides out)', () => {
    vi.useFakeTimers()
    const { container } = render(<MemoryRouter initialEntries={['/', '/detail']} initialIndex={1}><App2 /></MemoryRouter>)
    Object.assign(container.querySelector<HTMLElement>('.screen-anim')!.style, { position: 'relative', left: '120px' })
    fireEvent.click(screen.getByText('back'))
    expect(document.body.querySelector<HTMLElement>('.rd-ghost.m-push-out')!.style.left).toBe('120px')
  })

  it('a quick second navigation ends the first transition instead of stacking ghosts', () => {
    vi.useFakeTimers()
    render(<MemoryRouter><App2 /></MemoryRouter>)
    fireEvent.click(screen.getByText('open'))
    fireEvent.click(screen.getByText('back'))
    expect(document.body.querySelectorAll('.rd-ghost')).toHaveLength(1)
  })
})

