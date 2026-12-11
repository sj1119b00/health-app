import { Routes, Route, useLocation, useNavigate, useNavigationType, Navigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { RouteFrame } from './lib/RouteFrame'
import { MotionVisit } from './lib/motionVisit'
import { useEdgeSwipeBack } from './hooks/useEdgeSwipeBack'
import { useAndroidBack } from './hooks/useAndroidBack'
import { TabBar } from './components/TabBar'
import AppDialog from './components/AppDialog'
import Home from './screens/Home'
import RoutineEdit from './screens/RoutineEdit'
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
import AIChat from './chat/AIChat'
import { ChatBubble } from './chat/ChatBubble'
import { MemoryPage, PastChatsPage } from './chat/Panels'
import TrackerScreen from './tracker/TrackerScreen'
import MealScreen from './meal/MealScreen'
import { ToastHost } from './components/rd/Toast'
import { ErrorBoundary } from './components/ErrorBoundary'

function AnimatedRoutes() {
  const location = useLocation()
  const navType = useNavigationType()
  // 아이폰: 왼쪽 가장자리에서 오른쪽으로 밀면 뒤로(안드로이드는 시스템 뒤로가 있고, 웹 브라우저는 자체 제스처가 있다)
  useEdgeSwipeBack(Capacitor.getPlatform() === 'ios', location.pathname)
  // 안드로이드: 하드웨어·제스처 뒤로를 앱 안에서 처리(없으면 앱이 닫힌다)
  const navigate = useNavigate()
  useAndroidBack(location.pathname, () => navigate('/'))
  return (
    <MotionVisit.Provider value={location.key}>
    <RouteFrame path={location.pathname} navType={navType} visit={location.key}>
      {/* 화면 하나가 오류를 내도 앱 전체가 흰 화면이 되지 않게 — 다른 화면으로 가면 풀린다 */}
      <ErrorBoundary resetKey={location.key}>
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        <Route path="/home/card/:key" element={<CardDetail />} />
        <Route path="/routines" element={<Routines />} />
        <Route path="/ai-coach" element={<AICoach />} />
        <Route path="/ai-routines" element={<RoutineChange />} />
        <Route path="/ai-chat" element={<AIChat />} />
        <Route path="/ai-chat/past" element={<PastChatsPage />} />
        <Route path="/ai-chat/memory" element={<MemoryPage />} />
        <Route path="/tracker/:uid" element={<TrackerScreen />} />
        <Route path="/meals" element={<MealScreen />} />
        <Route path="/routines/from-history" element={<FromHistory />} />
        <Route path="/routine/new" element={<RoutineEdit />} />
        <Route path="/routine/:id" element={<RoutineEdit />} />
        <Route path="/recommended" element={<Recommended />} />
        <Route path="/workout" element={<Workout />} />
        <Route path="/session/:routineId" element={<Navigate to="/workout?trial=1" replace />} />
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
      </ErrorBoundary>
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
      {/* 상단 흐림 띠(상태바·다이나믹 아일랜드 아래로 살짝) — 장식, 터치 통과 */}
      <div className="top-veil" aria-hidden="true" />
      {/* 하단 탭바(홈·식단·채팅·나): 탭 첫 화면에서만 보인다 */}
      <TabBar />
      {/* 떠 있는 채팅 버튼: AI를 쓸 수 있으면 모든 화면 위 — 누르면 하던 대화를 이어 간다 */}
      <ChatBubble />
      {/* GritSet 확인창·알림창(시스템 confirm/alert 대체) — 전역 1개 */}
      <AppDialog />
      {/* 화면이 바뀌어도 보이는 짧은 토스트(예: 상담 → 운동 시작) */}
      <ToastHost />
    </>
  )
}
