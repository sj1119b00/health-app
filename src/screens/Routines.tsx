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
      <div className="between" style={{ marginBottom: 8 }}>
        <h1 className="title-lg" style={{ fontSize: 22 }}>루틴 관리</h1>
        <Link to="/settings"><button className="hchip muted-chip">닫기</button></Link>
      </div>

      <p className="muted" style={{ fontSize: 13, lineHeight: 1.6, margin: '0 0 18px' }}>
        {myRoutines.length === 0
          ? '아직 루틴이 없어요. 루틴을 만들거나, 루틴 없이 운동을 끝내면 그 날짜의 루틴이 자동으로 만들어져요.'
          : '루틴을 누르면 이름·운동·무게를 바꾸거나 삭제할 수 있어요.'}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
        {myRoutines.map((r) => (
          <button className="card between block" key={r.id}
            style={{ textAlign: 'left', marginBottom: 0, padding: '16px 18px' }}
            onClick={() => navigate(`/routine/${r.id}`)}>
            <div className="row" style={{ gap: 13 }}>
              <div style={{ width: 8, height: 42, borderRadius: 99, background: 'var(--accent)', flexShrink: 0 }} />
              <div>
                <div className="title-lg">{r.name}</div>
                <div className="small-muted">{r.exercises.length}개 운동</div>
              </div>
            </div>
            <span style={{
              fontSize: 12, fontWeight: 600, color: 'var(--accent)',
              background: 'var(--accent-tint)', borderRadius: 8, padding: '6px 11px',
              whiteSpace: 'nowrap', flexShrink: 0,
            }}>편집 ›</span>
          </button>
        ))}
      </div>

      <Link to="/routine/new"><button className="dark block" style={{ fontSize: 16, fontWeight: 800 }}>＋ 루틴 만들기</button></Link>
    </div>
  )
}
