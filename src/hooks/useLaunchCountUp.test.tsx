import { describe, it, expect } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, waitFor, act } from '@testing-library/react'
import { useLaunchCountUp } from './useLaunchCountUp'

function Probe({ target }: { target: number }) {
  const n = useLaunchCountUp(target)
  return <div data-testid="n">{n}</div>
}

// jsdom의 visibilityState는 읽기 전용이라 defineProperty로 흉내낸다
function setVis(v: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
}

describe('useLaunchCountUp (앱 켤 때마다 그릿 숫자 굴러가기)', () => {
  it('첫 표시는 0에서 시작해 target에 안착한다', async () => {
    render(<Probe target={120} />)
    expect(screen.getByTestId('n').textContent).toBe('0')
    await waitFor(() => expect(screen.getByTestId('n').textContent).toBe('120'), { timeout: 3000 })
  })

  it('replays after a completed animation and screen revisit', async () => {
    const { unmount } = render(<Probe target={50} />)
    await waitFor(() => expect(screen.getByTestId('n').textContent).toBe('50'), { timeout: 3000 })
    // 반올림 때문에 표시가 50이어도 아직 완주(p=1) 전일 수 있다 → 남은 재생 시간만큼 기다린다
    await act(() => new Promise((r) => setTimeout(r, 500)))
    unmount()
    render(<Probe target={50} />)
    expect(screen.getByTestId('n').textContent).toBe('0')
  })

  it('StrictMode 이중 마운트에서도 숫자가 끝까지 굴러간다(k=0 멈춤 회귀 방지)', async () => {
    setVis('hidden') // 다음 마운트가 재생 대상이 되도록 재무장
    setVis('visible')
    render(<StrictMode><Probe target={90} /></StrictMode>)
    await waitFor(() => expect(screen.getByTestId('n').textContent).toBe('90'), { timeout: 3000 })
  })

  it('백그라운드로 갔다 돌아오면(앱 다시 켬) 다시 굴러간다', async () => {
    render(<Probe target={80} />)
    await waitFor(() => expect(screen.getByTestId('n').textContent).toBe('80'), { timeout: 3000 })
    setVis('hidden')
    setVis('visible')
    expect(Number(screen.getByTestId('n').textContent)).toBeLessThan(80)
    await waitFor(() => expect(screen.getByTestId('n').textContent).toBe('80'), { timeout: 3000 })
  })

  it('late score data starts a fresh presentation count without remount', async () => {
    const { rerender } = render(<Probe target={0} />)
    await act(() => new Promise((r) => setTimeout(r, 1000)))
    rerender(<Probe target={80} />)
    expect(screen.getByTestId('n').textContent).toBe('0')
    await waitFor(() => expect(screen.getByTestId('n').textContent).toBe('80'), { timeout: 3000 })
  })

  it('reduced-motion이면 굴러가지 않고 즉시 target', () => {
    setVis('hidden') // 재무장시켜 "굴러갈 상황"을 만든 뒤 reduce가 이기는지 확인
    setVis('visible')
    const orig = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: true, media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      render(<Probe target={70} />)
      expect(screen.getByTestId('n').textContent).toBe('70')
    } finally {
      window.matchMedia = orig
    }
  })
})
