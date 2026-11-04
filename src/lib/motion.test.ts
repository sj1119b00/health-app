import { afterEach, describe, expect, it, vi } from 'vitest'
import * as motion from './motion'

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })
describe('visible motion replay', () => {
  it('replays each visible entry, discovers async graphics, and excludes event feedback', async () => {
    let callback: IntersectionObserverCallback = () => {}
    const observe = vi.fn(), disconnect = vi.fn()
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { callback = cb } observe = observe; unobserve = vi.fn(); disconnect = disconnect })
    const root = document.createElement('div'); document.body.append(root)
    root.innerHTML = '<article class="hw-card" data-still></article><div class="rc-toast"></div>'
    const card = root.firstElementChild!, animate = vi.fn((_frames?: Keyframe[], _options?: KeyframeAnimationOptions) => ({ finished: Promise.resolve() }))
    Object.assign(card, { animate })
    expect(motion).toHaveProperty('observeVisibleMotion')
    const stop = motion.observeVisibleMotion(root)
    const visible = (el: Element, yes: boolean) => callback([{ target: el, isIntersecting: yes } as IntersectionObserverEntry], {} as IntersectionObserver)
    visible(card, true); visible(card, true)
    expect(animate).toHaveBeenCalledTimes(1)
    await Promise.resolve(); await Promise.resolve()
    visible(card, false); visible(card, true)
    expect(animate).toHaveBeenCalledTimes(2)
    // An in-flight entrance crossing the viewport edge must not restart itself.
    visible(card, false); visible(card, true)
    expect(animate).toHaveBeenCalledTimes(2)
    const chart = document.createElement('div'); chart.className = 'chart-bar'
    const play = vi.fn(); const animation = { animationName: 'growBar', currentTime: 500, play }
    Object.assign(chart, { getAnimations: () => [animation] }); root.append(chart)
    await Promise.resolve()
    expect(observe).toHaveBeenCalledWith(chart)
    visible(chart, true)
    expect(animation.currentTime).toBe(0); expect(play).toHaveBeenCalledTimes(1)
    expect(observe).not.toHaveBeenCalledWith(root.querySelector('.rc-toast'))
    const modal = document.createElement('div'); modal.className = 'sheet-backdrop'; root.append(modal)
    await Promise.resolve(); modal.remove(); await Promise.resolve()
    expect(play).toHaveBeenCalledTimes(2) // uncovered region, not only newly mounted DOM
    stop(); expect(disconnect).toHaveBeenCalledOnce()
  })
  it('reconciles real scroll-out only after concurrent entrances settle, without self-loop or disposed observers', async () => {
    let callback: IntersectionObserverCallback = () => {}
    const observe = vi.fn(), unobserve = vi.fn()
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { callback = cb } observe = observe; unobserve = unobserve; disconnect = vi.fn() })
    const root = document.createElement('div'); document.body.append(root)
    root.innerHTML = '<div class="hw-card"></div>'
    const card = root.firstElementChild!
    let finishWAAPI = () => {}, finishCSS = () => {}
    const animate = vi.fn(() => ({ finished: new Promise<void>(r => { finishWAAPI = r }) }))
    const css = { animationName: 'arrive', play: vi.fn(), finished: new Promise<void>(r => { finishCSS = r }) }
    Object.assign(card, { animate, getAnimations: () => [css] })
    const stop = motion.observeVisibleMotion(root)
    const visible = (yes: boolean) => callback([{ target: card, isIntersecting: yes } as IntersectionObserverEntry], {} as IntersectionObserver)
    const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }
    visible(true); visible(false)
    finishWAAPI(); await flush()
    expect(observe).toHaveBeenCalledTimes(1) // CSS is still running
    visible(true); expect(animate).toHaveBeenCalledTimes(1)
    finishCSS(); await flush()
    expect(unobserve).toHaveBeenCalledWith(card)
    expect(observe).toHaveBeenCalledTimes(2) // fresh, untransformed intersection
    visible(true); expect(animate).toHaveBeenCalledTimes(1) // no transform-induced loop
    visible(false); visible(true); visible(false)
    finishWAAPI(); await flush()
    visible(false); visible(true) // true scroll-out during entrance can replay
    expect(animate).toHaveBeenCalledTimes(3)
    stop(); const count = observe.mock.calls.length
    finishWAAPI(); await flush()
    expect(observe).toHaveBeenCalledTimes(count)
  })
  it('uses only opacity for reduced-motion entrance', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const el = document.createElement('div'), animate = vi.fn((_frames?: Keyframe[], _options?: KeyframeAnimationOptions) => ({ finished: Promise.resolve() }))
    Object.assign(el, { animate }); void motion.enter(el)
    expect(animate.mock.calls[0][0]).toEqual([{ opacity: 0 }, { opacity: 1 }])
  })
})
