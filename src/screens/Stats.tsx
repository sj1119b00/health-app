import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions, listExercises } from '../repo'
import { getDemoRoutineId } from '../lib/demo'
import { computeProgressStats, formatVolume, type StatsPeriod } from '../logic/stats'
import { FlameIcon } from '../components/icons'
import { SegTabs } from '../components/rd/ui'
import { DetailHeader } from '../components/RecordsUI'
import { delay } from '../components/recordsFmt'
import { t, tn } from '../i18n'
import { kgToDisplay, unitLabel } from '../lib/weight'
import { muscleLabel } from '../i18n/labels'

// 진행 통계: 기간(이번 주/이번 달) 요약 + 주간 볼륨 추이 + 부위별 비중 + 연속 운동일.
// 2026-11: 기록 탭 상세 화면 언어(캔버스 det2) — 흰 카드·세그먼트 기간·막대 자람.
const PERIODS: StatsPeriod[] = ['week', 'month']

export default function Stats() {
  const sessions = useLiveQuery(listAllSessions, [], [])
  const exercises = useLiveQuery(listExercises, [], [])
  const [period, setPeriod] = useState<StatsPeriod>('week')
  const [fromIdx, setFromIdx] = useState(0)

  const demoId = getDemoRoutineId()
  const real = sessions.filter((s) => s.routineId !== demoId)
  const stats = computeProgressStats(real, exercises, new Date(), period)
  const maxWeek = Math.max(1, ...stats.weeklyVolumes.map((w) => w.volume))
  const maxMuscle = Math.max(1, ...stats.muscleShare.map((m) => m.volume))
  const lastWeek = stats.weeklyVolumes.length - 1
  const pIdx = PERIODS.indexOf(period)
  const slide = pIdx >= fromIdx ? 'm-sl-r' : 'm-sl-l'

  return (
    <div className="rdr rdr-detail">
      <DetailHeader title={t('stats.title')} fallback="/" />

      <div className="m-rise" style={delay(40)}>
        <SegTabs label={t('history.period.sectionTitle')} height={38} value={pIdx}
          onChange={(i) => { setFromIdx(pIdx); setPeriod(PERIODS[i]) }}
          items={[t('stats.period.week'), t('stats.period.month')]} />
      </div>

      {real.length === 0 ? (
        <div className="rdr-card rdr-empty m-rise" style={delay(80)}><p>{t('stats.empty')}</p></div>
      ) : (
        <>
          {/* 요약 타일 — 기간을 바꾸면 그 방향에서 다시 들어온다 */}
          <div key={`tiles-${period}`} className="rdr-tiles">
            <div className={`rdr-tile ${slide}`} style={delay(80)}><span className="ell">{t('stats.daysWorked')}</span><span className="num nw">{stats.daysWorked}</span></div>
            <div className={`rdr-tile ${slide}`} style={delay(130)}><span className="ell">{t('stats.completedSets')}</span><span className="num nw">{stats.completedSets}</span></div>
            <div className={`rdr-tile ${slide}`} style={delay(180)}><span className="ell">{t('finish.volumeLabel', { unit: unitLabel() })}</span><span className="num nw accent">{formatVolume(kgToDisplay(stats.totalVolume))}</span></div>
          </div>

          {/* 주간 볼륨 추이(최근 6주, 이번 주 강조) */}
          <div className="rdr-card m-rise" style={delay(160)}>
            <span className="rdr-card-title nw">{t('stats.weeklyVolumeTrend')}</span>
            <div className="rdr-vbars" style={{ height: 150 }}>
              {stats.weeklyVolumes.map((w, i) => (
                <div key={i} className="rdr-vbar">
                  <span className={`num nw rdr-vbar-v${i === lastWeek ? ' on' : ''}`}>{formatVolume(kgToDisplay(w.volume))}</span>
                  <i className={`m-growy${i === lastWeek ? ' on' : ''}`} style={{ ...delay(220 + i * 60), height: `${Math.max(3, (w.volume / maxWeek) * 82)}%` }} />
                </div>
              ))}
            </div>
            <div className="rdr-vlabels">{stats.weeklyVolumes.map((w, i) => <span key={i} className="nw">{w.label}</span>)}</div>
          </div>

          {/* 부위별 비중 */}
          {stats.muscleShare.length > 0 && (
            <div key={`muscle-${period}`} className="rdr-card m-rise" style={delay(220)}>
              <span className="rdr-card-title nw">{t('stats.muscleShare')}</span>
              <div className="rdr-hbars">
                {stats.muscleShare.map((m, i) => [
                  <span key={`${m.muscle}l`} className="nw" style={{ fontWeight: 700 }}>{muscleLabel(m.muscle)}</span>,
                  <span key={`${m.muscle}b`} className="rdr-bar"><span className="m-grow" style={{ ...delay(300 + i * 70), width: `${(m.volume / maxMuscle) * 100}%` }} /></span>,
                  <span key={`${m.muscle}n`} className="nw rdr-muted" style={{ fontSize: 12, fontWeight: 600 }}>{tn('stats.exerciseCountN', m.exercises)}</span>,
                ])}
              </div>
            </div>
          )}

          {/* 연속 운동일 */}
          <div className="rdr-card rdr-streak m-rise" style={delay(280)}>
            <span className="nw" style={{ fontSize: 15, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--amber)', display: 'inline-flex' }}><FlameIcon size={16} /></span>{t('stats.streak')}
            </span>
            <span className="num nw" style={{ fontWeight: 900, fontSize: 24, color: 'var(--accent)' }}>{tn('stats.streakDaysN', stats.streak)}</span>
          </div>
        </>
      )}
    </div>
  )
}
