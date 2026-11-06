import { Component, createRef, type ReactNode } from 'react'
import { ROOT_TABS } from './tabs'
import { observeVisibleMotion } from './motion'
import { MotionReturn } from './motionVisit'
import { consumeBackGesture } from '../hooks/useEdgeSwipeBack'

// 경로 전환 모션(2026-11 리디자인, 캔버스 App.dc.html):
// · 탭 ↔ 탭: 카톡처럼 방향대로 옆으로 넘김 — 새 화면은 그 방향에서 들어오고, 이전 화면은 반대쪽으로 빠진다(0.36초).
// · 탭 → 상세: 새 화면이 오른쪽에서 밀려 들어오고 이전 화면은 살짝 왼쪽으로 물러나 어두워진다.
// · 상세에서 뒤로: 상세가 오른쪽으로 빠지고 아래 화면이 제자리로 돌아온다. 상세 → 탭 첫 화면·상위 경로(/import/guide → /import)는 뒤로 버튼이 push로 가도 늘 '뒤로'.
// 이전 화면은 DOM이 바뀌기 직전(getSnapshotBeforeUpdate)에 복제해 고정 위치로 띄워 두고 끝나면 지운다.
// 복제본은 그림일 뿐이라 누를 수 없고, 새 화면은 들어오는 동안에도 바로 누를 수 있다.
// 한 번의 이동에 모션은 한 번(2026-11 "깜빡이고 두 번 도는 느낌" 수정):
// · 들어오는 화면 안의 나타나기 모션(카드 떠오름·옆에서 들어옴)은 전환과 겹치지 않게 끝난 모습으로 둔다. 뒤로 돌아온 화면은 그림·회전까지 원래 모습 그대로.
// · 전환 동안 두 화면을 뷰포트 크기 고정 상자로 둔다 — transform이 화면 안 position:fixed 바(.rdo-foot 등)를 화면 끝으로 밀어내 사라졌다 튀어나오지 않게.
// · 상세로 들어가면 맨 위에서, 뒤로 돌아오면 떠날 때 스크롤 위치에서 보인다.
type Mode = 'r' | 'l' | 'push' | 'pop'
type Snap = { mode: Mode; clone: HTMLElement; rect: DOMRect; dx: number } | null
type Props = { path: string; navType: string; visit: string; children: ReactNode }
const ROOTS: readonly string[] = ROOT_TABS
/** 상세 → 탭 첫 화면, 또는 하위 경로 → 상위 경로(/import/guide → /import): 뒤로 버튼이 push로 가도 '뒤로' */
const goesUp = (from: string, to: string) => (ROOTS.includes(to) && !ROOTS.includes(from)) || from.startsWith(`${to}/`)
const MS = 400
const ENTRANCE = new Set(['mRise', 'mInR', 'mInL', 'mInUp', 'mFade', 'mPop', 'mLand', 'hwInR', 'hwInL'])
const PIN = ['position', 'top', 'left', 'width', 'height', 'margin', 'box-sizing', 'padding-left', 'padding-right'] as const

/** 뷰포트 너비·남은 높이의 고정 상자로 두고 내용은 패딩으로 원래 자리에(화면 안 고정 바가 뷰포트 기준을 지킨다). x = 가장자리 스와이프로 밀려 있던 거리. */
function pin(node: HTMLElement, top: number, left: number, width: number, x = 0) {
  const vw = document.documentElement.clientWidth || window.innerWidth
  const at = { position: 'fixed', top: `${top}px`, left: `${x}px`, width: `${vw}px`, height: `${Math.max(window.innerHeight - top, 0)}px`, margin: '0', 'box-sizing': 'border-box', 'padding-left': `${left - x}px`, 'padding-right': `${Math.max(vw - (left - x) - width, 0)}px` }
  PIN.forEach((k) => node.style.setProperty(k, at[k]))
}
const unpin = (node: HTMLElement) => PIN.forEach((k) => node.style.removeProperty(k))

/** 화면 안에서 도는 CSS 모션을 끝난 모습으로 — 앞으로 갈 땐 나타나기만, 뒤로 돌아오면 그리기·회전까지. 멈춰 둔(.hw-wait)·끝없는 모션과 전환 자체는 그대로. */
function settle(el: HTMLElement, back: boolean) {
  for (const a of el.getAnimations?.({ subtree: true }) ?? []) {
    const name = (a as CSSAnimation).animationName
    if (!name || a.playState !== 'running' || (a.effect as KeyframeEffect | null)?.target === el) continue
    if ((!back && !ENTRANCE.has(name)) || a.effect?.getComputedTiming().endTime === Infinity) continue
    a.finish()
  }
}

export class RouteFrame extends Component<Props, { path: string; back: boolean }> {
  ref = createRef<HTMLDivElement>()
  state = { path: this.props.path, back: false }
  // 뒤로 돌아온 화면인가(자식이 카운트업 등을 건너뛰게 — MotionReturn). 경로가 바뀔 때만 다시 정한다.
  static getDerivedStateFromProps(p: Props, s: { path: string }) {
    return p.path === s.path ? null : { path: p.path, back: p.navType === 'POP' || goesUp(s.path, p.path) }
  }
  scrolls = new Map<string, number>() // 방문(location.key)별 떠날 때 스크롤 위치
  stops: (() => void)[] = [] // 진행 중인 전환 정리
  end = () => { this.stops.splice(0).forEach((stop) => stop()) }
  // 화면에 들어온 차트·시트 모션을 처음 보일 때 한 번(observeVisibleMotion) — 방문(location.key)마다 새로 붙인다
  stopVisible?: () => void
  watchVisible(quiet = false) { this.stopVisible?.(); this.stopVisible = this.ref.current ? observeVisibleMotion(this.ref.current, { quietMs: quiet ? MS + 50 : 0 }) : undefined }
  componentDidMount() { this.watchVisible() }
  componentWillUnmount() { this.end(); this.stopVisible?.() }
  getSnapshotBeforeUpdate(prev: Props): Snap {
    const el = this.ref.current
    if (!el || prev.path === this.props.path) return null
    this.end() // 앞 전환이 아직이면 끝난 모습에서 이어 간다(복제본이 겹쳐 쌓이지 않게)
    this.scrolls.set(prev.visit, window.scrollY)
    const from = ROOTS.indexOf(prev.path), to = ROOTS.indexOf(this.props.path)
    let mode: Mode
    // 가장자리 스와이프 뒤로(useEdgeSwipeBack)·상세 → 탭 첫 화면은 화면의 뒤로 버튼이 push로 가도 '뒤로' 모션
    if (consumeBackGesture() || this.props.navType === 'POP' || goesUp(prev.path, this.props.path)) { if (from >= 0) return null; mode = 'pop' }
    else if (from >= 0 && to >= 0) mode = to > from ? 'r' : 'l'
    else mode = 'push'
    const clone = el.cloneNode(true) as HTMLElement
    clone.removeAttribute('id')
    return { mode, clone, rect: el.getBoundingClientRect(), dx: parseFloat(el.style.left) || 0 }
  }
  componentDidUpdate(prev: Props, _s: unknown, snap: Snap) {
    const el = this.ref.current
    const moved = prev.path !== this.props.path, back = snap ? snap.mode === 'pop' : this.state.back
    if (prev.visit !== this.props.visit) this.watchVisible(moved && back)
    if (!el || !moved) return
    // 들어오는 화면의 나타나기 모션은 끝난 모습으로 — 데이터가 늦게 와 전환 중에 생긴 요소도
    settle(el, back)
    const calm = new MutationObserver(() => settle(el, back))
    calm.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
    const timer = setTimeout(this.end, MS)
    this.stops.push(() => { clearTimeout(timer); calm.disconnect() })
    if (!snap) return
    const { mode, clone, rect, dx } = snap
    const y = mode === 'pop' ? this.scrolls.get(this.props.visit) ?? 0 : 0
    const r = el.getBoundingClientRect()
    pin(clone, rect.top, rect.left, rect.width, dx)
    pin(el, r.top + window.scrollY - y, r.left, r.width)
    clone.style.pointerEvents = 'none'
    clone.style.zIndex = mode === 'pop' ? '35' : '0'
    clone.setAttribute('aria-hidden', 'true')
    clone.className = `screen-anim rd-ghost ${mode === 'r' ? 'm-out-r' : mode === 'l' ? 'm-out-l' : mode === 'push' ? 'rd-under' : 'm-push-out rd-pop-ghost'}`
    document.body.appendChild(clone)
    const cls = (mode === 'r' ? 'm-in-r' : mode === 'l' ? 'm-in-l' : mode === 'push' ? 'm-push-in rd-pushing' : 'rd-under-back').split(' ')
    cls.forEach((c) => el.classList.add(c))
    this.stops.push(() => { clone.remove(); cls.forEach((c) => el.classList.remove(c)); unpin(el); window.scrollTo(0, y) })
  }
  render() {
    return (
      <MotionReturn.Provider value={this.state.back}>
        <div className="screen-anim" ref={this.ref} key={this.props.path}>{this.props.children}</div>
      </MotionReturn.Provider>
    )
  }
}
