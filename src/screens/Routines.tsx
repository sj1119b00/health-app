import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines } from '../repo'
import { getDemoRoutineId } from '../lib/demo'
import { StarIcon, CameraIcon, ClipboardIcon } from '../components/icons'

// 루틴 탭: 루틴 목록을 보고 만들거나 추천을 가져오고, 골라서 편집(이름·운동·무게 변경·삭제)한다.
export default function Routines() {
  const navigate = useNavigate()
  const routines = useLiveQuery(listRoutines, [], [])
  const demoId = getDemoRoutineId()
  const myRoutines = routines.filter((r) => r.id !== demoId)

  return (
    <div>
      <h1 style={{ marginBottom: 6 }}>루틴</h1>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.6, margin: '0 0 16px' }}>
        {myRoutines.length > 0
          ? '루틴을 누르면 이름·운동·무게를 바꾸거나 삭제할 수 있어요.'
          : '자주 하는 운동 묶음을 루틴으로 만들어두면 바로 시작할 수 있어요.'}
      </p>

      {/* 만들기 · 추천 가져오기 */}
      <div className="row" style={{ gap: 11, marginBottom: 22 }}>
        <Link to="/routine/new" style={{ flex: 1, display: 'flex' }}>
          <button className="dark block" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 86, fontSize: 15, fontWeight: 800 }}>
            <span style={{ fontSize: 22, lineHeight: 1 }}>＋</span>
            루틴 만들기
          </button>
        </Link>
        <Link to="/recommended" style={{ flex: 1, display: 'flex' }}>
          <button className="tint block" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 86, fontSize: 15, fontWeight: 800 }}>
            <StarIcon size={20} />
            추천 가져오기
          </button>
        </Link>
      </div>

      {/* 다른 앱 루틴을 사진으로 가져오기 */}
      <button className="block" style={{ marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: '#fff', border: '1px solid var(--border)', color: 'var(--slate-600)', fontWeight: 700 }}
        onClick={() => navigate('/import')}>
        <CameraIcon size={17} /> 다른 앱 루틴 사진으로 가져오기
      </button>

      {myRoutines.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ color: 'var(--slate-400)', marginBottom: 8, display: 'flex', justifyContent: 'center' }}><ClipboardIcon size={28} /></div>
          <p className="small-muted" style={{ margin: 0, lineHeight: 1.6 }}>
            아직 루틴이 없어요. 위에서 루틴을 만들거나, 루틴 없이 운동을 끝내면 그 날짜의 루틴이 자동으로 만들어져요.
          </p>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', margin: '0 2px 10px' }}>내 루틴</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {myRoutines.map((r) => (
              <button className="card between block" key={r.id}
                style={{ textAlign: 'left', marginBottom: 0, padding: '15px 16px' }}
                onClick={() => navigate(`/routine/${r.id}`)}>
                <div className="row" style={{ gap: 13, minWidth: 0 }}>
                  <div style={{ width: 6, height: 40, borderRadius: 99, background: 'var(--accent)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">{r.name}</div>
                    <div className="small-muted">{r.exercises.length}개 운동</div>
                  </div>
                </div>
                <span className="rr-go" style={{ flexShrink: 0 }}>편집 ›</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
