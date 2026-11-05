import { afterEach, describe, expect, it, vi } from 'vitest'
import * as motion from './motion'

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })
describe('visible motion replay', () => {
  // 재현(2026-11 "모션이 깜빡이고 두 번 도는 느낌"): 마운트하며 이미 돌기 시작한 모션을 첫 관찰 때 처음부터 다시 틀었고,
  // 스크롤로 나갔다 들어오거나 시트·확인창이 닫힐 때마다 차트가 지워졌다 다시 그려졌다. 방문마다 처음 보일 때 한 번만 돌아야 한다.
  type IO = { cb: IntersectionObserverCallback; observe: ReturnType<typeof vi.fn>; unobserve: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }
  const stubIO = () => {
    const io = { cb: () => {}, observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() } as IO
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { io.cb = cb } observe = io.observe; unobserve = io.unobserve; disconnect = io.disconnect })
    return io
  }
  const flush = async () => { for (let i = 0; i < 4; i++) await Promise.resolve() }

  it('plays each graphic once when first seen, discovers async graphics, and excludes event feedback', async () => {
    const io = stubIO()
    const root = document.createElement('div'); document.body.append(root)
    root.innerHTML = '<article data-motion-enter data-still></article><div class="rc-toast"></div>'
    const card = root.firstElementChild!, animate = vi.fn((_frames?: Keyframe[], _options?: KeyframeAnimationOptions) => ({ finished: Promise.resolve() }))
    Object.assign(card, { animate })
    const stop = motion.observeVisibleMotion(root)
    const visible = (el: Element, yes: boolean) => io.cb([{ target: el, isIntersecting: yes } as IntersectionObserverEntry], {} as IntersectionObserver)
    visible(card, true); visible(card, true)
    expect(animate).toHaveBeenCalledTimes(1)
    // 스크롤로 나갔다 다시 들어와도 다시 돌지 않는다
    visible(card, false); visible(card, true)
    expect(animate).toHaveBeenCalledTimes(1)
    // 화면 밖에서 마운트돼 이미 끝난 그림은 처음 보일 때 처음부터 한 번
    const chart = document.createElement('div'); chart.className = 'chart-bar'
    const play = vi.fn(); const animation = { animationName: 'growBar', currentTime: 500, playState: 'finished', play }
    Object.assign(chart, { getAnimations: () => [animation] }); root.append(chart)
    await flush()
    expect(io.observe).toHaveBeenCalledWith(chart)
    visible(chart, true)
    expect(animation.currentTime).toBe(0); expect(play).toHaveBeenCalledTimes(1)
    visible(chart, false); visible(chart, true)
    expect(play).toHaveBeenCalledTimes(1)
    expect(io.observe).not.toHaveBeenCalledWith(root.querySelector('.rc-toast'))
    // 시트가 열렸다 닫혀도 아래 화면 그림을 다시 그리지 않는다
    const modal = document.createElement('div'); modal.className = 'sheet-backdrop'; root.append(modal)
    await flush(); modal.remove(); await flush()
    expect(play).toHaveBeenCalledTimes(1)
    stop(); expect(io.disconnect).toHaveBeenCalledOnce()
  })

  it('never restarts a CSS motion that is already running (mounted on screen) or held paused by its owner', () => {
    const io = stubIO()
    const root = document.createElement('div'); document.body.append(root)
    root.innerHTML = '<div class="sheet"></div><svg><path class="hw-draw"></path></svg>'
    const sheet = root.querySelector('.sheet')!, draw = root.querySelector('.hw-draw')!
    const running = { animationName: 'sheetUp', currentTime: 30, playState: 'running', play: vi.fn() }
    const held = { animationName: 'hwDraw', currentTime: 0, playState: 'paused', play: vi.fn() }
    Object.assign(sheet, { getAnimations: () => [running] }); Object.assign(draw, { getAnimations: () => [held] })
    const stop = motion.observeVisibleMotion(root)
    io.cb([sheet, draw].map((target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry), {} as IntersectionObserver)
    expect(running.currentTime).toBe(30); expect(running.play).not.toHaveBeenCalled()
    expect(held.play).not.toHaveBeenCalled() // .hw-wait가 멈춰 둔 그리기를 공용 관찰자가 먼저 틀지 않는다
    expect((sheet as HTMLElement).style.animation).toBe('')
    stop()
  })

  it('replays what is on screen when the app comes back to the foreground', () => {
    const io = stubIO()
    const root = document.createElement('div'); document.body.append(root)
    root.innerHTML = '<div class="chart-line"></div>'
    const line = root.firstElementChild!, play = vi.fn()
    const animation = { animationName: 'drawLine', currentTime: 1000, playState: 'finished', play }
    Object.assign(line, { getAnimations: () => [animation] })
    const stop = motion.observeVisibleMotion(root)
    io.cb([{ target: line, isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(play).toHaveBeenCalledTimes(1)
    animation.currentTime = 1000
    document.dispatchEvent(new Event('visibilitychange'))
    expect(play).toHaveBeenCalledTimes(2)
    stop()
  })

  it('counts graphics first seen during the quiet window as already played (screen returned to with back)', () => {
    const io = stubIO()
    const root = document.createElement('div'); document.body.append(root)
    root.innerHTML = '<div class="chart-line"></div>'
    const line = root.firstElementChild!, play = vi.fn()
    Object.assign(line, { getAnimations: () => [{ animationName: 'drawLine', currentTime: 1000, playState: 'finished', play }] })
    const stop = motion.observeVisibleMotion(root, { quietMs: 450 })
    io.cb([{ target: line, isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    io.cb([{ target: line, isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
    io.cb([{ target: line, isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(play).not.toHaveBeenCalled()
    stop()
  })
  it('uses only opacity for reduced-motion entrance', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const el = document.createElement('div'), animate = vi.fn((_frames?: Keyframe[], _options?: KeyframeAnimationOptions) => ({ finished: Promise.resolve() }))
    Object.assign(el, { animate }); void motion.enter(el)
    expect(animate.mock.calls[0][0]).toEqual([{ opacity: 0 }, { opacity: 1 }])
  })
})
