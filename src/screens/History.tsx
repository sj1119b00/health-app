import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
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
  sessionSummary, monthDayLabel, periodLabel, topWeightOf,
  filterByPeriod, buildExerciseGroups, buildPartGroups, periodCutoff,
  buildBodySeries, type BodyMetricField,
  type ExGroup, type PartGroup,
} from '../logic/historyView'
import { partTotals, PARTS, type Part } from '../home/homeData'
import { formatElapsed } from '../lib/duration'
import { appConfirm, appAlert } from '../lib/dialog'
import HistoryDetailSheet from '../components/HistoryDetailSheet'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import NumberField from '../components/NumberField'
import { SegTabs } from '../components/rd/ui'
import { BackIcon } from '../routineChange/rdoParts'
import { TrackerList } from '../tracker/TrackerList'
import { useAIReady } from '../home/useAIReady'
import { useCountUp } from '../components/rd/hooks'
import { DrawLine } from '../components/RecordsUI'
import { delay, fmtLike, displayTitle } from '../components/recordsFmt'
import { t, tn } from '../i18n'
import { dowLabel, monthTitle, shortMonthDay } from '../lib/dateFmt'
import { kgToDisplay, displayToKg, unitLabel } from '../lib/weight'
import { exName } from '../data/exerciseNamesEn'
import { muscleLabel } from '../i18n/labels'
import '../styles/rd-records.css'

// 기록 탭 — 캔버스 App.dc.html 기록 섹션(달력·운동별·부위·신체). 보는 건 전부 여기서.

function historyTour(): CoachStep[] {
  return [
    { title: t('history.tour.records.title'), body: t('history.tour.records.body') },
    { target: 'tabs', title: t('history.tour.tabs.title'), body: t('history.tour.tabs.body') },
    { target: 'calendar', title: t('history.tour.calendar.title'), body: t('history.tour.calendar.body') },
    { target: 'detail-btn', title: t('history.detailBtn'), body: t('history.tour.detail.body') },
  ]
}

type Tab = 'date' | 'ex' | 'part' | 'body' | 'mine'
const TAB_KEYS: Tab[] = ['date', 'ex', 'part', 'body', 'mine']
const PART_KEY: Record<Part, 'hw.part.chest' | 'hw.part.back' | 'hw.part.legs' | 'hw.part.shoulders' | 'hw.part.arms' | 'hw.part.core'> = {
  chest: 'hw.part.chest', back: 'hw.part.back', legs: 'hw.part.legs', shoulders: 'hw.part.shoulders', arms: 'hw.part.arms', core: 'hw.part.core',
}

export default function History() {
  const sessions = useLiveQuery(listAllSessions, [], [])
  const routines = useLiveQuery(listRoutinesIncludingArchived, [], [])
  const exercises = useLiveQuery(listExercises, [], [])
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const aiReady = useAIReady()

  // 설정·루틴 편집 등 외부에서 신체 탭으로 바로 들어올 수 있게(?tab=body)
  const [tab, setTabRaw] = useState<Tab>(() => { const q = params.get('tab'); return q === 'body' || q === 'mine' ? q : 'date' })
  // 탭 이동 방향(오른쪽 탭이면 오른쪽에서, 왼쪽 탭이면 왼쪽에서 밀려 들어온다)
  const [fromIdx, setFromIdx] = useState(0)
  const setTab = (next: Tab) => { setFromIdx(TAB_KEYS.indexOf(tab)); setTabRaw(next) }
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
    setTabRaw('date')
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
  const tabIdx = TAB_KEYS.indexOf(tab)
  const paneCls = tabIdx >= fromIdx ? 'm-in-r' : 'm-in-l'

  return (
    <div className="rdr">
      {/* 기록은 홈 메뉴에서 들어오는 화면(2026-11-22) — 뒤로는 홈으로 */}
      <div className="rdr-top m-rise" style={delay(0)}>
        <button type="button" className="rdr-back m-press" aria-label={t('common.back')} onClick={() => navigate('/')}><BackIcon /></button>
        <h1 className="rdr-title nw">{t('history.pageTitle')}</h1>
      </div>

      <div data-tour="tabs" className="m-rise" style={delay(50)}>
        <SegTabs label={t('rdr.tabsAria')} value={tabIdx} onChange={(i) => setTab(TAB_KEYS[i])}
          items={[t('rdr.tab.cal'), t('rdr.tab.ex'), t('rdr.tab.part'), t('rdr.tab.body'), t('rdr.tab.mine')]} />
      </div>

      <div key={tab} className={`rdr-pane ${paneCls}`}>
        {tab === 'date' && (
          <DateTab
            cells={cells} effYm={effYm} effSelected={effSelected} byDay={byDay} daySessions={daySessions}
            routines={routines} exercises={exercises}
            onMove={moveMonth} onSelect={(k) => setSelected(k)} onOpen={(id) => setSheetId(id)}
          />
        )}
        {tab === 'ex' && <ExerciseTab groups={exGroups} period={period} onPeriod={setPeriod} />}
        {tab === 'part' && <PartTab real={real} exercises={exercises} groups={partGroups} period={period} onPeriod={setPeriod} />}
        {tab === 'body' && <BodyTab />}
        {tab === 'mine' && <TrackerList ai={aiReady} />}
      </div>

      {sheetSession && (
        <HistoryDetailSheet
          key={sheetSession.id}
          session={sheetSession} exercises={exercises} routines={routines}
          onUpdate={(changes) => { if (sheetSession.id != null) void updateSession(sheetSession.id, changes) }}
          onDelete={() => void removeSession(sheetSession)}
          onClose={() => setSheetId(null)}
        />
      )}

      {/* 기록이 없으면 마지막 단계(상세 보기)를 보여줄 수 없으니 첫 기록 후, 달력 탭에서만 안내
          (?tab=body 직행 시 달력·상세 스텝이 대상 없이 스킵된 채 투어가 소진되는 것 방지) */}
      {tab === 'date' && real.length > 0 && <CoachMarks tourId="history" steps={historyTour()} />}
    </div>
  )
}

function fmtDot(d: Date): string {
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

/** 운동별·부위 탭의 기간 고르기(세그먼트 탭 + 실제 날짜 범위) */
function PeriodPicker({ period, onPeriod }: { period: Period; onPeriod: (p: Period) => void }) {
  const now = new Date()
  const rangeLabel = period === '전체' /* i18n-ok — 데이터 값 비교 */ ? t('history.range.all') : `${fmtDot(periodCutoff(period, now)!)} – ${fmtDot(now)}`
  return (
    <div className="m-rise" style={{ ...delay(40), display: 'flex', flexDirection: 'column', gap: 6 }}>
      <SegTabs label={t('history.period.sectionTitle')} height={38} value={PERIODS.indexOf(period)} onChange={(i) => onPeriod(PERIODS[i])}
        items={PERIODS.map((p) => periodLabel(p))} />
      <span className="num nw rdr-muted" style={{ fontSize: 12, textAlign: 'right', paddingRight: 4 }}>{rangeLabel}</span>
    </div>
  )
}

function EmptyCard({ text }: { text: string }) {
  return <div className="rdr-card rdr-empty m-rise"><p>{text}</p></div>
}

// ───────────────────────── 달력 ─────────────────────────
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
  const todayKey = dateKey(new Date())
  return (
    <>
      <div data-tour="calendar" className="rdr-card rdr-cal">
        <div className="rdr-cal-head">
          <button type="button" className="rdr-iconbtn m-press" aria-label={t('history.calendar.prevMonth')} onClick={() => onMove(-1)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <b className="rdr-cal-title nw">{monthTitle(effYm.y, effYm.m)}</b>
          <button type="button" className="rdr-iconbtn m-press" aria-label={t('history.calendar.nextMonth')} onClick={() => onMove(1)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
        <div className="rdr-dow">{[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i}>{dowLabel(i)}</span>)}</div>
        {/* 달이 바뀌면 칸들이 대각선으로 다시 튀어나온다(줄+칸 × 22ms) */}
        <div className="rdr-days" key={`${effYm.y}-${effYm.m}`}>
          {cells.map((c, i) => {
            if (!c) return <span key={`pad${i}`} />
            const has = (byDay.get(c.dateKey)?.length ?? 0) > 0
            const sel = c.dateKey === effSelected
            const cls = `rdr-day num m-pop${has ? ' has' : ''}${sel ? ' on' : ''}${c.dateKey > todayKey ? ' future' : ''}`
            return (
              <button key={c.dateKey} type="button" className={cls} style={delay((Math.floor(i / 7) + (i % 7)) * 22)}
                disabled={!has && !sel} aria-pressed={sel} aria-label={monthDayLabel(c.dateKey)} onClick={() => onSelect(c.dateKey)}>
                {c.day}<span className="rdr-dot" />
              </button>
            )
          })}
        </div>
      </div>

      {daySessions.length === 0 ? (
        <div key={effSelected} className="rdr-card rdr-det m-in-up">
          <div className="rdr-det-head"><b className="ell">{monthDayLabel(effSelected)}</b></div>
          <p className="rdr-muted" style={{ margin: 0 }}>{t('history.day.empty')}</p>
        </div>
      ) : (
        daySessions.map((s, idx) => (
          <DayCard key={`${effSelected}-${s.id}`} s={s} idx={idx} routines={routines} exercises={exercises} onOpen={onOpen} />
        ))
      )}
    </>
  )
}

/** 고른 날의 기록 카드 — 다른 날을 고를 때마다 아래에서 다시 떠오른다 */
function DayCard({ s, idx, routines, exercises, onOpen }: { s: Session; idx: number; routines: Routine[]; exercises: Exercise[]; onOpen: (id: number) => void }) {
  const sm = sessionSummary(s)
  const dk = sessionDateKey(s.date)
  const nameOf = (id: number) => exName(exercises.find((x) => x.id === id)?.name ?? t('history.exercise.fallback'))
  return (
    <div className="rdr-card rdr-det m-in-up" style={delay(idx * 60)}>
      <div className="rdr-det-head">
        <b className="ell">{monthDayLabel(dk)} · {displayTitle(s, routines, exercises)}</b>
        <span className="rdr-det-meta num nw">{s.durationSec != null ? formatElapsed(s.durationSec) : '-'}</span>
      </div>
      {s.entries.map((e, i) => {
        const done = e.sets.filter((x) => x.status !== 'skipped')
        const top = topWeightOf(e.sets)
        const topReps = Math.max(0, ...done.filter((x) => x.weight === top).map((x) => x.reps))
        const value = done.length === 0
          ? t('set.skipped')
          : top > 0
            ? tn('rdr.row.weighted', done.length, { w: kgToDisplay(top), unit: unitLabel(), r: topReps })
            : tn('rdr.row.bw', done.length, { bw: t('common.bodyweight'), r: topReps })
        return (
          <div key={i} className="rdr-row2 m-rise" style={delay(80 + i * 50)}>
            <span className="ell">{nameOf(e.exerciseId)}</span>
            <span className="num nw">{value}</span>
          </div>
        )
      })}
      <div className="rdr-det-foot">
        <span className="rdr-muted num ell">{tn('rdr.day.summary', sm.sets, { vol: `${Math.round(kgToDisplay(sm.volume)).toLocaleString()}${unitLabel()}` })}</span>
        <button type="button" className="rdr-linkbtn m-press" data-tour={idx === 0 ? 'detail-btn' : undefined} onClick={() => s.id != null && onOpen(s.id)}>
          {t('history.detailBtn')}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
    </div>
  )
}

// ───────────────────────── 운동별 ─────────────────────────
function ExerciseTab({ groups, period, onPeriod }: { groups: ExGroup[]; period: Period; onPeriod: (p: Period) => void }) {
  const [q, setQ] = useState('')
  const query = q.trim().toLowerCase()
  const shown = query ? groups.filter((g) => exName(g.name).toLowerCase().includes(query)) : groups
  const pIdx = PERIODS.indexOf(period)
  return (
    <>
      <PeriodPicker period={period} onPeriod={onPeriod} />
      {groups.length === 0 ? <EmptyCard text={t('history.empty.period')} /> : (
        <>
          <div className="rdr-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--slate-400)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" /></svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('history.exerciseSearch.placeholder')} aria-label={t('history.exerciseSearch.placeholder')} />
            {q && (
              <button type="button" className="rdr-iconbtn" aria-label={t('history.exerciseSearch.clear')} onClick={() => setQ('')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            )}
          </div>
          {shown.length === 0 && <EmptyCard text={t('history.empty.search')} />}
          {shown.map((g, i) => {
            const allBw = g.points.every((p) => p.bw)
            const values = g.points.map((p) => (allBw ? p.reps : kgToDisplay(p.weight)))
            const latest = values[values.length - 1] ?? 0
            const deltaCls = g.deltaKind === 'up' ? 'rdr-up' : g.deltaKind === 'down' ? 'rdr-down' : 'rdr-flat'
            return (
              <div key={g.exerciseId} className="m-rise" style={delay(Math.min(i, 8) * 70)}>
                <Link to={`/trend/${g.exerciseId}?p=${pIdx}`} className="rdr-card rdr-ex m-press" aria-label={t('rdr.ex.openAria', { name: exName(g.name) })}>
                  <div className="rdr-ex-text">
                    <b className="ell rdr-ex-name">{exName(g.name)}</b>
                    <span className="num nw rdr-ex-val">{latest}<span className="unit">{allBw ? t('unit.reps') : unitLabel()}</span></span>
                    <span className="ell rdr-ex-sub"><span>{tn('history.recordCountN', g.count)}</span> · <span className={deltaCls}>{g.delta}</span></span>
                  </div>
                  <DrawLine className="rdr-spark" values={values} w={120} h={44} top={6} bottom={38} />
                </Link>
              </div>
            )
          })}
        </>
      )}
    </>
  )
}

// ───────────────────────── 부위 ─────────────────────────
function PartTab({ real, exercises, groups, period, onPeriod }: { real: Session[]; exercises: Exercise[]; groups: PartGroup[]; period: Period; onPeriod: (p: Period) => void }) {
  // 최근 4주 부위별 완료 세트 수 — 가장 적게 한 부위는 호박색(주의)
  const totals = partTotals(real, exercises, new Date(), 28)
  const rows = PARTS.map((p) => ({ p, n: totals[p] ?? 0 })).sort((a, b) => b.n - a.n)
  const max = Math.max(0, ...rows.map((r) => r.n))
  const min = Math.min(...rows.map((r) => r.n))
  return (
    <>
      <div className="rdr-card m-rise" style={{ gap: 14 }}>
        <b className="rdr-card-title nw">{t('rdr.part.title')}</b>
        {max === 0 ? <p className="rdr-muted" style={{ margin: 0 }}>{t('rdr.part.empty')}</p> : (
          <>
            <div className="rdr-parts">
              {rows.map((r, i) => {
                const least = r.n === min && min < max
                return [
                  <span key={`${r.p}l`} className="nw">{t(PART_KEY[r.p])}</span>,
                  <span key={`${r.p}b`} className="rdr-bar"><span className={`m-grow${least ? ' least' : ''}`} style={{ ...delay(350 + i * 70), width: `${(r.n / max) * 100}%` }} /></span>,
                  <span key={`${r.p}n`} className="num nw rdr-part-n">{r.n}</span>,
                ]
              })}
            </div>
            {min < max && <span className="rdr-legend nw"><i aria-hidden />{t('rdr.part.least')}</span>}
          </>
        )}
      </div>

      <div className="rdr-section">{t('rdr.part.byDate')}</div>
      <PeriodPicker period={period} onPeriod={onPeriod} />
      {groups.length === 0 ? <EmptyCard text={t('history.empty.period')} /> : groups.map((g, gi) => (
        <div key={g.muscle} className="rdr-card m-rise" style={delay(Math.min(gi, 6) * 60)}>
          <div style={{ minWidth: 0 }}>
            <b className="rdr-card-title nw">{muscleLabel(g.muscle)}</b>
            <div className="rdr-muted num">{tn('history.part.summary', g.count, { total: Math.round(kgToDisplay(g.total)).toLocaleString(), unit: unitLabel() })}</div>
          </div>
          <span className="rdr-label nw" style={{ fontSize: 12 }}>{t('history.part.dailyVolumeHeader', { unit: unitLabel() })}</span>
          <div className="rdr-vscroll" ref={(el) => { if (el) el.scrollLeft = el.scrollWidth }}>
          <div style={{ minWidth: g.sessions.length > 8 ? g.sessions.length * 58 : undefined }}>
          <div className="rdr-vbars" style={{ height: 110 }}>
            {g.sessions.map((s, i) => (
              <div key={i} className="rdr-vbar">
                <span className="num nw rdr-vbar-v on">{Math.round(kgToDisplay(s.volume)).toLocaleString()}</span>
                <i className="m-growy on" style={{ ...delay(120 + Math.min(i, 12) * 60), height: `${s.barPct * 0.82}%` }} />
              </div>
            ))}
          </div>
          <div className="rdr-vlabels">
            {g.sessions.map((s, i) => (
              <span key={i} className="num nw">{s.dateMini}<small>{tn('unit.setsN', s.sets)}·{tn('unit.repsN', s.reps)}</small></span>
            ))}
          </div>
          </div>
          </div>
        </div>
      ))}
    </>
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
  const fIdx = BODY_FIELDS.findIndex((f) => f.field === field)
  const sel = BODY_FIELDS[fIdx]
  const isPct = field === 'bodyFatPct'
  const rawSeries = buildBodySeries(metrics, field)
  const series = isPct ? rawSeries : rawSeries.map((p) => ({ ...p, value: kgToDisplay(p.value) }))
  const latest = series.length > 0 ? round1(series[series.length - 1].value) : null
  const delta = series.length > 1 ? round1(series[series.length - 1].value - series[0].value) : null
  const shown = useCountUp(latest ?? 0, { enabled: latest != null })

  return (
    <>
      {metrics.length === 0 ? (
        <EmptyCard text={t('history.body.empty')} />
      ) : (
        <>
          <div className="m-rise">
            <SegTabs label={t('rdr.body.metricAria')} height={38} value={fIdx} onChange={(i) => setField(BODY_FIELDS[i].field)} items={BODY_FIELDS.map((f) => f.label)} />
          </div>
          {/* 추이: 지표를 바꾸면 다시 그려진다 */}
          <div key={field} className="rdr-card m-rise" style={{ ...delay(60), gap: 6 }}>
            <span className="rdr-label ell">{tn('rdr.body.cardTitle', series.length, { label: sel.label })}</span>
            {series.length === 0 ? (
              <p className="rdr-muted" style={{ margin: '6px 0' }}>{t('history.body.fieldEmpty', { label: sel.label })}</p>
            ) : (
              <>
                <div className="rdr-bigrow">
                  <span className="num nw rdr-big">{latest != null ? fmtLike(shown, latest) : ''}<span className="unit">{sel.unit}</span></span>
                  {delta != null && (
                    <span className={`nw rdr-delta num ${delta > 0 ? 'rdr-up' : 'rdr-flat'}`}>
                      {t('history.body.deltaPrefix')} {delta > 0 ? `+${delta}` : delta === 0 ? '±0' : delta}{sel.unit}
                    </span>
                  )}
                </div>
                <DrawLine values={series.map((p) => p.value)} w={320} h={80} top={10} bottom={70} dot />
                <div className="rdr-axis num"><span className="nw">{shortMonthDay(series[0].dateKey)}</span><span className="nw">{shortMonthDay(series[series.length - 1].dateKey)}</span></div>
              </>
            )}
          </div>
        </>
      )}

      {/* 입력: 생각날 때 수동 기록(매일 강요 X). 저장마다 한 줄씩 쌓여 변화를 본다. */}
      <div className="rdr-card rdr-body-input m-rise" style={delay(120)}>
        <div className="row">
          <label className="field">{t('body.weight')}({unitLabel()})
            <NumberField decimal value={kgToDisplay(weight)} onChange={(n) => setWeight(displayToKg(n))} ariaLabel={t('body.weight')} />
          </label>
          <label className="field">{t('body.muscle')}({unitLabel()})
            <NumberField decimal value={kgToDisplay(smm)} onChange={(n) => setSmm(displayToKg(n))} ariaLabel={t('body.muscle')} />
          </label>
        </div>
        <label className="field">{t('body.fat')}(%)
          <NumberField decimal value={fat} onChange={setFat} ariaLabel={t('body.fat')} />
        </label>
        <button className="dark block m-press" onClick={() => void record()}>{t('history.body.recordBtn')}</button>
        <p className="rdr-muted" style={{ margin: '0 2px', lineHeight: 1.5 }}>{t('history.body.hint')}</p>
      </div>

      {/* 기록 목록(최신순) */}
      {metrics.length > 0 && (
        <>
          <div className="rdr-section">{t('rdr.body.listTitle')}</div>
          <div className="rdr-card rdr-list m-rise" style={delay(160)}>
            {metrics.map((m, i) => {
              const prev = metrics[i + 1] // 목록은 최신순 → 다음 항목이 더 과거
              const dw = m.weightKg != null && prev?.weightKg != null ? round1(kgToDisplay(m.weightKg) - kgToDisplay(prev.weightKg)) : null
              const parts: string[] = []
              if (m.weightKg != null) parts.push(`${t('body.weight')} ${kgToDisplay(m.weightKg)}${unitLabel()}${dw != null && dw !== 0 ? ` (${dw > 0 ? '+' : ''}${dw})` : ''}`)
              if (m.skeletalMuscleKg != null) parts.push(`${t('history.body.muscleShort')} ${kgToDisplay(m.skeletalMuscleKg)}${unitLabel()}`)
              if (m.bodyFatPct != null) parts.push(`${t('body.fat')} ${m.bodyFatPct}%`)
              return (
                <div className="rdr-list-row" key={m.id}>
                  <span className="num nw">{fmtDate(m.date)}</span>
                  <span className="ell">{parts.join(' · ')}</span>
                  <button type="button" className="rdr-iconbtn m-press" aria-label={t('history.body.deleteRecordAria')} onClick={() => void remove(m.id)}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" /></svg>
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
