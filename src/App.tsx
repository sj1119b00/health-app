import { Routes, Route } from 'react-router-dom'
import { TabBar } from './components/TabBar'
import Home from './screens/Home'
import RoutineEdit from './screens/RoutineEdit'
import Session from './screens/Session'
import Workout from './screens/Workout'
import History from './screens/History'
import Settings from './screens/Settings'
import Recommended from './screens/Recommended'
import Routines from './screens/Routines'
import OneRmManage from './screens/OneRmManage'
import BodyInfo from './screens/BodyInfo'
import BodyLog from './screens/BodyLog'
import ImportRoutine from './screens/ImportRoutine'
import Guide from './screens/Guide'
import Stats from './screens/Stats'
import Trend from './screens/Trend'
export default function App() {
  return (
    <>
      <div className="app">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/routines" element={<Routines />} />
          <Route path="/routine/new" element={<RoutineEdit />} />
          <Route path="/routine/:id" element={<RoutineEdit />} />
          <Route path="/recommended" element={<Recommended />} />
          <Route path="/workout" element={<Workout />} />
          <Route path="/session/:routineId" element={<Session />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/:section" element={<Settings />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/trend/:exerciseId" element={<Trend />} />
          <Route path="/one-rm" element={<OneRmManage />} />
          <Route path="/body" element={<BodyInfo />} />
          <Route path="/body-log" element={<BodyLog />} />
          <Route path="/import" element={<ImportRoutine />} />
          <Route path="/guide" element={<Guide />} />
        </Routes>
      </div>
      {/* 하단 탭바: 모든 화면에 항상 고정 */}
      <TabBar />
    </>
  )
}
