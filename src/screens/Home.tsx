import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines } from '../repo'
import { hardRefresh } from '../lib/refresh'

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
  const navigate = useNavigate()

  return (
    <div>
      <div className="topbar">
        <h1>FitMate</h1>
        <button className="ghost" aria-label="완전 새로고침" title="최신 버전으로 새로고침" onClick={() => void hardRefresh()}>↻</button>
        <Link to="/history"><button className="ghost">기록</button></Link>
        <Link to="/settings"><button className="ghost">설정</button></Link>
      </div>

      {routines.length === 0 && (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>아직 루틴이 없어요.<br />아래 버튼으로 첫 루틴을 만들어 보세요.</p>
        </div>
      )}

      {routines.map((r) => (
        <div className="card between" key={r.id}>
          <div>
            <div className="title-lg">{r.name}</div>
            <div className="small-muted">{r.exercises.length}개 운동</div>
          </div>
          <div className="row">
            <button className="primary small" onClick={() => navigate(`/session/${r.id}`)}>시작</button>
            <button className="small" onClick={() => navigate(`/routine/${r.id}`)}>편집</button>
          </div>
        </div>
      ))}

      <div className="spacer" />
      <Link to="/routine/new"><button className="primary block">+ 루틴 만들기</button></Link>
    </div>
  )
}
