import { Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom'
import { RouteFrame } from './lib/RouteFrame'
import { MotionVisit } from './lib/motionVisit'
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

function AnimatedRoutes() {
  const location = useLocation()
  const navType = useNavigationType()
  return (
    <MotionVisit.Provider value={location.key}>
    <RouteFrame path={location.pathname} navType={navType} visit={location.key}>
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
    </MotionVisit.Provider>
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
