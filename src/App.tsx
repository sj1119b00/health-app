import { Component, createRef, type ReactNode } from 'react'
import { Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom'
import { TabBar } from './components/TabBar'
import { ROOT_TABS } from './lib/tabs'
import AppDialog from './components/AppDialog'
import Home from './screens/Home'
import RoutineEdit from './screens/RoutineEdit'
import Session from './screens/Session'
import Workout from './screens/Workout'
import History from './screens/History'
import Settings from './screens/Settings'
import Recommended from './screens/Recommended'
import Routines from './screens/Routines'
import BodyInfo from './screens/BodyInfo'
import ImportRoutine from './screens/ImportRoutine'
import ImportRoutineGuide from './screens/ImportRoutineGuide'
import Guide from './screens/Guide'
import LanguageSelect from './screens/LanguageSelect'
import Stats from './screens/Stats'
import Trend from './screens/Trend'
import Grit from './screens/Grit'
import AICoach from './screens/AICoach'
import RoutineChange from './routineChange/RoutineChange'
import FromHistory from './routineChange/FromHistory'
import CardDetail from './home/CardDetail'

// 경로 전환 모션(2026-11 리디자인, 캔버스 App.dc.html):
// · 탭 ↔ 탭: 카톡처럼 방향대로 옆으로 넘김 — 새 화면은 그 방향에서 들어오고, 이전 화면은 반대쪽으로 빠진다(0.36초).
// · 탭 → 상세: 새 화면이 오른쪽에서 밀려 들어오고 이전 화면은 살짝 왼쪽으로 물러나 어두워진다.
// · 상세에서 뒤로: 상세가 오른쪽으로 빠지고 아래 화면이 제자리로 돌아온다.
// 이전 화면은 DOM이 바뀌기 직전(getSnapshotBeforeUpdate)에 복제해 고정 위치로 띄워 두고 끝나면 지운다.
// 복제본은 그림일 뿐이라 누를 수 없고, 새 화면은 들어오는 동안에도 바로 누를 수 있다.
type Snap = { mode: 'r' | 'l' | 'push' | 'pop'; clone: HTMLElement; rect: DOMRect } | null
const ROOTS: readonly string[] = ROOT_TABS
class RouteFrame extends Component<{ path: string; navType: string; children: ReactNode }> {
  ref = createRef<HTMLDivElement>()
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
  componentDidUpdate(_p: unknown, _s: unknown, snap: Snap) {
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

function AnimatedRoutes() {
  const location = useLocation()
  const navType = useNavigationType()
  return (
    <RouteFrame path={location.pathname} navType={navType}>
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/home/card/:key" element={<CardDetail />} />
        <Route path="/routines" element={<Routines />} />
        <Route path="/ai-coach" element={<AICoach />} />
        <Route path="/ai-routines" element={<RoutineChange />} />
        <Route path="/routines/from-history" element={<FromHistory />} />
        <Route path="/routine/new" element={<RoutineEdit />} />
        <Route path="/routine/:id" element={<RoutineEdit />} />
        <Route path="/recommended" element={<Recommended />} />
        <Route path="/workout" element={<Workout />} />
        <Route path="/session/:routineId" element={<Session />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
        {/* 설정은 단일 페이지가 됐다 — 복원된 옛 URL(/settings/personal 등)은 설정으로 */}
        <Route path="/settings/:section" element={<Navigate to="/settings" replace />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/grit" element={<Grit />} />
        <Route path="/trend/:exerciseId" element={<Trend />} />
        <Route path="/body" element={<BodyInfo />} />
        <Route path="/import" element={<ImportRoutine />} />
        <Route path="/import/guide" element={<ImportRoutineGuide />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/language" element={<LanguageSelect />} />
        {/* 삭제된 옛 라우트(/one-rm·/body-log)나 깨진 URL로 복원돼도 빈 화면 대신 홈으로 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </RouteFrame>
  )
}

export default function App() {
  return (
    <>
      <div className="app">
        <AnimatedRoutes />
      </div>
      {/* 하단 탭바: 탭 네 개의 첫 화면에서만 보인다 */}
      <TabBar />
      {/* GritSet 확인창·알림창(시스템 confirm/alert 대체) — 전역 1개 */}
      <AppDialog />
    </>
  )
}
