/**
 * AI 개인화 모션(목업 docs/design/ai/08-motion.html · assets/motion.js 포팅). Web Animations API, 의존성 없음.
 * - 화면·영역이 보일 때 등장 모션을 재생한다. 삭제·성공 피드백은 실제 상태 변화에만 재생한다.
 * - 같은 카드는 사라졌다 생기지 않고 새 자리로 이동(FLIP). transform·opacity만 쓰고 끝나면 아무것도 움직이지 않는다.
 * - 나타남은 위에서 살짝 내려앉기, 사라짐은 나타남보다 빠르게.
 * - prefers-reduced-motion: 이동·확대 없이 짧은 페이드만.
 */
export const EASE = { arrive: 'cubic-bezier(.16, 1, .3, 1)', move: 'cubic-bezier(.45, 0, .1, 1)', exit: 'cubic-bezier(.4, 0, 1, 1)', pop: 'cubic-bezier(.34, 1.3, .5, 1)' }
export const DUR = { exit: 200, move: 420, arrive: 460, pop: 360 }
const STAGGER = 70, STAGGER_CAP = 420

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
// jsdom 등 animate가 없는 환경에선 아무것도 하지 않는다
const can = (el: Element | null | undefined): el is HTMLElement => !!el && typeof (el as HTMLElement).animate === 'function'
const finished = (a: Animation) => a.finished.then(() => {}, () => {})

export const staggerDelay = (i: number) => Math.min(i * STAGGER, STAGGER_CAP)

export function enter(el: Element | null | undefined, { delay = 0, dy = -12 } = {}): Promise<void> {
  if (!can(el)) return Promise.resolve()
  if (reducedMotion()) return finished(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay, fill: 'backwards' }))
  return finished(el.animate([{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: DUR.arrive, delay, easing: EASE.arrive, fill: 'backwards' }))
}

/** 사라짐 — 끝난 뒤 상태에서 빼면 된다(fill forwards라 그 사이 다시 보이지 않음). */
export function exit(el: Element | null | undefined): Promise<void> {
  if (!can(el)) return Promise.resolve()
  if (reducedMotion()) return finished(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }))
  return finished(el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: DUR.exit, easing: EASE.exit, fill: 'forwards' }))
}

/** 작은 칩만 살짝 튀며 등장(카드·글자는 튀지 않음). */
export function pop(el: Element | null | undefined, { delay = 0 } = {}): Promise<void> {
  if (!can(el)) return Promise.resolve()
  if (reducedMotion()) return finished(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay, fill: 'backwards' }))
  return finished(el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: DUR.pop, delay, easing: EASE.pop, fill: 'backwards' }))
}

// Explicit presentation-only allowlist: never replay toast, deletion, set burst,
// fresh-layout stamp, celebration or live progress as if a new event happened.
// 홈 카드(.hw-card·카운트업)는 넣지 않는다 — WidgetGrid가 처음 보일 때 한 번 등장시킨다. 여기서 또 틀면 등장이 두 번 돌고 깜빡였다.
export const VISIBLE_MOTION = '.hw-draw, .chart-line, .chart-dot, .chart-bar, .chart-label, .sheet, .ss-tabs, .ss-row.arrive, .grit-spin, [data-motion-enter]'
export const MOTION_VISIBLE = 'gritset:motion-visible'
const GLOBAL_OVERLAY_CHANGED = 'gritset:motion-overlay'
let globalOverlay: Element | null = null
/** The single global dialog lives outside the route viewport. */
export function setGlobalMotionOverlay(el: Element | null): void {
  globalOverlay = el
  document.dispatchEvent(new Event(GLOBAL_OVERLAY_CHANGED))
}

/**
 * 화면에 들어온 그림 모션(차트 그리기·시트·탭 줄 등)을 방문마다 처음 보일 때 한 번만 재생한다. 늦게 생긴 요소도 찾아 지켜본다.
 * - 이미 돌고 있거나(화면 안에서 마운트돼 시작됨) 주인이 멈춰 둔(.hw-wait) 모션은 건드리지 않는다 — 처음부터 다시 틀면 두 번 돌고 깜빡였다.
 * - 화면 밖에서 마운트돼 이미 끝난 모션만, 처음 보일 때 처음부터 다시 튼다.
 * - 스크롤로 나갔다 들어오거나 시트·확인창이 닫혀도 다시 틀지 않는다(차트가 지워졌다 다시 그려지는 깜빡임). 앱으로 돌아왔을 때만 보이는 것을 다시 튼다.
 * - quietMs: 그 시간 안에 처음 보인 것은 틀지 않고 본 것으로 친다(뒤로 돌아온 화면은 원래 모습 그대로 — RouteFrame).
 */
export function observeVisibleMotion(root: Element, { quietMs = 0 } = {}): () => void {
  const visible = new Map<Element, boolean>()
  const played = new Set<Element>()
  const quietUntil = quietMs ? Date.now() + quietMs : 0
  let overlay: Element | null = null
  const play = (el: Element) => {
    // 시트·확인창 아래 화면은 틀지 않는다(닫힐 때도 다시 틀지 않음)
    if (overlay && !overlay.contains(el)) return
    if (el.closest('[data-ghost], [aria-hidden="true"]:not(svg), .rc-toast, .grit-celebrate')) return
    el.dispatchEvent(new Event(MOTION_VISIBLE))
    if (el.matches('[data-motion-enter]')) void enter(el, { delay: staggerDelay([...root.querySelectorAll('[data-motion-enter]')].indexOf(el)) })
    if (reducedMotion() || !(el instanceof HTMLElement)) return
    const css = () => (el.getAnimations?.() ?? []).filter((a) => 'animationName' in a)
    if (css().some((a) => a.playState === 'running' || a.playState === 'paused')) return
    // 끝난 CSS 모션을 처음부터(채움 없는 것은 목록에서 빠지므로 스타일로 다시 만든다)
    const name = getComputedStyle(el).animationName
    if (name && name !== 'none') {
      const old = el.style.animation
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = old
    }
    css().forEach((a) => { a.currentTime = 0; a.play() })
  }
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      visible.set(entry.target, entry.isIntersecting)
      if (!entry.isIntersecting || played.has(entry.target)) continue
      played.add(entry.target)
      if (Date.now() >= quietUntil) play(entry.target)
    }
  }) : null
  const scan = () => {
    overlay = globalOverlay ?? [...root.querySelectorAll('.sheet-backdrop')].at(-1) ?? null
    for (const el of visible.keys()) if (!root.contains(el)) { observer?.unobserve(el); visible.delete(el); played.delete(el) }
    root.querySelectorAll(VISIBLE_MOTION).forEach((el) => {
      if (visible.has(el)) return
      visible.set(el, false)
      if (observer) observer.observe(el)
      else { visible.set(el, true); played.add(el); play(el) }
    })
  }
  const mutations = new MutationObserver(scan)
  mutations.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] })
  const resume = () => { if (document.visibilityState === 'visible') visible.forEach((on, el) => { if (on) play(el) }) }
  document.addEventListener('visibilitychange', resume)
  document.addEventListener(GLOBAL_OVERLAY_CHANGED, scan)
  scan()
  return () => { document.removeEventListener(GLOBAL_OVERLAY_CHANGED, scan); observer?.disconnect(); mutations.disconnect(); document.removeEventListener('visibilitychange', resume); visible.clear(); played.clear() }
}

export type Rects = Map<string, DOMRect>
/** root 안의 [data-key] 위치를 root 기준으로 잰다(스크롤이 끼어도 차이가 생기지 않게). */
export function measure(root: Element): Rects {
  const base = root.getBoundingClientRect(), out: Rects = new Map()
  root.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
    const r = el.getBoundingClientRect()
    out.set(el.dataset.key!, new DOMRect(r.left - base.left, r.top - base.top, r.width, r.height))
  })
  return out
}

/**
 * 이전 위치(before)에서 지금 위치로 옮긴다. 이전에 없던 [data-key]는 enterNew면 읽기 순서대로 내려앉는다.
 * data-still이 붙은 요소(고정 카드)는 움직이지 않는다.
 */
export function playFlip(root: Element, before: Rects, { enterNew = true } = {}): void {
  const after = measure(root)
  let n = 0
  root.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
    if (el.dataset.still !== undefined || !can(el)) return
    const a = before.get(el.dataset.key!), b = after.get(el.dataset.key!)!
    if (!a) { if (enterNew) void enter(el, { delay: staggerDelay(n++) }); return }
    const dx = a.left - b.left, dy = a.top - b.top
    if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || reducedMotion()) return
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: DUR.move, easing: EASE.move })
    // 크기가 바뀐 카드는 글자가 늘어나 보이지 않게 위치만 옮기고 내용은 살짝 페이드
    if (Math.abs(a.width - b.width) > 2 || Math.abs(a.height - b.height) > 2) el.animate([{ opacity: .55 }, { opacity: 1 }], { duration: DUR.move })
  })
}
