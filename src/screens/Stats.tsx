import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions, listExercises } from '../repo'
import { getDemoRoutineId } from '../lib/demo'
import { computeProgressStats, formatVolume, type StatsPeriod } from '../logic/stats'
import { ChartBarsIcon, FlameIcon } from '../components/icons'

// 진행 통계: 기간(이번 주/이번 달) 요약 + 주간 볼륨 추이 + 부위별 비중 + 연속 운동일.
export default function Stats() {
  const sessions = useLiveQuery(listAllSessions, [], [])
  const exercises = useLiveQuery(listExercises, [], [])
  const [period, setPeriod] = useState<StatsPeriod>('week')

  const demoId = getDemoRoutineId()
  const real = sessions.filter((s) => s.routineId !== demoId)
  const stats = computeProgressStats(real, exercises, new Date(), period)
  const maxWeek = Math.max(1, ...stats.weeklyVolumes.map((w) => w.volume))
  const maxMuscle = Math.max(1, ...stats.muscleShare.map((m) => m.volume))
  const lastWeek = stats.weeklyVolumes.length - 1

  return (
    <div>
      <div className="topbar">
        <Link to="/" className="backbtn" aria-label="홈">‹</Link>
        <h1 style={{ margin: 0 }}>진행 통계</h1>
      </div>

      {/* 기간 토글 */}
      <div className="seg" style={{ marginBottom: 16 }}>
        {(['week', 'month'] as StatsPeriod[]).map((p) => (
          <button key={p} type="button" className={`seg-item${period === p ? ' on' : ''}`} aria-pressed={period === p}
            onClick={() => setPeriod(p)} style={{ boxShadow: 'none' }}>
            <span className="t">{p === 'week' ? '이번 주' : '이번 달'}</span>
          </button>
        ))}
      </div>

      {real.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ color: 'var(--slate-400)', marginBottom: 8, display: 'flex', justifyContent: 'center' }}><ChartBarsIcon size={28} /></div>
          <p className="small-muted" style={{ margin: 0, lineHeight: 1.6 }}>아직 통계를 보여줄 기록이 없어요. 운동을 마치면 여기에 쌓여요.</p>
        </div>
      ) : (
        <>
          {/* 요약 타일 */}
          <div className="stat-grid" style={{ marginBottom: 14 }}>
            <div className="stat"><div className="v">{stats.daysWorked}</div><div className="l">운동한 날</div></div>
            <div className="stat"><div className="v">{stats.completedSets}</div><div className="l">완료 세트</div></div>
            <div className="stat"><div className="v accent">{formatVolume(stats.totalVolume)}</div><div className="l">볼륨(kg)</div></div>
          </div>

          {/* 주간 볼륨 추이 */}
          <div className="card">
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>주간 볼륨 추이</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, height: 132, marginTop: 16 }}>
              {stats.weeklyVolumes.map((w, i) => (
                <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                  <span className="num-font" style={{ fontSize: 10, fontWeight: 700, color: i === lastWeek ? 'var(--accent)' : 'var(--slate-400)' }}>{formatVolume(w.volume)}</span>
                  <div style={{ width: '70%', borderRadius: '6px 6px 0 0', background: i === lastWeek ? 'var(--accent)' : 'var(--accent-soft)', height: `${Math.max(4, (w.volume / maxWeek) * 92)}px` }} />
                  <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--slate-400)' }}>{w.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 부위별 비중 */}
          {stats.muscleShare.length > 0 && (
            <div className="card">
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', marginBottom: 12 }}>부위별 비중</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {stats.muscleShare.map((m) => (
                  <div key={m.muscle} className="row" style={{ gap: 10 }}>
                    <span style={{ width: 30, fontSize: 13, fontWeight: 700, color: 'var(--ink)', flex: '0 0 auto' }}>{m.muscle}</span>
                    <div style={{ flex: 1, height: 10, borderRadius: 99, background: 'var(--surface-50)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 99, background: 'var(--accent)', width: `${(m.volume / maxMuscle) * 100}%` }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', whiteSpace: 'nowrap', flex: '0 0 auto' }}>{m.exercises}개 운동</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 연속 운동일 */}
          <div className="card between" style={{ alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ color: 'var(--amber)', display: 'inline-flex' }}><FlameIcon size={16} /></span>연속 운동일</span>
            <span className="num-font" style={{ fontWeight: 900, fontSize: 22, color: 'var(--accent)' }}>{stats.streak}일</span>
          </div>
        </>
      )}
    </div>
  )
}
