import { useLayoutEffect, useRef } from 'react'
import { Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom'
import { TabBar } from './components/TabBar'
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

// 하단 탭이 가리키는 최상위 경로(여기로 이동하면 탭 전환=페이드, 그 외=드릴인=슬라이드)
const ROOT_PATHS = new Set(['/', '/routines', '/history', '/settings'])

// 경로 전환에 방향성 애니메이션을 입힌다.
// 탭 이동=페이드+확대, 상세 진입=오른쪽 슬라이드, 뒤로가기(POP)=왼쪽 슬라이드.
// 방향은 react-router의 useNavigationType(PUSH/POP/REPLACE)으로 감지하며 외부 의존성은 없다.
function AnimatedRoutes() {
  const location = useLocation()
  const navType = useNavigationType()
  const frameRef = useRef<HTMLDivElement>(null)
  const prevPath = useRef<string | null>(null)

  // 경로가 실제로 바뀔 때만 방향성 클래스를 입힌다(첫 진입·동일 경로 재렌더는 제외).
  // ref는 렌더가 아니라 레이아웃 이펙트에서만 읽어 안전하고, 페인트 직전에 클래스를 더해
  // 깜빡임이 없으며 StrictMode 이중 호출에도 직전 경로 비교로 첫 진입 애니메이션을 막는다.
  useLayoutEffect(() => {
    const el = frameRef.current
    // 뒤로(POP)는 iOS 가장자리 스와이프 등 네이티브 뒤로가기가 이미 전환을 해주므로
    // 커스텀 애니메이션을 얹지 않는다(얹으면 페이지 로드 뒤 늦게 한 번 더 재생돼 어긋난 느낌).
    // 앞으로 가는 이동만 애니메이션: 탭/홈 복귀=페이드, 드릴인=오른쪽 슬라이드.
    if (el && prevPath.current !== null && prevPath.current !== location.pathname && navType !== 'POP') {
      const cls = ROOT_PATHS.has(location.pathname) ? 'anim-fade' : 'anim-pushR'
      el.classList.add(cls)
    }
    prevPath.current = location.pathname
  }, [location.pathname, navType])

  return (
    <div className="screen-anim" ref={frameRef} key={location.pathname}>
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
    </div>
  )
}

export default function App() {
  return (
    <>
      <div className="app">
        <AnimatedRoutes />
      </div>
      {/* 하단 탭바: 모든 화면에 항상 고정 */}
      <TabBar />
      {/* GritSet 확인창·알림창(시스템 confirm/alert 대체) — 전역 1개 */}
      <AppDialog />
    </>
  )
}
