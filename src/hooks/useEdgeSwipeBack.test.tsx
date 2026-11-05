import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { RouteFrame } from '../lib/RouteFrame'
import { useEdgeSwipeBack, swipeBackAllowed } from './useEdgeSwipeBack'
import { t } from '../i18n'

afterEach(() => { vi.useRealTimers(); document.querySelectorAll('.rd-ghost').forEach((g) => g.remove()) })

const Back = ({ to }: { to?: string }) => { const nav = useNavigate(); return <button aria-label={t('common.back')} onClick={() => (to ? nav(to) : nav(-1))}>b</button> }
function Shell({ enabled = true }: { enabled?: boolean }) {
  const location = useLocation(), navType = useNavigationType()
  useEdgeSwipeBack(enabled, location.pathname)
  return (
    <div className="app">
      <RouteFrame path={location.pathname} navType={navType} visit={location.key}>
        <Routes location={location}>
          <Route path="/" element={<p>home</p>} />
          <Route path="/routines" element={<p>routines</p>} />
          <Route path="/detail" element={<div><Back /><p>detail</p></div>} />
          <Route path="/body" element={<div><Back to="/settings" /><p>body</p></div>} />
          <Route path="/settings" element={<p>settings</p>} />
          <Route path="/plain" element={<p>plain</p>} />
          <Route path="/footed" element={<div><Back /><p>footed</p><div className="rdo-foot">bar</div></div>} />
          <Route path="/workout" element={<div><Back /><p>workout</p></div>} />
        </Routes>
      </RouteFrame>
    </div>
  )
}
const mount = (entries: string[], enabled = true) => render(<MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}><Shell enabled={enabled} /></MemoryRouter>)
const live = () => document.querySelector<HTMLElement>('.app > .screen-anim')!
/** 왼쪽 x0에서 시작해 x1까지 가로로 밀고 놓는다(중간에 한 번 더 움직여 손가락 따라가기를 확인할 수 있게) */
function swipe(x0: number, x1: number, opts: { dy?: number; release?: boolean } = {}) {
  const target = live()
  fireEvent.touchStart(target, { touches: [{ clientX: x0, clientY: 300 }] })
  fireEvent.touchMove(target, { touches: [{ clientX: x0 + 15, clientY: 300 + (opts.dy ?? 0) }] })
  fireEvent.touchMove(target, { touches: [{ clientX: x1, clientY: 300 + (opts.dy ?? 0) }] })
  if (opts.release !== false) fireEvent.touchEnd(target, { touches: [] })
}

describe('iOS edge swipe back', () => {
  it('follows the finger and goes back like the back button when swiped far enough', () => {
    mount(['/', '/detail'])
    swipe(5, 300, { release: false })
    expect(live().style.left).toBe('295px') // 손가락을 따라 화면이 옮겨진다
    fireEvent.touchEnd(live(), { touches: [] })
    expect(screen.getByText('home')).toBeInTheDocument()
    // 지금 위치에서 복제된 이전 화면이 오른쪽으로 빠지고(pop 모션), 아래 화면이 제자리로 돌아온다
    expect(document.querySelector('.rd-ghost.m-push-out')).not.toBeNull()
    expect(live().classList.contains('rd-under-back')).toBe(true)
  })

  it('uses the pop motion even when the screen back button pushes to a route', () => {
    mount(['/settings', '/body'])
    swipe(5, 700)
    expect(screen.getByText('settings')).toBeInTheDocument()
    expect(document.querySelector('.rd-ghost.m-push-out')).not.toBeNull()
  })

  it('moves the fixed bottom bar with the screen and puts it back', () => {
    vi.useFakeTimers()
    mount(['/', '/footed'])
    const bar = () => live().querySelector<HTMLElement>('.rdo-foot')!
    swipe(5, 30, { release: false })
    expect(bar().style.transform).toBe('translateX(25px)') // position:fixed라 화면의 left를 따라가지 않으므로 따로 옮긴다
    fireEvent.touchEnd(live(), { touches: [] })
    act(() => { vi.advanceTimersByTime(300) })
    expect(bar().style.transform).toBe('')
    swipe(5, 700)
    expect(screen.getByText('home')).toBeInTheDocument()
    // 복제본 상자는 손가락 위치에 놓이므로 바에 따로 옮긴 거리가 남으면 두 배로 밀린다
    expect(document.querySelector<HTMLElement>('.rd-ghost .rdo-foot')!.style.transform).toBe('')
  })

  it('springs back without navigating on a short drag', () => {
    vi.useFakeTimers()
    mount(['/', '/detail'])
    swipe(5, 30)
    expect(screen.getByText('detail')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(300) })
    expect(live().style.left).toBe('')
    expect(live().style.position).toBe('')
  })

  it('ignores touches away from the edge, vertical drags, open modals, and when disabled', () => {
    const { unmount } = mount(['/', '/detail'])
    swipe(80, 600) // 가장자리가 아님
    swipe(5, 20, { dy: 200 }) // 세로 스크롤
    const modal = document.createElement('div'); modal.setAttribute('aria-modal', 'true'); document.body.appendChild(modal)
    swipe(5, 700) // 시트가 열려 있음
    modal.remove()
    expect(screen.queryByText('home')).toBeNull() // 'detail'은 pop 복제본에도 남으므로 이전 화면이 안 떴는지로 본다
    expect(screen.getByText('detail')).toBeInTheDocument()
    expect(live().style.left).toBe('')
    unmount()
    mount(['/', '/detail'], false)
    swipe(5, 700)
    expect(screen.queryByText('home')).toBeNull()
  })

  it('ignores swipes while a bottom sheet without aria-modal is open (ExercisePicker·BodyCompPrompt on RoutineEdit)', () => {
    mount(['/', '/detail'])
    const sheet = document.createElement('div'); sheet.className = 'sheet-backdrop'; document.body.appendChild(sheet)
    swipe(5, 700)
    sheet.remove()
    expect(screen.queryByText('home')).toBeNull()
    expect(live().style.left).toBe('')
  })

  it('cancels the first small rightward move (before claiming) so iOS does not start scrolling, but not a vertical one', () => {
    mount(['/', '/detail'])
    fireEvent.touchStart(live(), { touches: [{ clientX: 5, clientY: 300 }] })
    expect(fireEvent.touchMove(live(), { touches: [{ clientX: 9, clientY: 301 }] })).toBe(false) // 막힘
    fireEvent.touchEnd(live(), { touches: [] })
    fireEvent.touchStart(live(), { touches: [{ clientX: 5, clientY: 300 }] })
    expect(fireEvent.touchMove(live(), { touches: [{ clientX: 6, clientY: 305 }] })).toBe(true) // 세로는 그대로
    fireEvent.touchEnd(live(), { touches: [] })
  })

  it('does nothing on root tabs, the workout screen, or screens without a back button', () => {
    for (const path of ['/routines', '/workout', '/plain']) {
      const { unmount } = mount(['/', path])
      swipe(5, 700)
      expect(screen.queryByText('home')).toBeNull()
      expect(screen.getByText(path.slice(1))).toBeInTheDocument()
      expect(live().style.left).toBe('')
      unmount()
    }
    expect(swipeBackAllowed('/')).toBe(false)
    expect(swipeBackAllowed('/workout')).toBe(false)
    expect(swipeBackAllowed('/grit')).toBe(true)
  })
})
