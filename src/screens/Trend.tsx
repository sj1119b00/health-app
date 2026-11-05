import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions, listExercises, getSettings } from '../repo'
import { DEFAULT_SETTINGS } from '../types'
import { resolveOneRm } from '../logic/oneRepMax'
import { PERIODS, type Period, periodLabel, filterByPeriod, buildExerciseGroups } from '../logic/historyView'
import { getDemoRoutineId } from '../lib/demo'
import { SegTabs } from '../components/rd/ui'
import { useCountUp } from '../components/rd/hooks'
import { DetailHeader, DrawLine } from '../components/RecordsUI'
import { delay, fmtLike } from '../components/recordsFmt'
import { t, tn } from '../i18n'
import { kgToDisplay, unitLabel } from '../lib/weight'
import { exName } from '../data/exerciseNamesEn'
import { muscleLabel } from '../i18n/labels'

// 운동별 추이(기록 › 운동별에서 카드를 누르면 밀려 들어오는 상세): 기간별 탑세트 선그래프 + 추정 1RM·최고·기록 수 + 날짜별 세트.
// 2026-11: 캔버스 상세 화면(det2) — 큰 숫자·그려지는 선·요약 타일·행 목록.
export default function Trend() {
  const { exerciseId } = useParams()
  const eid = Number(exerciseId)
  const [params] = useSearchParams()
  const sessions = useLiveQuery(listAllSessions, [], [])
  const exercises = useLiveQuery(listExercises, [], [])
  const settings = useLiveQuery(getSettings, [], DEFAULT_SETTINGS)
  // 기록 › 운동별에서 고르던 기간을 이어받는다(?p=기간 순번)
  const p0 = Number(params.get('p') ?? NaN)
  const [period, setPeriod] = useState<Period>(PERIODS[Number.isInteger(p0) && p0 >= 0 && p0 < PERIODS.length ? p0 : PERIODS.length - 1])
  const [fromIdx, setFromIdx] = useState(PERIODS.indexOf(period))

  const demoId = getDemoRoutineId()
  const real = useMemo(() => sessions.filter((s) => s.routineId !== demoId), [sessions, demoId])
  const exercise = exercises.find((e) => e.id === eid)
  const oneRm = exercise ? resolveOneRm(exercise, sessions, settings) : null
  const group = useMemo(
    () => buildExerciseGroups(filterByPeriod(real, period, new Date()), exercises).find((g) => g.exerciseId === eid),
    [real, period, exercises, eid],
  )
  const hasAny = real.some((s) => s.entries.some((e) => e.exerciseId === eid))

  const points = group?.points ?? []
  const allBw = points.length > 0 && points.every((p) => p.bw)
  const values = points.map((p) => (allBw ? p.reps : kgToDisplay(p.weight)))
  const latest = values[values.length - 1] ?? 0
  const shown = useCountUp(latest, { enabled: values.length > 0 })
  const deltaCls = group?.deltaKind === 'up' ? 'rdr-up' : group?.deltaKind === 'down' ? 'rdr-down' : 'rdr-flat'
  const pIdx = PERIODS.indexOf(period)
  const slide = pIdx >= fromIdx ? 'm-sl-r' : 'm-sl-l'

  return (
    <div className="rdr rdr-detail">
      <DetailHeader title={exercise ? exName(exercise.name) : t('trend.title')} fallback="/history" />

      <div className="m-rise" style={delay(40)}>
        <SegTabs label={t('history.period.sectionTitle')} height={38} value={pIdx}
          onChange={(i) => { setFromIdx(pIdx); setPeriod(PERIODS[i]) }} items={PERIODS.map((p) => periodLabel(p))} />
      </div>

      {!group ? (
        <div className="rdr-card rdr-empty m-rise" style={delay(80)}><p>{hasAny ? t('history.empty.period') : t('trend.empty')}</p></div>
      ) : (
        <>
          {/* 기간을 바꾸면 그래프 카드가 그 방향에서 다시 들어오고 선이 다시 그려진다 */}
          <div key={`chart-${period}`} className={`rdr-card ${slide}`} style={{ ...delay(80), gap: 6 }}>
            <span className="rdr-label ell">{exercise ? `${muscleLabel(exercise.muscle)} · ` : ''}{t('trend.weightTrendLabel')}</span>
            <div className="rdr-bigrow">
              <span className="num nw">{fmtLike(shown, latest)}<span className="unit">{allBw ? t('unit.reps') : unitLabel()}</span></span>
              <span className={`nw rdr-delta ${deltaCls}`}>{group.delta}</span>
            </div>
            <DrawLine values={values} w={350} h={190} top={20} bottom={170} grid={[50, 100, 150]} dot />
            <div className="rdr-axis num"><span className="nw">{points[0]?.dateLabel}</span><span className="nw">{t('rdr.chart.now')}</span></div>
          </div>

          <div key={`tiles-${period}`} className="rdr-tiles">
            {oneRm && (
              <div className={`rdr-tile ${slide}`} style={delay(140)}>
                <span className="ell">{t('trend.oneRmLabel')}{oneRm.lowConfidence ? ` · ${t('suggest.lowConfidence')}` : ''}</span>
                <span className="num nw accent">{Math.round(kgToDisplay(oneRm.value))}<span className="unit">{unitLabel()}</span></span>
              </div>
            )}
            <div className={`rdr-tile ${slide}`} style={delay(190)}><span className="ell">{t('rdr.trend.best')}</span><span className="num nw">{group.best}</span></div>
            <div className={`rdr-tile ${slide}`} style={delay(240)}><span className="ell">{t('rdr.trend.sessions')}</span><span className="num nw">{tn('history.recordCountN', group.count)}</span></div>
          </div>

          <div className="rdr-section">{t('rdr.trend.byDate')}</div>
          <div key={`rows-${period}`} className="rdr-card rdr-rows m-sl-r" style={delay(300)}>
            {group.sessions.map((s, i) => (
              <div key={i} className="rdr-row3">
                <span className="num nw">{s.dateShort}</span>
                <span className="ell num">{s.chips.map((c) => `${c.w}×${c.r}`).join(' · ')}</span>
                <span className="num nw">{tn('unit.setsN', s.chips.length)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
