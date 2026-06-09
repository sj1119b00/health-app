import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, deleteRoutine } from '../repo'

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
  const navigate = useNavigate()

  return (
    <div>
      <h1>헬스 루틴</h1>
      <div className="row">
        <Link to="/routine/new"><button className="primary">+ 루틴 만들기</button></Link>
        <Link to="/history"><button>기록</button></Link>
        <Link to="/settings"><button>설정</button></Link>
      </div>
      <div className="spacer" />
      {routines.length === 0 && <p className="muted">아직 루틴이 없어요. 루틴을 만들어 보세요.</p>}
      {routines.map((r) => (
        <div className="card" key={r.id}>
          <div className="row">
            <strong>{r.name}</strong>
            <span className="muted">{r.exercises.length}개 운동</span>
          </div>
          <div className="spacer" />
          <div className="row">
            <button className="primary" onClick={() => navigate(`/session/${r.id}`)}>시작</button>
            <button onClick={() => navigate(`/routine/${r.id}`)}>편집</button>
            <button onClick={() => { if (confirm('이 루틴을 삭제할까요?')) void deleteRoutine(r.id!) }}>삭제</button>
          </div>
        </div>
      ))}
    </div>
  )
}
