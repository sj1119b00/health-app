import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions, listExercises, getSettings } from '../repo'
import { DEFAULT_SETTINGS } from '../types'
import { computeExerciseTrend } from '../logic/stats'
import { resolveOneRm } from '../logic/oneRepMax'
import { TrendUpIcon } from '../components/icons'

// 운동별 추이: 한 운동의 최근 세션별 탑세트 무게 추이 + 추정 1RM.
export default function Trend() {
  const { exerciseId } = useParams()
  const eid = Number(exerciseId)
  const sessions = useLiveQuery(listAllSessions, [], [])
  const exercises = useLiveQuery(listExercises, [], [])
  const settings = useLiveQuery(getSettings, [], DEFAULT_SETTINGS)

  const exercise = exercises.find((e) => e.id === eid)
  const points = computeExerciseTrend(eid, sessions)
  const oneRm = exercise ? resolveOneRm(exercise, sessions, settings) : null

  const weights = points.map((p) => p.topWeight)
  const maxW = Math.max(1, ...weights)
  const minW = Math.min(...weights)
  const range = maxW - minW
  const delta = points.length >= 2 ? points[points.length - 1].topWeight - points[0].topWeight : 0

  return (
    <div>
      <div className="topbar">
        <Link to="/history" className="backbtn" aria-label="뒤로">‹</Link>
        <h1 style={{ margin: 0 }}>운동별 추이</h1>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="between" style={{ alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <div className="title-lg">{exercise?.name ?? '(운동)'}</div>
            {exercise && <div className="small-muted">{exercise.muscle}</div>}
          </div>
          {oneRm && (
            <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
              <div className="num-font" style={{ fontSize: 22, fontWeight: 900, color: 'var(--accent)', lineHeight: 1 }}>{Math.round(oneRm.value)}<span style={{ fontSize: 13 }}>kg</span></div>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--slate-400)' }}>추정 1RM{oneRm.lowConfidence ? ' · 참고' : ''}</div>
            </div>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ color: 'var(--slate-400)', marginBottom: 8, display: 'flex', justifyContent: 'center' }}><TrendUpIcon size={28} /></div>
          <p className="small-muted" style={{ margin: 0, lineHeight: 1.6 }}>아직 이 운동의 기록이 없어요. 무게를 기록하면 추이가 보여요.</p>
        </div>
      ) : (
        <div className="card">
          <div className="between" style={{ marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>무게 추이 <span className="faint">(최근 {points.length}회)</span></span>
            {points.length >= 2 && (
              <span style={{ fontSize: 12, fontWeight: 700, color: delta >= 0 ? 'var(--green-600)' : 'var(--amber)', background: delta >= 0 ? 'var(--green-bg)' : 'var(--warn-bg)', borderRadius: 7, padding: '3px 8px' }}>
                {delta >= 0 ? '+' : ''}{delta}kg
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, height: 134, marginTop: 12 }}>
            {points.map((p, i) => {
              const frac = range > 0 ? (p.topWeight - minW) / range : 1
              const last = i === points.length - 1
              return (
                <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                  <span className="num-font" style={{ fontSize: 10, fontWeight: 700, color: last ? 'var(--accent)' : 'var(--slate-400)' }}>{p.topWeight}</span>
                  <div style={{ width: '64%', borderRadius: '6px 6px 0 0', background: last ? 'var(--accent)' : 'var(--accent-soft)', height: `${20 + frac * 74}px` }} />
                  <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--slate-400)' }}>{p.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
