/**
 * AI 개인화 모션(목업 docs/design/ai/08-motion.html · assets/motion.js 포팅). Web Animations API, 의존성 없음.
 * - 상태 변화가 있을 때만 움직인다. 평소 화면을 열 때는 움직이지 않는다.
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
