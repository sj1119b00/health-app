import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines } from '../repo'
import { getDemoRoutineId } from '../lib/demo'
import { StarIcon, CameraIcon, ClipboardIcon } from '../components/icons'
import { t, tn } from '../i18n'
import { coachTitle } from '../ai/copy'

// 루틴 탭: 루틴 목록을 보고 만들거나 추천을 가져오고, 골라서 편집(이름·운동·무게 변경·삭제)한다.
export default function Routines() {
  const navigate = useNavigate()
  const routines = useLiveQuery(listRoutines, [], [])
  const demoId = getDemoRoutineId()
  const myRoutines = routines.filter((r) => r.id !== demoId)

  return (
    <div>
      <h1 style={{ marginBottom: 6 }}>{t('routine.pageTitle')}</h1>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.6, margin: '0 0 16px' }}>
        {myRoutines.length > 0
          ? t('routine.desc.hasRoutines')
          : t('routine.desc.empty')}
      </p>

      <button className="block tint" style={{ marginBottom: 16 }} onClick={() => navigate('/ai-coach')}>{coachTitle()}</button>
      <button className="block" style={{ marginBottom: 16 }} onClick={() => navigate('/ai-routines')}>{t('rc.title')}</button>

      {/* 만들기 · 추천 가져오기 */}
      <div className="row" style={{ gap: 11, marginBottom: 22 }}>
        <button className="primary" onClick={() => navigate('/routine/new')}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 86, fontSize: 15, fontWeight: 800 }}>
          <span style={{ fontSize: 22, lineHeight: 1 }}>＋</span>
          {t('routine.create')}
        </button>
        <button className="tint" onClick={() => navigate('/recommended')}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 86, fontSize: 15, fontWeight: 800 }}>
          <StarIcon size={20} />
          {t('routine.importRecommended')}
        </button>
      </div>

      {/* 다른 앱 루틴을 사진으로 가져오기 */}
      <button className="block" style={{ marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: '#fff', border: '1px solid var(--border)', color: 'var(--slate-600)', fontWeight: 700 }}
        onClick={() => navigate('/import')}>
        <CameraIcon size={17} /> {t('routine.importPhotoCta')}
      </button>

      {myRoutines.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ color: 'var(--slate-400)', marginBottom: 8, display: 'flex', justifyContent: 'center' }}><ClipboardIcon size={28} /></div>
          <p className="small-muted" style={{ margin: 0, lineHeight: 1.6 }}>
            {t('routine.empty')}
          </p>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', margin: '0 2px 10px' }}>{t('routine.myRoutines')}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {myRoutines.map((r) => (
              <button className="card between block" key={r.id}
                style={{ textAlign: 'left', marginBottom: 0, padding: '15px 16px' }}
                onClick={() => navigate(`/routine/${r.id}`)}>
                <div className="row" style={{ gap: 13, minWidth: 0 }}>
                  <div style={{ width: 6, height: 40, borderRadius: 99, background: 'var(--accent)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">{r.name}</div>
                    <div className="small-muted">{tn('workout.start.exerciseCount', r.exercises.length)}</div>
                  </div>
                </div>
                <span className="rr-go" style={{ flexShrink: 0 }}>{t('routine.editArrow')}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {/* 이전 기록에서 루틴 다시 만들기(되돌리기 겸용, AI 불필요) */}
      <button className="ghost block" style={{ marginTop: 10, color: 'var(--slate-600)', fontSize: 13 }} onClick={() => navigate('/routines/from-history')}>{t('fh.entry')}</button>
    </div>
  )
}
