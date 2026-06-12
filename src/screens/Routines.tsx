import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines } from '../repo'
import { getDemoRoutineId } from '../lib/demo'

// 루틴 관리: 루틴 목록을 보고 골라서 편집(이름 변경·운동 수정·삭제)한다.
export default function Routines() {
  const navigate = useNavigate()
  const routines = useLiveQuery(listRoutines, [], [])
  const demoId = getDemoRoutineId()
  const myRoutines = routines.filter((r) => r.id !== demoId)

  return (
    <div>
      <div className="topbar">
        <h1>루틴 관리</h1>
        <Link to="/settings"><button className="ghost">닫기</button></Link>
      </div>

      <p className="muted" style={{ marginTop: 0 }}>
        {myRoutines.length === 0
          ? '아직 루틴이 없어요. 루틴을 만들거나, 루틴 없이 운동을 끝내면 그 날짜의 루틴이 자동으로 만들어져요.'
          : '루틴을 누르면 이름·운동·무게를 바꾸거나 삭제할 수 있어요.'}
      </p>

      {myRoutines.map((r) => (
        <button className="card between block" key={r.id} style={{ textAlign: 'left' }}
          onClick={() => navigate(`/routine/${r.id}`)}>
          <div>
            <div className="title-lg">{r.name}</div>
            <div className="small-muted">{r.exercises.length}개 운동</div>
          </div>
          <span className="badge">편집</span>
        </button>
      ))}

      <div className="spacer" />
      <Link to="/routine/new"><button className="block">+ 루틴 만들기</button></Link>
    </div>
  )
}
