import { Component, createRef, type ReactNode } from 'react'
import { ROOT_TABS } from './tabs'
import { observeVisibleMotion } from './motion'

// 경로 전환 모션(2026-11 리디자인, 캔버스 App.dc.html):
// · 탭 ↔ 탭: 카톡처럼 방향대로 옆으로 넘김 — 새 화면은 그 방향에서 들어오고, 이전 화면은 반대쪽으로 빠진다(0.36초).
// · 탭 → 상세: 새 화면이 오른쪽에서 밀려 들어오고 이전 화면은 살짝 왼쪽으로 물러나 어두워진다.
// · 상세에서 뒤로: 상세가 오른쪽으로 빠지고 아래 화면이 제자리로 돌아온다.
// 이전 화면은 DOM이 바뀌기 직전(getSnapshotBeforeUpdate)에 복제해 고정 위치로 띄워 두고 끝나면 지운다.
// 복제본은 그림일 뿐이라 누를 수 없고, 새 화면은 들어오는 동안에도 바로 누를 수 있다.
type Snap = { mode: 'r' | 'l' | 'push' | 'pop'; clone: HTMLElement; rect: DOMRect } | null
const ROOTS: readonly string[] = ROOT_TABS
export class RouteFrame extends Component<{ path: string; navType: string; visit: string; children: ReactNode }> {
  ref = createRef<HTMLDivElement>()
  // 화면에 들어온 카드·숫자·차트 모션을 다시 재생(observeVisibleMotion) — 방문(location.key)마다 새로 붙인다
  stopVisible?: () => void
  watchVisible() { this.stopVisible?.(); this.stopVisible = this.ref.current ? observeVisibleMotion(this.ref.current) : undefined }
  componentDidMount() { this.watchVisible() }
  componentWillUnmount() { this.stopVisible?.() }
  getSnapshotBeforeUpdate(prev: { path: string }): Snap {
    const el = this.ref.current
    if (!el || prev.path === this.props.path) return null
    const from = ROOTS.indexOf(prev.path), to = ROOTS.indexOf(this.props.path)
    let mode: NonNullable<Snap>['mode']
    if (this.props.navType === 'POP') { if (from >= 0) return null; mode = 'pop' }
    else if (from >= 0 && to >= 0) mode = to > from ? 'r' : 'l'
    else if (to < 0) mode = 'push'
    else return null
    const clone = el.cloneNode(true) as HTMLElement
    clone.removeAttribute('id')
    return { mode, clone, rect: el.getBoundingClientRect() }
  }
  componentDidUpdate(prev: { visit: string }, _s: unknown, snap: Snap) {
    if (prev.visit !== this.props.visit) this.watchVisible()
    const el = this.ref.current
    if (!snap || !el) return
    const { mode, clone, rect } = snap
    if (mode === 'r' || mode === 'l') window.scrollTo(0, 0)
    Object.assign(clone.style, { position: 'fixed', top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, margin: '0', pointerEvents: 'none', zIndex: mode === 'pop' ? '35' : '0' })
    clone.setAttribute('aria-hidden', 'true')
    clone.className = `screen-anim rd-ghost ${mode === 'r' ? 'm-out-r' : mode === 'l' ? 'm-out-l' : mode === 'push' ? 'rd-under' : 'm-push-out rd-pop-ghost'}`
    document.body.appendChild(clone)
    const cls = mode === 'r' ? 'm-in-r' : mode === 'l' ? 'm-in-l' : mode === 'push' ? 'm-push-in rd-pushing' : 'rd-under-back'
    cls.split(' ').forEach((c) => el.classList.add(c))
    const done = () => { clone.remove(); cls.split(' ').forEach((c) => el.classList.remove(c)) }
    setTimeout(done, 400)
  }
  render() {
    return <div className="screen-anim" ref={this.ref} key={this.props.path}>{this.props.children}</div>
  }
}
