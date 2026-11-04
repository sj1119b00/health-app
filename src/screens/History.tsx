import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Session, Routine, Exercise } from '../types'
import {
  listAllSessions, listRoutinesIncludingArchived, listExercises, deleteSession, updateSession,
  listBodyMetrics, addBodyMetricSynced, deleteBodyMetric,
} from '../repo'
import { monthCells, dateKey, sessionDateKey, type CalendarCell } from '../logic/calendar'
import { getDemoRoutineId } from '../lib/demo'
import {
  PERIODS, type Period,
  sessionTitle, sessionSummary, monthDayLabel, dowKr, periodLabel,
  filterByPeriod, buildExerciseGroups, buildPartGroups, lineChartGeometry, periodCutoff,
  buildBodySeries, bodyChartGeometry, type BodyMetricField,
  type ExGroup, type PartGroup,
} from '../logic/historyView'
import { formatElapsed } from '../lib/duration'
import { appConfirm, appAlert } from '../lib/dialog'
import HistoryDetailSheet from '../components/HistoryDetailSheet'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import NumberField from '../components/NumberField'
import { t, tn } from '../i18n'
import { dowLabel, monthTitle } from '../lib/dateFmt'
import { kgToDisplay, displayToKg, unitLabel } from '../lib/weight'
import { exName } from '../data/exerciseNamesEn'
import { muscleLabel } from '../i18n/labels'

function historyTour(): CoachStep[] {
  return [
    { title: t('history.tour.records.title'), body: t('history.tour.records.body') },
    { target: 'tabs', title: t('history.tour.tabs.title'), body: t('history.tour.tabs.body') },
    { target: 'calendar', title: t('history.tour.calendar.title'), body: t('history.tour.calendar.body') },
    { target: 'detail-btn', title: t('history.detailBtn'), body: t('history.tour.detail.body') },
  ]
}

type Tab = 'date' | 'ex' | 'part' | 'body'
function tabsList(): { key: Tab; label: string }[] {
  return [
    { key: 'date', label: t('history.tab.date') },
    { key: 'ex', label: t('history.tab.ex') },
    { key: 'part', label: t('history.tab.part') },
    { key: 'body', label: t('history.tab.body') },
  ]
}

function BurstIcon({ stroke, size = 21 }: { stroke: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.5 6.5l11 11M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 7l4 4M17 13l4 4" />
    </svg>
  )
}

export default function History() {
  const sessions = useLiveQuery(listAllSessions, [], [])
  const routines = useLiveQuery(listRoutinesIncludingArchived, [], [])
  const exercises = useLiveQuery(listExercises, [], [])
  const [params] = useSearchParams()

  // 설정·루틴 편집 등 외부에서 신체 탭으로 바로 들어올 수 있게(?tab=body)
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'body' ? 'body' : 'date')
  const [period, setPeriod] = useState<Period>('전체') // i18n-ok — 데이터 값, 표시는 periodLabel()
  // 홈에서 "그 날짜로" 들어오면(?date=YYYY-MM-DD) 그 날을 바로 선택해서 연다.
  const [selected, setSelected] = useState<string | null>(params.get('date'))
  const [ym, setYm] = useState<{ y: number; m: number } | null>(null)
  const [sheetId, setSheetId] = useState<number | null>(null)

  const demoId = getDemoRoutineId()
  const real = useMemo(() => sessions.filter((s) => s.routineId !== demoId), [sessions, demoId])
  const sourceId = params.get('session')
  const openedSource = useRef<string | null>(null)
  useEffect(() => {
    if (openedSource.current === sourceId) return
    openedSource.current = null
    if (!sourceId || !/^\d+$/.test(sourceId)) return
    const id = Number(sourceId)
    if (!Number.isSafeInteger(id)) return
    const source = real.find((s) => s.id === id)
    if (!source) return // Live queries initially return []; retry when records arrive.
    const day = sessionDateKey(source.date)
    // Synchronize an explicit deep-link navigation after its async source record becomes available.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab('date')
    setSelected(day)
    setYm({ y: +day.slice(0, 4), m: +day.slice(5, 7) - 1 })
    setSheetId(id)
    openedSource.current = sourceId
  }, [sourceId, real])

  const byDay = useMemo(() => {
    const m = new Map<string, Session[]>()
    for (const s of real) {
      const k = sessionDateKey(s.date)
      const arr = m.get(k)
      if (arr) arr.push(s)
      else m.set(k, [s])
    }
    for (const arr of m.values()) arr.sort((a, b) => a.date.localeCompare(b.date))
    return m
  }, [real])

  // 기본 선택: 가장 최근 기록한 날(없으면 오늘)
  const latestKey = useMemo(() => {
    if (real.length === 0) return null
    const latest = real.reduce((a, b) => (a.date > b.date ? a : b))
    return sessionDateKey(latest.date)
  }, [real])
  const effSelected = selected ?? latestKey ?? dateKey(new Date())
  const effYm = ym ?? { y: +effSelected.slice(0, 4), m: +effSelected.slice(5, 7) - 1 }
  const cells = monthCells(effYm.y, effYm.m)
  const daySessions = byDay.get(effSelected) ?? []

  const exGroups = useMemo(() => buildExerciseGroups(filterByPeriod(real, period, new Date()), exercises), [real, period, exercises])
  const partGroups = useMemo(() => buildPartGroups(filterByPeriod(real, period, new Date()), exercises), [real, period, exercises])

  function moveMonth(d: -1 | 1) {
    const next = new Date(effYm.y, effYm.m + d, 1)
    setYm({ y: next.getFullYear(), m: next.getMonth() })
  }

  async function removeSession(s: Session) {
    if (s.id == null) return
    if (!(await appConfirm(t('history.deleteRecord.confirm'), { message: t('history.deleteRecord.msg'), confirmText: t('common.delete'), danger: true }))) return
    // 자동 선택(가장 최근 날) 상태에서 삭제하면 화면이 튀므로 보고 있던 날짜·달을 고정
    if (selected == null) setSelected(effSelected)
    if (ym == null) setYm(effYm)
    await deleteSession(s.id)
    setSheetId(null)
  }

  const sheetSession = sheetId != null ? real.find((s) => s.id === sheetId) ?? null : null
  const now = new Date()
  const rangeLabel = period === '전체' /* i18n-ok — 데이터 값 비교 */ ? t('history.range.all') : `${fmtDot(periodCutoff(period, now)!)} – ${fmtDot(now)}`
  const TABS = tabsList()

  return (
    <div>
      <h1>{t('history.pageTitle')}</h1>

      {/* 탭바 */}
      <div data-tour="tabs" style={{ display: 'flex', gap: 4, background: '#E8EDF3', borderRadius: 15, padding: 4, marginBottom: 16 }}>
        {TABS.map((tb) => {
          const on = tab === tb.key
          return (
            <button key={tb.key} type="button" onClick={() => setTab(tb.key)} aria-pressed={on}
              style={{
                flex: 1, textAlign: 'center', padding: '10px 4px', borderRadius: 11, border: 'none', cursor: 'pointer',
                background: on ? '#fff' : 'transparent', boxShadow: on ? '0 2px 8px -2px rgba(20,30,60,.25)' : 'none',
                fontWeight: 700, fontSize: 13, color: on ? 'var(--ink)' : 'var(--muted)',
              }}>{tb.label}</button>
          )
        })}
      </div>

      {/* 기간 선택기(운동별·부위별) */}
      {(tab === 'ex' || tab === 'part') && (
        <div style={{ background: '#fff', border: '1px solid #EAEFF5', borderRadius: 16, padding: '11px 12px 12px', marginBottom: 14, boxShadow: '0 10px 22px -22px rgba(20,30,60,.4)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
            <span style={{ fontWeight: 700, fontSize: 12, color: 'var(--ink)' }}>{t('history.period.sectionTitle')}</span>
            <span style={{ fontFamily: 'var(--font-num)', fontWeight: 600, fontSize: 11, color: 'var(--slate-400)' }}>{rangeLabel}</span>
          </div>
          <div className="seg">
            {PERIODS.map((p) => (
              <button key={p} type="button" className={`seg-item${period === p ? ' on' : ''}`} aria-pressed={period === p}
                onClick={() => setPeriod(p)} style={{ boxShadow: 'none', padding: '9px 4px' }}>
                <span className="t" style={{ fontSize: 12.5 }}>{periodLabel(p)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'date' && (
        <DateTab
          cells={cells} effYm={effYm} effSelected={effSelected} byDay={byDay} daySessions={daySessions}
          routines={routines} exercises={exercises}
          onMove={moveMonth} onSelect={(k) => setSelected(k)} onOpen={(id) => setSheetId(id)}
        />
      )}
      {tab === 'ex' && <ExerciseTab groups={exGroups} />}
      {tab === 'part' && <PartTab groups={partGroups} />}
      {tab === 'body' && <BodyTab />}

      {sheetSession && (
        <HistoryDetailSheet
          key={sheetSession.id}
          session={sheetSession} exercises={exercises} routines={routines}
          onUpdate={(changes) => { if (sheetSession.id != null) void updateSession(sheetSession.id, changes) }}
          onDelete={() => void removeSession(sheetSession)}
          onClose={() => setSheetId(null)}
        />
      )}

      {/* 기록이 없으면 마지막 단계(상세 보기)를 보여줄 수 없으니 첫 기록 후, 날짜별 탭에서만 안내
          (?tab=body 직행 시 달력·상세 스텝이 대상 없이 스킵된 채 투어가 소진되는 것 방지) */}
      {tab === 'date' && real.length > 0 && <CoachMarks tourId="history" steps={historyTour()} />}
    </div>
  )
}

function fmtDot(d: Date): string {
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

const CARD: CSSProperties = { background: '#fff', border: '1px solid #EAEFF5', borderRadius: 20, overflow: 'hidden', boxShadow: '0 12px 26px -24px rgba(20,30,60,.4)' }

// ───────────────────────── 날짜별 ─────────────────────────
function DateTab(props: {
  cells: (CalendarCell | null)[]
  effYm: { y: number; m: number }
  effSelected: string
  byDay: Map<string, Session[]>
  daySessions: Session[]
  routines: Routine[]
  exercises: Exercise[]
  onMove: (d: -1 | 1) => void
  onSelect: (k: string) => void
  onOpen: (id: number) => void
}) {
  const { cells, effYm, effSelected, byDay, daySessions, routines, exercises, onMove, onSelect, onOpen } = props
  const ACCENT = 'var(--accent)', SOFT = 'var(--accent-tint)'
  return (
    <>
      <div data-tour="calendar" style={{ background: '#fff', border: '1px solid #EAEFF5', borderRadius: 22, padding: '15px 14px 16px', boxShadow: '0 14px 28px -24px rgba(20,30,60,.4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 }}>
          <button type="button" className="tap44" aria-label={t('history.calendar.prevMonth')} onClick={() => onMove(-1)} style={{ background: 'none', border: 'none', padding: '10px 12px', margin: '-8px 0', fontSize: 16, fontWeight: 700, color: 'var(--ink)', cursor: 'pointer', boxShadow: 'none', minHeight: 0 }}>◀</button>
          <div style={{ fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>{monthTitle(effYm.y, effYm.m)}</div>
          <button type="button" className="tap44" aria-label={t('history.calendar.nextMonth')} onClick={() => onMove(1)} style={{ background: 'none', border: 'none', padding: '10px 12px', margin: '-8px 0', fontSize: 16, fontWeight: 700, color: 'var(--ink)', cursor: 'pointer', boxShadow: 'none', minHeight: 0 }}>▶</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 5, marginBottom: 6 }}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => <div key={i} style={{ textAlign: 'center', fontWeight: 600, fontSize: 10.5, color: 'var(--slate-400)' }}>{dowLabel(i)}</div>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 5 }}>
          {cells.map((c, i) => {
            if (!c) return <div key={`pad${i}`} />
            const has = (byDay.get(c.dateKey)?.length ?? 0) > 0
            const sel = c.dateKey === effSelected
            const bg = sel ? ACCENT : has ? SOFT : '#fff'
            const bd = sel ? 'transparent' : has ? 'transparent' : '#EDF0F4'
            const numColor = sel ? '#fff' : has ? ACCENT : 'var(--slate-400)'
            const dotColor = sel ? 'rgba(255,255,255,.9)' : has ? ACCENT : 'transparent'
            return (
              <button key={c.dateKey} type="button" onClick={() => onSelect(c.dateKey)}
                style={{ minWidth: 0, aspectRatio: '1', borderRadius: 11, background: bg, border: `1.5px solid ${bd}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, boxShadow: 'none' }}>
                <span style={{ fontFamily: 'var(--font-num)', fontWeight: 800, fontSize: 13, color: numColor }}>{c.day}</span>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: dotColor, marginTop: 4 }} />
              </button>
            )
          })}
        </div>
      </div>

      {daySessions.length === 0 ? (
        <div style={{ marginTop: 14, background: '#fff', border: '1px dashed #E2E8F0', borderRadius: 20, padding: 30, textAlign: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--muted)' }}>{monthDayLabel(effSelected)}</div>
          <div style={{ fontWeight: 500, fontSize: 12.5, color: 'var(--slate-400)', marginTop: 5 }}>{t('history.day.empty')}</div>
        </div>
      ) : (
        daySessions.map((s, idx) => {
          const sm = sessionSummary(s)
          const dk = sessionDateKey(s.date)
          return (
            <div key={s.id} style={{ marginTop: 14, background: '#fff', border: '1px solid #EAEFF5', borderRadius: 22, overflow: 'hidden', boxShadow: '0 14px 28px -24px rgba(20,30,60,.4)' }}>
              <div style={{ background: 'var(--accent-tint)', padding: '15px 16px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 11, color: 'var(--accent)' }}>{monthDayLabel(dk)} · {t('history.dowSuffix', { dow: dowKr(dk) })}</div>
                    <div style={{ fontWeight: 800, fontSize: 23, color: 'var(--ink)', letterSpacing: '-.02em', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sessionTitle(s, routines, exercises)}</div>
                  </div>
                  <div style={{ width: 44, height: 44, borderRadius: 13, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}><BurstIcon stroke="#fff" size={23} /></div>
                </div>
                <div style={{ display: 'flex', gap: 7, marginTop: 14 }}>
                  <CardStat value={s.durationSec != null ? formatElapsed(s.durationSec) : '-'} label={t('history.stat.time')} />
                  <CardStat value={String(sm.sets)} label={t('history.stat.sets')} />
                  <CardStat value={`${Math.round(kgToDisplay(sm.volume)).toLocaleString()}${unitLabel()}`} label={t('history.stat.volume')} accent wide />
                </div>
              </div>
              <div style={{ padding: '12px 14px 14px' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 13 }}>
                  {s.entries.map((e, j) => (
                    <span key={j} style={{ fontWeight: 700, fontSize: 11, color: 'var(--slate-600)', background: '#F1F5F9', borderRadius: 8, padding: '5px 10px' }}>{exName(exercises.find((x) => x.id === e.exerciseId)?.name ?? t('history.exercise.fallback'))}</span>
                  ))}
                </div>
                <button type="button" data-tour={idx === 0 ? 'detail-btn' : undefined} onClick={() => s.id != null && onOpen(s.id)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: 'var(--accent)', borderRadius: 14, padding: 14, border: 'none', cursor: 'pointer', boxShadow: 'none' }}>
                  <span style={{ fontWeight: 800, fontSize: 14, color: '#fff' }}>{t('history.detailBtn')}</span>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>
              </div>
            </div>
          )
        })
      )}
    </>
  )
}

function CardStat({ value, label, accent, wide }: { value: string; label: string; accent?: boolean; wide?: boolean }) {
  return (
    <div style={{ flex: wide ? 1.3 : 1, background: '#fff', borderRadius: 13, padding: '11px 5px', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 16, color: accent ? 'var(--accent)' : 'var(--ink)', lineHeight: 1 }}>{value}</div>
      <div style={{ fontWeight: 600, fontSize: 9.5, color: 'var(--slate-400)', marginTop: 4 }}>{label}</div>
    </div>
  )
}

// ───────────────────────── 운동별 ─────────────────────────
function ExerciseTab({ groups }: { groups: ExGroup[] }) {
  const [q, setQ] = useState('')
  if (groups.length === 0) return <EmptyTab emoji="📈" text={t('history.empty.period')} />
  const query = q.trim().toLowerCase()
  const shown = query ? groups.filter((g) => exName(g.name).toLowerCase().includes(query)) : groups
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ position: 'relative' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--slate-400)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('history.exerciseSearch.placeholder')} aria-label={t('history.exerciseSearch.placeholder')}
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 34px 11px 38px', borderRadius: 12, border: '1px solid var(--border)', background: '#fff', fontSize: 14, fontFamily: 'inherit' }} />
        {q && <button type="button" aria-label={t('history.exerciseSearch.clear')} onClick={() => setQ('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--slate-400)', fontSize: 15, padding: 6, boxShadow: 'none', cursor: 'pointer' }}>✕</button>}
      </div>
      {shown.length === 0 && <EmptyTab emoji="🔍" text={t('history.empty.search')} />}
      {shown.map((g) => {
        const geo = lineChartGeometry(g.points)
        const deltaColor = g.deltaKind === 'up' ? 'var(--green-600)' : g.deltaKind === 'down' ? 'var(--danger)' : 'var(--slate-400)'
        return (
          <div key={g.exerciseId} style={CARD}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '14px 15px 11px' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{exName(g.name)}</div>
                <div style={{ fontWeight: 500, fontSize: 10.5, color: 'var(--slate-400)', marginTop: 2 }}>{tn('history.recordCountN', g.count)}</div>
              </div>
              <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
                <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 17, color: 'var(--accent)', lineHeight: 1 }}>{g.best}</div>
                <div style={{ fontWeight: 700, fontSize: 9, color: deltaColor, marginTop: 3 }}>{g.delta}</div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #F1F5F9', padding: '12px 14px 8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, fontSize: 9.5, color: 'var(--accent)' }}><span style={{ width: 13, height: 2.5, borderRadius: 2, background: 'var(--accent)' }} />{t('set.weightLabelUnit', { unit: unitLabel() })}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, fontSize: 9.5, color: 'var(--amber)' }}><span style={{ width: 13, height: 2.5, borderRadius: 2, background: '#F59E0B' }} />{t('set.repsLabelUnit')}</span>
              </div>
              <svg viewBox="0 0 300 168" width="100%" style={{ display: 'block', overflow: 'visible' }}>
                <line x1="18" y1="60" x2="282" y2="60" stroke="#F1F5F9" strokeWidth="1" />
                <line x1="18" y1="138" x2="282" y2="138" stroke="#F1F5F9" strokeWidth="1" />
                <polyline className="chart-line" pathLength={1} points={geo.wLine} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <polyline className="chart-line" pathLength={1} points={geo.rLine} fill="none" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                {geo.pts.map((p, i) => (
                  <g key={i}>
                    <text className="chart-label" style={{ animationDelay: `${0.5 + i * 0.06}s` }} x={p.x} y={p.wyLabel} textAnchor="middle" fill="var(--accent)" fontFamily="var(--font-num)" fontWeight="800" fontSize="10.5">{p.wLabel}</text>
                    <circle className="chart-dot" style={{ animationDelay: `${0.5 + i * 0.06}s` }} cx={p.x} cy={p.wy} r="3.6" fill="#fff" stroke="var(--accent)" strokeWidth="2.2" />
                    <circle className="chart-dot" style={{ animationDelay: `${0.55 + i * 0.06}s` }} cx={p.x} cy={p.ry} r="3.6" fill="#fff" stroke="#F59E0B" strokeWidth="2.2" />
                    <text className="chart-label" style={{ animationDelay: `${0.55 + i * 0.06}s` }} x={p.x} y={p.ryLabel} textAnchor="middle" fill="var(--amber)" fontFamily="var(--font-num)" fontWeight="800" fontSize="10.5">{p.rLabel}</text>
                    <text x={p.x} y="162" textAnchor="middle" fill="var(--slate-400)" fontFamily="var(--font-num)" fontWeight="600" fontSize="9">{p.dateLabel}</text>
                  </g>
                ))}
              </svg>
            </div>

            <div style={{ borderTop: '1px solid #F1F5F9' }}>
              {g.sessions.map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 15px', borderBottom: '1px solid #F4F7FA' }}>
                  <div style={{ width: 52, flex: '0 0 auto' }}>
                    <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--slate-600)', lineHeight: 1.1 }}>{s.dateShort}</div>
                    <div style={{ fontWeight: 600, fontSize: 9, color: '#B6C0CE', marginTop: 2 }}>{s.dow}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', flex: 1 }}>
                    {s.chips.map((ch, j) => (
                      <div key={j} style={{ borderRadius: 9, padding: '5px 9px', background: ch.top ? 'var(--accent-tint)' : '#F4F7FA', display: 'flex', alignItems: 'baseline', gap: 3 }}>
                        <span style={{ fontWeight: 800, fontSize: 12.5, color: ch.top ? 'var(--accent)' : 'var(--ink)' }}>{ch.w}</span>
                        <span style={{ fontWeight: 600, fontSize: 9.5, color: ch.top ? '#7CA8E8' : 'var(--slate-400)' }}>{ch.r}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ───────────────────────── 부위별 ─────────────────────────
function PartTab({ groups }: { groups: PartGroup[] }) {
  if (groups.length === 0) return <EmptyTab emoji="💪" text={t('history.empty.period')} />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {groups.map((g) => (
        <div key={g.muscle} style={CARD}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 15px 12px' }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--accent-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}><BurstIcon stroke="var(--accent)" size={21} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>{muscleLabel(g.muscle)}</div>
              <div style={{ fontWeight: 500, fontSize: 10.5, color: 'var(--slate-400)', marginTop: 2 }}>{tn('history.part.summary', g.count, { total: Math.round(kgToDisplay(g.total)).toLocaleString(), unit: unitLabel() })}</div>
            </div>
          </div>
          <div style={{ borderTop: '1px solid #F1F5F9', padding: '13px 15px 11px' }}>
            <div style={{ fontWeight: 700, fontSize: 9.5, color: 'var(--slate-400)', letterSpacing: '.02em', marginBottom: 11 }}>{t('history.part.dailyVolumeHeader', { unit: unitLabel() })}</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 96 }}>
              {g.sessions.map((s, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                  <span style={{ fontFamily: 'var(--font-num)', fontWeight: 800, fontSize: 10, color: 'var(--accent)', marginBottom: 5, whiteSpace: 'nowrap' }}>{Math.round(kgToDisplay(s.volume)).toLocaleString()}</span>
                  <div className="chart-bar" style={{ width: '100%', maxWidth: 34, height: `${s.barPct}%`, background: 'linear-gradient(180deg,#60A5FA,#2563EB)', borderRadius: '7px 7px 0 0', minHeight: 6, animationDelay: `${i * 0.07}s` }} />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, borderTop: '1px solid #F4F7FA', paddingTop: 8 }}>
              {g.sessions.map((s, i) => (
                <div key={i} style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 9.5, color: 'var(--slate-600)' }}>{s.dateMini}</div>
                  <div style={{ fontWeight: 600, fontSize: 8.5, color: 'var(--slate-400)', marginTop: 2 }}>{tn('unit.setsN', s.sets)}·{tn('unit.repsN', s.reps)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ───────────────────────── 신체(체성분) ─────────────────────────
function bodyFields(): { field: BodyMetricField; label: string; unit: string }[] {
  return [
    { field: 'weightKg', label: t('body.weight'), unit: unitLabel() },
    { field: 'skeletalMuscleKg', label: t('body.muscle'), unit: unitLabel() },
    { field: 'bodyFatPct', label: t('body.fat'), unit: '%' },
  ]
}
const round1 = (n: number) => Math.round(n * 10) / 10

function BodyTab() {
  const metrics = useLiveQuery(listBodyMetrics, [], [])
  const [field, setField] = useState<BodyMetricField>('weightKg')
  const [weight, setWeight] = useState(0)
  const [smm, setSmm] = useState(0)
  const [fat, setFat] = useState(0)

  async function record() {
    if (weight <= 0 && smm <= 0 && fat <= 0) { void appAlert(t('history.body.needOne')); return }
    await addBodyMetricSynced({
      ...(weight > 0 ? { weightKg: weight } : {}),
      ...(smm > 0 ? { skeletalMuscleKg: smm } : {}),
      ...(fat > 0 ? { bodyFatPct: fat } : {}),
    })
    setWeight(0); setSmm(0); setFat(0)
  }

  async function remove(id?: number) {
    if (id == null) return
    if (!(await appConfirm(t('history.deleteRecord.confirm'), { confirmText: t('common.delete'), danger: true }))) return
    await deleteBodyMetric(id)
  }

  const fmtDate = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}` }
  const BODY_FIELDS = bodyFields()
  const sel = BODY_FIELDS.find((f) => f.field === field)!
  const isPct = field === 'bodyFatPct'
  const rawSeries = buildBodySeries(metrics, field)
  const series = isPct ? rawSeries : rawSeries.map((p) => ({ ...p, value: kgToDisplay(p.value) }))
  const geo = bodyChartGeometry(series)
  const latest = series.length > 0 ? series[series.length - 1].value : null
  const delta = series.length > 1 ? round1(series[series.length - 1].value - series[0].value) : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 입력: 생각날 때 수동 기록(매일 강요 X). 저장마다 한 줄씩 쌓여 변화를 본다. */}
      <div className="card" style={{ marginBottom: 0 }}>
        <div className="row">
          <label className="field">{t('body.weight')}({unitLabel()})
            <NumberField decimal value={kgToDisplay(weight)} onChange={(n) => setWeight(displayToKg(n))} ariaLabel={t('body.weight')} />
          </label>
          <label className="field">{t('body.muscle')}({unitLabel()})
            <NumberField decimal value={kgToDisplay(smm)} onChange={(n) => setSmm(displayToKg(n))} ariaLabel={t('body.muscle')} />
          </label>
        </div>
        <div className="spacer" />
        <label className="field">{t('body.fat')}(%)
          <NumberField decimal value={fat} onChange={setFat} ariaLabel={t('body.fat')} />
        </label>
        <div className="spacer" />
        <button className="dark block" onClick={() => void record()}>{t('history.body.recordBtn')}</button>
        <p className="small-muted" style={{ margin: '10px 2px 0', lineHeight: 1.5 }}>
          {t('history.body.hint')}
        </p>
      </div>

      {metrics.length === 0 ? (
        <EmptyTab emoji="📏" text={t('history.body.empty')} />
      ) : (
        <>
          {/* 추이 차트 */}
          <div style={CARD}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '14px 15px 11px' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>{t('history.body.trendTitle', { label: sel.label })}</div>
                <div style={{ fontWeight: 500, fontSize: 10.5, color: 'var(--slate-400)', marginTop: 2 }}>{tn('history.body.recentN', series.length)}</div>
              </div>
              {latest != null && (
                <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
                  <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 17, color: 'var(--accent)', lineHeight: 1 }}>{latest}{sel.unit}</div>
                  {delta != null && (
                    <div style={{ fontWeight: 700, fontSize: 9, color: 'var(--slate-400)', marginTop: 3 }}>
                      {t('history.body.deltaPrefix')} {delta > 0 ? `+${delta}` : delta === 0 ? '±0' : delta}{sel.unit}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 5, padding: '0 15px 12px' }}>
              {BODY_FIELDS.map((f) => (
                <button key={f.field} type="button" className={`chip${field === f.field ? ' on' : ''}`}
                  aria-pressed={field === f.field} onClick={() => setField(f.field)}>{f.label}</button>
              ))}
            </div>
            <div style={{ borderTop: '1px solid #F1F5F9', padding: '12px 14px 8px' }}>
              {series.length === 0 ? (
                <p className="small-muted" style={{ margin: '6px 2px 10px' }}>{t('history.body.fieldEmpty', { label: sel.label })}</p>
              ) : (
                <svg viewBox="0 0 300 150" width="100%" style={{ display: 'block', overflow: 'visible' }}>
                  <line x1="18" y1="44" x2="282" y2="44" stroke="#F1F5F9" strokeWidth="1" />
                  <line x1="18" y1="104" x2="282" y2="104" stroke="#F1F5F9" strokeWidth="1" />
                  <polyline className="chart-line" pathLength={1} points={geo.line} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  {geo.pts.map((p, i) => (
                    <g key={i}>
                      <text className="chart-label" style={{ animationDelay: `${0.5 + i * 0.06}s` }} x={p.x} y={p.yLabel} textAnchor="middle" fill="var(--accent)" fontFamily="var(--font-num)" fontWeight="800" fontSize="10.5">{p.label}</text>
                      <circle className="chart-dot" style={{ animationDelay: `${0.5 + i * 0.06}s` }} cx={p.x} cy={p.y} r="3.6" fill="#fff" stroke="var(--accent)" strokeWidth="2.2" />
                      <text x={p.x} y="144" textAnchor="middle" fill="var(--slate-400)" fontFamily="var(--font-num)" fontWeight="600" fontSize="9">{p.dateLabel}</text>
                    </g>
                  ))}
                </svg>
              )}
            </div>
          </div>

          {/* 기록 목록(최신순) */}
          {metrics.map((m, i) => {
            const prev = metrics[i + 1] // 목록은 최신순 → 다음 항목이 더 과거
            const dw = m.weightKg != null && prev?.weightKg != null ? round1(kgToDisplay(m.weightKg) - kgToDisplay(prev.weightKg)) : null
            return (
              <div className="card between" key={m.id} style={{ marginBottom: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--slate-700)' }}>{fmtDate(m.date)}</div>
                  <div className="small-muted" style={{ marginTop: 3 }}>
                    {m.weightKg != null && <span>{t('body.weight')} {kgToDisplay(m.weightKg)}{unitLabel()}{dw != null && dw !== 0 ? ` (${dw > 0 ? '+' : ''}${dw})` : ''} </span>}
                    {m.skeletalMuscleKg != null && <span>· {t('history.body.muscleShort')} {kgToDisplay(m.skeletalMuscleKg)}{unitLabel()} </span>}
                    {m.bodyFatPct != null && <span>· {t('body.fat')} {m.bodyFatPct}%</span>}
                  </div>
                </div>
                <button className="ghost" aria-label={t('history.body.deleteRecordAria')} onClick={() => void remove(m.id)} style={{ color: 'var(--slate-400)', fontSize: 15 }}>🗑</button>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}

function EmptyTab({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '28px 18px' }}>
      <div style={{ fontSize: 26, marginBottom: 8 }}>{emoji}</div>
      <p className="small-muted" style={{ margin: 0, lineHeight: 1.6 }}>{text}</p>
    </div>
  )
}
