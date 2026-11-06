import type { ReactNode } from 'react'
import { FREE_ROUTINE_ID, type BodyMetric, type Exercise, type Session } from '../types'
import { t, tn } from '../i18n'
import { dowLabel, monthDayLabel, localeTag } from '../lib/dateFmt'
import { fmtWeight } from '../lib/weight'
import { EXERCISE_WIDGETS, WIDGETS, HOME_SIZE, type BlueprintItem, type ComposeInput, type ExerciseWidget, type FlowSpec, type HomeLayout, type WidgetType } from './blueprint'
import {
  PARTS, type Part, partOf, weeks, exerciseSeries, personalBests, partTotals, exerciseSetTotals, mainExercises, bodySeries, dayHourGrid, setCount, usualDaysPerWeek,
} from './homeData'
import { Num, Line, VBars, Ring, Rows, WeekDots, Medal, Arrow, LineBody } from './charts'
import { W, CH, ms } from './chartMath'

/**
 * 위젯 카탈로그 — 겉모습은 캔버스 docs/design/redesign-2026-11/canvas/Widget.dc.html(25종 × S·M·L), 숫자는 전부 앱 기록에서.
 * 카드 겉면 = 제목 · 작은 라벨 · 숫자 · 그림까지. AI 문장은 상세보기에만(CardDetail).
 * 홈은 25종을 늘 모두 보여 준다 — 기록이 모자라 못 그리는 위젯은 카드 안 빈 상태(WidgetCard)로.
 * 선은 그려지고(hw-w-draw) 막대는 자라고(hw-w-gy/gx) 점은 튀어나온다(hw-w-pop) — 시작 시각은 카드의 --b 기준.
 */
export interface HomeData {
  /** 기록 DB를 다 읽었나 — 읽기 전엔 카드를 그리지 않는다(기본 배치가 잠깐 비치거나 등장 모션이 빈 화면에서 끝나지 않게) */
  loaded?: boolean
  sessions: Session[]
  exercises: Exercise[]
  body: BodyMetric[]
  now: Date
  exName: (id: number) => string
  routineName: (routineId: number) => string
  /** 카드 상세에서 고른 기간. 홈 카드는 비워 두고 위젯마다 기본 기간으로 그린다 */
  period?: Period
}
export type Period = '3m' | '6m' | 'all' | '4w'
export interface SumCell { v: string; label: string; warn?: boolean }
export interface Sub { text: string; tone?: 'up' | 'accent' | 'dim' }
interface Def {
  title: (it: BlueprintItem, d: HomeData) => string
  /** 제목 오른쪽 작은 라벨(기간·변화) */
  sub?: (it: BlueprintItem, d: HomeData) => Sub | null
  /** 데이터로 그릴 수 있나 — 못 그리면 카드는 그대로 두고 안에 빈 상태를 보인다 */
  ok: (it: BlueprintItem, d: HomeData) => boolean
  body: (it: BlueprintItem, d: HomeData) => ReactNode
  /** 상세 화면 요약 숫자 3칸 */
  summary?: (it: BlueprintItem, d: HomeData) => SumCell[]
}

/** 상세 기간 칩: 추이는 3·6개월·전체, 부위는 최근 4주·3개월. def = 홈 카드와 같은 기간 */
const TREND = { options: ['3m', '6m', 'all'] as Period[], def: '6m' as Period }
const PART_SPAN = { options: ['4w', '3m'] as Period[], def: '4w' as Period }
export const PERIODS: Partial<Record<keyof typeof WIDGETS, { options: Period[]; def: Period }>> = {
  lineEx: TREND, lineMulti: TREND, sparkline: TREND, bodyTrend: { ...TREND, def: 'all' },
  partSets: PART_SPAN, donutParts: PART_SPAN, radarParts: PART_SPAN, rankBars: PART_SPAN,
}
const DAY = 864e5
/** 추이 위젯이 보는 주 수(기본 26주 = 홈 카드) */
export function spanWeeks(d: HomeData): number {
  if (d.period === '3m') return 13
  if (d.period !== 'all') return 26
  const first = d.sessions.reduce((a, s) => (s.date < a ? s.date : a), d.now.toISOString())
  return Math.min(520, Math.max(26, Math.ceil((d.now.getTime() - new Date(first).getTime()) / (7 * DAY)) + 1))
}
const partDays = (d: HomeData, base: number) => (d.period === '3m' ? 91 : base)
export function bodyIn(d: HomeData) {
  const days = d.period === '3m' ? 91 : d.period === '6m' ? 182 : 0
  return days ? d.body.filter((m) => new Date(m.date).getTime() >= d.now.getTime() - days * DAY) : d.body
}
const MINUS = '−'
export const signed = (v: number, unit = 'kg') => `${v >= 0 ? '+' : MINUS}${unit === 'kg' ? fmtWeight(Math.abs(Math.round(v * 10) / 10)) : `${Math.abs(Math.round(v * 10) / 10)}${unit}`}`
const signedInt = (v: number) => (v === 0 ? '±0' : `${v > 0 ? '+' : MINUS}${Math.abs(v)}`)
function partSummary(tot: Partial<Record<Part, number>>): SumCell[] {
  const arr = PARTS.map((p) => [p, tot[p] ?? 0] as const).sort((a, b) => b[1] - a[1]), low = arr[arr.length - 1]
  return [...arr.slice(0, 2).map(([p, v]) => ({ v: String(v), label: t('hw.sum.partSets', { part: partName(p) }) })), { v: String(low[1]), label: t('hw.sum.partSets', { part: partName(low[0]) }), warn: low[1] === 0 }]
}
function trendSummary(v: number[], latestLabel: string): SumCell[] {
  if (!v.length) return []
  const first = v[0], last = v[v.length - 1]
  return [{ v: kg(latestLabel === 'best' ? Math.max(...v) : last), label: t(latestLabel === 'best' ? 'hw.sum.best' : 'hw.sum.latest') }, { v: kg(first), label: t('hw.sum.first') }, { v: signed(last - first), label: t('hw.sum.change') }]
}

const kg = (v: number) => fmtWeight(v)
const wd = (i: number) => dowLabel((i + 1) % 7) // 0=월요일 인덱스 → 요일 라벨
export const partName = (p: Part) => t(`hw.part.${p}` as 'hw.part.chest')
const md = (iso: string) => monthDayLabel(iso.slice(0, 10))
const dotDate = (iso: string) => { const x = new Date(iso); return `${String(x.getMonth() + 1).padStart(2, '0')}.${String(x.getDate()).padStart(2, '0')}` }
const todayIdx = (now: Date) => (now.getDay() + 6) % 7
const upTone = (v: number): Sub['tone'] => (v > 0 ? 'up' : 'dim')

/** 운동 하나를 다루는 위젯이 그릴 수 있는 최소 주 수(lineEx = 추이 4주, beforeAfter = 3개월 전 값) */
const MIN_WEEKS: Record<ExerciseWidget, number> = { lineEx: 4, beforeAfter: 13 }
const exerciseFits = (type: ExerciseWidget, id: number, d: HomeData) =>
  exerciseSeries(d.sessions, id, d.now, type === 'lineEx' ? spanWeeks(d) : undefined).length >= MIN_WEEKS[type]
/** AI가 고른 운동, 없으면 앱 기본값 = 자주 하는 운동 중 그릴 수 있는 첫 운동(없으면 가장 자주 하는 운동) */
export const exerciseOf = (it: BlueprintItem, d: HomeData) => {
  if (it.exerciseId !== undefined) return it.exerciseId
  const main = mainExercises(d.sessions, d.now), type = it.type as ExerciseWidget
  return main.find((id) => exerciseFits(type, id, d)) ?? main[0]
}
/**
 * 흐름도: AI가 쓴 노드, 없으면 앱 기본값 = 최근에 번갈아 한 루틴 순서(자유 운동 제외, 두 개 이상일 때 순환).
 * 최근 20회 중 루틴마다 마지막으로 한 순서 — 다음에 할 루틴이 맨 앞.
 */
export function routineFlow(d: HomeData): FlowSpec | null {
  const recent = [...d.sessions].filter((s) => s.routineId !== FREE_ROUTINE_ID).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20)
  const ids: number[] = []
  for (const s of recent) if (!ids.includes(s.routineId) && ids.length < 5) ids.push(s.routineId)
  if (ids.length < 2) return null
  const label = (id: number) => { const n = [...d.routineName(id)]; return n.length > 10 ? `${n.slice(0, 9).join('')}…` : n.join('') }
  return { nodes: ids.reverse().map(label), cycle: true }
}
const exId = exerciseOf
const flowOf = (it: BlueprintItem, d: HomeData) => it.flow ?? routineFlow(d)
/** 평소 주 횟수(지난 8주 평균, 최소 1) */
// 평소 주 N회 = 첫 운동 이후 주만 평균(main 3fa780d) — 처음 쓰는 사람이 0으로 끌려 내려가지 않게
function usualDays(d: HomeData) { const w = weeks(d.sessions, d.now, 9); return { usual: Math.max(1, usualDaysPerWeek(d.sessions, d.now)), cur: w[8] } }

/** 부위 비중 색(진한 파랑 → 연한 파랑, 마지막은 기타) */
const RAMP = [W.deep, W.mid, W.soft, W.line]
const RADAR_ORDER: Part[] = ['chest', 'back', 'shoulders', 'legs', 'core', 'arms']
const RADAR_LABEL: [number, number][] = [[100, 13], [183, 58], [183, 152], [100, 197], [17, 152], [17, 58]]
const heatColor = (v: number, max: number) => (!v ? W.empty : v / max > 0.66 ? W.deep : v / max > 0.33 ? W.mid : W.soft)

export const WIDGET_DEFS: Record<keyof typeof WIDGETS, Def> = {
  // ── 숫자 ──
  bigNumber: {
    title: () => t('hw.title.bigNumber'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      const [p, c] = weeks(d.sessions, d.now, 2), diff = c.sets - p.soFar.sets
      const perDay = Array.from({ length: 7 }, (_, i) => c.sessions.filter((s) => todayIdx(new Date(s.date)) === i).reduce((a, s) => a + setCount(s), 0))
      return <div className="hw-fill between">
        <Num v={c.sets} unit={t('rdh.w.sets')} fs={it.size === 's' ? 44 : 40} />
        {it.size !== 's' && <VBars vals={perDay} h={46} gap={6} hi={(v) => v > 0} />}
        <span className={`hw-note nw ${upTone(diff)}`}>{t('hw.vsLastSoFar')} {signedInt(diff)}</span>
      </div>
    },
  },
  numberGroup: {
    title: () => t('hw.title.numberGroup'), ok: () => true,
    body: (it, d) => {
      const [, cur] = weeks(d.sessions, d.now, 2), sec = cur.sessions.reduce((a, s) => a + (s.durationSec ?? 0), 0)
      const hm = `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`
      const tiles: [string, ReactNode, string][] = [[t('rdh.w.workouts'), cur.days, t('rdh.unit.times')], [t('rdh.w.sets'), cur.sets, t('rdh.unit.count')],
        sec > 0 ? [t('rdh.w.time'), hm, ''] : [t('hw.volume'), (cur.volume / 1000).toFixed(1), t('rdh.unit.ton')]]
      return <div className="hw-fill" style={{ gap: 14 }}>
        <div className="hw-tiles">{tiles.map(([l, v, u], i) => <div key={l} className="hw-tile hw-w-fade" style={ms(i, 60)}><span className="ell hw-tile-l">{l}</span><Num v={v} unit={u} fs={22} /></div>)}</div>
        {it.size === 'l' && <div className="hw-weekbar">{Array.from({ length: 7 }, (_, i) => <span key={i}><span className={`hw-w-pop${cur.dayIdx.includes(i) ? ' on' : ''}`} style={ms(i)} />{wd(i)}</span>)}</div>}
      </div>
    },
  },
  prBadge: {
    title: () => t('hw.title.prBadge'), ok: (_, d) => personalBests(d.sessions).length > 0,
    body: (it, d) => {
      const p = personalBests(d.sessions).slice(0, it.size === 's' ? 1 : 3)
      return <div className="hw-pr" style={{ gridTemplateColumns: it.size === 's' ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))' }}>{p.map((x, i) => (
        <div key={x.exerciseId} className="hw-pr-col hw-w-fade" style={ms(i, 80)}>
          <Medal style={ms(i, 80)} />
          <span className="ell hw-pr-n">{d.exName(x.exerciseId)}</span>
          <Num v={x.weight} unit="kg" fs={22} />
          <span className="nw hw-pr-d">{md(x.date)}</span>
        </div>
      ))}</div>
    },
  },
  // ── 추이 ──
  lineEx: {
    title: (it, d) => { const id = exId(it, d); return id === undefined ? t('rdh.w.title.lineEx') : d.exName(id) }, ok: (it, d) => { const id = exId(it, d); return id !== undefined && exerciseFits('lineEx', id, d) },
    sub: (it, d) => { const v = exerciseSeries(d.sessions, exId(it, d), d.now, spanWeeks(d)), diff = v[v.length - 1] - v[0]; return { text: `${t('hw.weeksN', { n: spanWeeks(d) })} ${signed(diff)}`, tone: upTone(diff) } },
    summary: (it, d) => trendSummary(exerciseSeries(d.sessions, exId(it, d), d.now, spanWeeks(d)), 'best'),
    body: (it, d) => {
      const v = exerciseSeries(d.sessions, exId(it, d), d.now, spanWeeks(d))
      return <LineBody v={v} size={it.size} color={W.blue} weeks={spanWeeks(d)} />
    },
  },
  lineMulti: {
    title: () => t('hw.title.lineMulti'), ok: (_, d) => mainExercises(d.sessions, d.now).slice(0, 3).filter((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4).length >= 2,
    body: (it, d) => {
      const ids = mainExercises(d.sessions, d.now).filter((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4).slice(0, 3)
      const series = ids.map((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d))), all = series.flat(), lo = Math.min(...all), hi = Math.max(...all)
      const styles: [string, string | undefined][] = [[W.blue, undefined], [W.ink, undefined], [W.slate, '6 5']]
      return <div className="hw-fill" style={{ gap: 8 }}>
        <Line series={series.map((v, i) => ({ vals: v, color: styles[i][0], dash: styles[i][1] }))} h={CH[it.size]} lo={lo} hi={hi} />
        <div className="hw-legend">{ids.map((id, i) => <span key={id} className="nw"><i style={{ background: styles[i][1] ? undefined : styles[i][0], borderTop: styles[i][1] ? `3px dashed ${styles[i][0]}` : undefined, height: styles[i][1] ? 0 : 3 }} />{d.exName(id)}</span>)}</div>
      </div>
    },
  },
  sparkline: {
    title: () => t('hw.title.sparkline'), ok: (_, d) => mainExercises(d.sessions, d.now).some((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4),
    body: (it, d) => {
      const ids = mainExercises(d.sessions, d.now).filter((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4).slice(0, it.size === 'l' ? 5 : 3)
      return <div className="hw-sparks">{ids.map((id, i) => {
        const v = exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).slice(d.period ? 0 : -10)
        return <div key={id} className="hw-spark hw-w-fade" style={ms(i, 60)}>
          <span className="ell">{d.exName(id)}</span>
          <Line series={[{ vals: v }]} h={24} w={90} sw={2.5} fixed />
          <Num v={v[v.length - 1]} unit="kg" fs={15} />
        </div>
      })}</div>
    },
  },
  bodyTrend: {
    title: () => t('hw.title.bodyTrend'), ok: (_, d) => bodySeries(bodyIn(d), 'weightKg').length >= 4,
    sub: (_, d) => { const v = bodySeries(bodyIn(d), 'weightKg'); return { text: `${tn('rdh.w.measures', v.length)} ${signed(v[v.length - 1] - v[0])}`, tone: 'dim' } },
    summary: (_, d) => trendSummary(bodySeries(bodyIn(d), 'weightKg'), 'latest'),
    body: (it, d) => {
      const v = bodySeries(bodyIn(d), 'weightKg'), m = bodySeries(bodyIn(d), 'skeletalMuscleKg')
      return <>
        <LineBody v={v} size={it.size} color={W.ink} />
        {it.size === 'l' && m.length >= 4 && <span className="hw-note dim nw">{t('hw.muscle')} <b className="num">{m[m.length - 1]}kg</b></span>}
      </>
    },
  },
  // ── 운동량 ──
  weeklyVolume: {
    title: () => t('hw.title.weeklyVolume'), ok: (_, d) => weeks(d.sessions, d.now, 8).filter((w) => w.days).length >= 4,
    sub: (_, d) => {
      const [p, c] = weeks(d.sessions, d.now, 2)
      if (!p.soFar.volume) return null
      const pct = Math.round(((c.volume - p.soFar.volume) / p.soFar.volume) * 100)
      return { text: t('rdh.w.vsLastWeek', { d: `${pct >= 0 ? '+' : MINUS}${Math.abs(pct)}%` }), tone: upTone(pct) }
    },
    body: (it, d) => {
      const n = it.size === 's' ? 6 : 8, w = weeks(d.sessions, d.now, n)
      return <div className="hw-fill end" style={{ gap: 6 }}>
        {it.size !== 's' && <Num v={(w[n - 1].volume / 1000).toFixed(1)} unit={t('rdh.unit.ton')} fs={22} />}
        <VBars vals={w.map((x) => x.volume)} h={CH[it.size]} gap={it.size === 's' ? 4 : 8} step={50} />
        {it.size === 'l' && <div className="hw-axis"><span className="nw">{t('rdh.w.weeksAgo', { n: n - 1 })}</span><span className="nw">{t('stats.period.week')}</span></div>}
      </div>
    },
  },
  partSets: {
    title: () => t('hw.title.partSets'), ok: (_, d) => d.sessions.length > 0,
    sub: (it, d) => ({ text: d.period === '3m' ? t('hw.period.3m') : it.size === 'l' ? t('rdh.w.recentWeeks', { n: 4 }) : t('rdh.w.recentDays', { n: 7 }), tone: 'dim' }),
    summary: (it, d) => partSummary(partTotals(d.sessions, d.exercises, d.now, partDays(d, it.size === 'l' ? 28 : 7))),
    body: (it, d) => {
      const tot = partTotals(d.sessions, d.exercises, d.now, partDays(d, it.size === 'l' ? 28 : 7))
      const rows = PARTS.map((p) => [p, tot[p] ?? 0] as const).sort((a, b) => b[1] - a[1]).slice(0, it.size === 's' ? 4 : 6), max = Math.max(1, ...rows.map((r) => r[1]))
      const L = it.size === 'l'
      return <div className="hw-parts" style={{ gap: L ? 14 : 7 }}>{rows.map(([p, v], i) => (
        <div key={p} className="hw-part">
          <span className="nw">{partName(p)}</span>
          <span className="hw-track" style={{ height: L ? 14 : 8 }}><span className="hw-w-gx" style={{ ...ms(i, 70), width: `${(v / max) * 100}%`, background: v < max * 0.34 ? W.amber : W.blue }} /></span>
          <span className="num nw hw-part-n">{v}</span>
        </div>
      ))}</div>
    },
  },
  stackedParts: {
    title: () => t('hw.title.stackedParts'), ok: (_, d) => weeks(d.sessions, d.now, 8).filter((w) => w.days).length >= 4,
    sub: () => ({ text: t('hw.weeksN', { n: 8 }), tone: 'dim' }),
    body: (it, d) => {
      const w = weeks(d.sessions, d.now, 8).filter((x) => x.sets), byId = new Map(d.exercises.map((e) => [e.id, e]))
      const partsOf = (ss: Session[]) => { const o: Partial<Record<Part, number>> = {}; ss.forEach((s) => s.entries.forEach((e) => { const ex = byId.get(e.exerciseId); if (ex) { const n = e.sets.filter((x) => x.status !== 'skipped').length; const p = partOf(ex); o[p] = (o[p] ?? 0) + n } })); return o }
      const per = w.map((x) => partsOf(x.sessions)), total: Partial<Record<Part, number>> = {}
      per.forEach((o) => Object.entries(o).forEach(([k, v]) => { total[k as Part] = (total[k as Part] ?? 0) + (v ?? 0) }))
      const keys = PARTS.filter((p) => total[p]).sort((a, b) => (total[b] ?? 0) - (total[a] ?? 0)).slice(0, 3)
      const sums = per.map((o) => Object.values(o).reduce((a, b) => (a ?? 0) + (b ?? 0), 0) ?? 0), max = Math.max(1, ...sums)
      return <div className="hw-fill" style={{ gap: 8 }}>
        <div className="hw-stack" style={{ height: CH[it.size] }}>{per.map((o, i) => {
          const rest = sums[i] - keys.reduce((a, k) => a + (o[k] ?? 0), 0)
          return <span key={i} className="hw-w-gy" style={{ ...ms(i, 50), height: `${Math.max(6, (sums[i] / max) * 100)}%` }}>
            {keys.map((k, j) => <span key={k} style={{ flex: o[k] ?? 0, background: RAMP[j] }} />)}<span style={{ flex: rest, background: W.line }} />
          </span>
        })}</div>
        <div className="hw-legend">{keys.map((k, j) => <span key={k} className="nw"><i className="sq" style={{ background: RAMP[j] }} />{partName(k)}</span>)}<span className="nw"><i className="sq" style={{ background: W.line }} />{t('hw.etc')}</span></div>
      </div>
    },
  },
  goalRing: {
    title: () => t('hw.title.goalRing'), ok: (_, d) => weeks(d.sessions, d.now, 9).slice(0, 8).filter((w) => w.days).length >= 4,
    sub: (it, d) => (it.size === 's' ? { text: t('hw.usual', { n: usualDays(d).usual }), tone: 'dim' } : null),
    body: (it, d) => {
      const { usual, cur } = usualDays(d), left = Math.max(0, usual - cur.days)
      return <div className="hw-ring-wrap" style={{ gridTemplateColumns: it.size === 's' ? 'minmax(0, 1fr)' : '96px minmax(0, 1fr)' }}>
        <Ring frac={cur.days / usual}><Num v={cur.days} fs={22} /><span className="hw-ring-of num">/{usual}</span></Ring>
        {it.size !== 's' && <div className="hw-ring-txt"><b>{left ? tn('rdh.w.leftThisWeek', left) : t('rdh.w.reachedUsual')}</b><span>{t('rdh.w.usualBySunday', { n: usual })}</span></div>}
      </div>
    },
  },
  // ── 날짜별 현황 ──
  heatGrass: {
    title: () => t('hw.title.heatGrass'), ok: (_, d) => d.sessions.length >= 8,
    sub: (it) => ({ text: t('rdh.w.recentWeeks', { n: it.size === 'l' ? 20 : 12 }), tone: 'dim' }),
    body: (it, d) => {
      const nW = it.size === 'l' ? 20 : 12, w = weeks(d.sessions, d.now, nW)
      const lvl = (ss: Session[]) => { if (!ss.length) return W.empty; const n = ss.reduce((a, s) => a + setCount(s), 0); return n > 13 ? W.deep : n > 9 ? W.mid : W.soft }
      return <div className="hw-fill center" style={{ gap: 8 }}>
        <div className="hw-grass" style={{ height: CH[it.size] }}>{w.map((x, i) => Array.from({ length: 7 }, (_, k) => {
          const day = new Date(x.start); day.setDate(day.getDate() + k)
          const ss = x.sessions.filter((q) => todayIdx(new Date(q.date)) === k)
          return <span key={`${i}-${k}`} className="hw-w-pop" style={{ ...ms(i, 25), background: day > d.now ? 'transparent' : lvl(ss) }} />
        }))}</div>
        <div className="hw-scale"><span className="nw">{t('rdh.w.less')}</span>{[W.empty, W.soft, W.mid, W.deep].map((c) => <i key={c} style={{ background: c }} />)}<span className="nw">{t('rdh.w.more')}</span></div>
      </div>
    },
  },
  weekDots: {
    title: () => t('hw.title.numberGroup'), ok: () => true,
    body: (it, d) => {
      const { usual, cur } = usualDays(d)
      return <div className="hw-fill center" style={{ gap: 10 }}>
        <Num v={cur.days} unit={t('rdh.w.ofTimes', { n: usual })} fs={26} />
        <WeekDots on={cur.dayIdx} today={todayIdx(d.now)} size={it.size === 's' ? 14 : 22} />
      </div>
    },
  },
  miniCalendar: {
    title: () => t('hw.title.miniCalendar'), ok: (_, d) => d.sessions.length > 0,
    sub: (_, d) => ({ text: d.now.toLocaleDateString(localeTag(), { month: 'long' }), tone: 'dim' }),
    body: (it, d) => {
      // 이번 달(월요일 시작) — 제목 "이번 달"과 같은 범위
      const y = d.now.getFullYear(), m = d.now.getMonth(), lead = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate()
      const key = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`
      const done = new Set(d.sessions.map((s) => key(new Date(s.date))))
      const S = it.size === 's'
      return <div className="hw-cal">
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: n }, (_, i) => {
          const x = new Date(y, m, i + 1), on = done.has(key(x)), today = i + 1 === d.now.getDate(), future = x > d.now
          return <span key={i} className={`num hw-w-fade${on ? ' on' : ''}${today && !on ? ' today' : ''}${future ? ' future' : ''}`} style={{ ...ms(i + 1, 12), height: S ? 16 : 22, fontSize: S ? 9.5 : 12 }}>{i + 1}</span>
        })}
      </div>
    },
  },
  dayHourHeat: {
    title: () => t('hw.title.dayHourHeat'), ok: (_, d) => d.sessions.length >= 12,
    sub: () => ({ text: t('hw.period.all'), tone: 'dim' }),
    body: (it, d) => {
      const g = dayHourGrid(d.sessions), max = Math.max(1, ...g.flat())
      return <div className="hw-hour"><span />{[t('hw.morning'), t('hw.noon'), t('hw.evening'), t('hw.night')].map((h) => <span key={h} className="nw h">{h}</span>)}
        {g.map((r, i) => [<span key={`d${i}`} className="nw">{wd(i)}</span>, ...r.map((v, j) => <span key={`${i}-${j}`} className="hw-w-pop c" style={{ ...ms(i + j, 25), height: it.size === 'l' ? 22 : 12, background: heatColor(v, max) }} />)])}
      </div>
    },
  },
  // ── 비중·균형 ──
  donutParts: {
    title: () => t('hw.title.donutParts'), ok: (_, d) => Object.keys(partTotals(d.sessions, d.exercises, d.now, partDays(d, 28))).length >= 2,
    sub: (_, d) => ({ text: d.period === '3m' ? t('hw.period.3m') : t('rdh.w.recentWeeks', { n: 4 }), tone: 'dim' }),
    summary: (_, d) => partSummary(partTotals(d.sessions, d.exercises, d.now, partDays(d, 28))),
    body: (it, d) => {
      const tot = partTotals(d.sessions, d.exercises, d.now, partDays(d, 28)), arr = PARTS.map((p) => [p, tot[p] ?? 0] as const).filter((x) => x[1]).sort((a, b) => b[1] - a[1])
      const top = arr.slice(0, 3), rest = arr.slice(3).reduce((a, x) => a + x[1], 0), vals = [...top.map((x) => x[1]), ...(rest ? [rest] : [])], sum = vals.reduce((a, b) => a + b, 0)
      const pct = vals.map((v) => (v / sum) * 100), name = (i: number) => (i < top.length ? partName(top[i][0]) : t('hw.etc'))
      let acc = 0
      return <div className="hw-ring-wrap" style={{ gridTemplateColumns: it.size === 's' ? 'minmax(0, 1fr)' : '96px minmax(0, 1fr)' }}>
        <svg className="hw-w-pop hw-donut" width="96" height="96" viewBox="0 0 42 42" aria-hidden="true">
          {pct.map((p, i) => { const off = (125 - acc) % 100; acc += p; return <circle key={i} cx="21" cy="21" r="15.9" fill="none" stroke={RAMP[i]} strokeWidth="6" strokeDasharray={`${Math.max(0, p - 0.8)} ${100 - Math.max(0, p - 0.8)}`} strokeDashoffset={off} /> })}
        </svg>
        {it.size !== 's' && <div className="hw-donut-list">{pct.map((p, i) => <span key={i}><i style={{ background: RAMP[i] }} /><span className="ell">{name(i)}</span><b className="num nw">{Math.round(p)}%</b></span>)}</div>}
      </div>
    },
  },
  radarParts: {
    title: () => t('hw.title.radarParts'), ok: (_, d) => d.sessions.length >= 8,
    sub: (_, d) => ({ text: d.period === '3m' ? t('hw.period.3m') : t('rdh.w.recentWeeks', { n: 4 }), tone: 'dim' }),
    summary: (_, d) => partSummary(partTotals(d.sessions, d.exercises, d.now, partDays(d, 28))),
    body: (it, d) => {
      const now = partTotals(d.sessions, d.exercises, d.now, partDays(d, 28)), max = Math.max(1, ...PARTS.map((p) => now[p] ?? 0))
      const pt = (i: number, f: number) => { const a = -Math.PI / 2 + (i * Math.PI) / 3; return `${(100 + Math.cos(a) * 80 * f).toFixed(1)},${(100 + Math.sin(a) * 80 * f).toFixed(1)}` }
      const ring = (f: number) => RADAR_ORDER.map((_, i) => pt(i, f)).join(' ')
      const size = it.size === 'l' ? 220 : 130
      return <div className="hw-fill center" style={{ alignItems: 'center' }}>
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" style={{ overflow: 'visible' }}>
          <g fill="none" stroke={W.grid} strokeWidth="1">{[1, 0.67, 0.33].map((f) => <polygon key={f} points={ring(f)} />)}</g>
          <polygon className="hw-w-pop" style={{ transformOrigin: '100px 100px' }} points={RADAR_ORDER.map((p, i) => pt(i, Math.max(0.06, (now[p] ?? 0) / max))).join(' ')} fill={W.blue} fillOpacity=".18" stroke={W.blue} strokeWidth="2.5" strokeLinejoin="round" />
          <g fontSize={it.size === 's' ? 16 : 13} fontWeight="700" textAnchor="middle" className="hw-radar-t">{RADAR_ORDER.map((p, i) => <text key={p} x={RADAR_LABEL[i][0]} y={RADAR_LABEL[i][1]} className={(now[p] ?? 0) === 0 ? 'warn' : undefined}>{partName(p)}</text>)}</g>
        </svg>
      </div>
    },
  },
  bodyMap: {
    title: () => t('hw.title.bodyMap'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      const tot = partTotals(d.sessions, d.exercises, d.now, 7), rank = PARTS.filter((p) => tot[p]).sort((a, b) => (tot[b] ?? 0) - (tot[a] ?? 0))
      const zero = PARTS.filter((p) => !tot[p])
      // 많이 한 부위일수록 진한 파랑, 이번 주 안 한 부위는 주의(연한 호박) — 아무것도 안 했으면 전부 바탕색
      const f = (p: Part) => { const r = rank.indexOf(p); return r < 0 ? (rank.length ? W.caution : W.empty) : RAMP[Math.min(r, 2)] }
      const list = [...rank, ...zero].slice(0, it.size === 'l' ? 4 : 3)
      return <div className="hw-body-map" style={{ gridTemplateColumns: it.size === 'l' ? '130px minmax(0, 1fr)' : '96px minmax(0, 1fr)' }}>
        <svg className="hw-w-fade" width="100%" height={it.size === 'l' ? CH.l : 96} viewBox="0 0 120 170" aria-hidden="true">
          <circle cx="60" cy="16" r="11" fill={W.grid} />
          <rect x="26" y="32" width="30" height="16" rx="7" fill={f('shoulders')} /><rect x="64" y="32" width="30" height="16" rx="7" fill={f('shoulders')} />
          <rect x="36" y="50" width="22" height="26" rx="6" fill={f('chest')} /><rect x="62" y="50" width="22" height="26" rx="6" fill={f('chest')} />
          <rect x="14" y="50" width="16" height="38" rx="7" fill={f('arms')} /><rect x="90" y="50" width="16" height="38" rx="7" fill={f('arms')} />
          <rect x="42" y="80" width="36" height="28" rx="7" fill={f('core')} />
          <rect x="36" y="112" width="22" height="52" rx="8" fill={f('legs')} /><rect x="62" y="112" width="22" height="52" rx="8" fill={f('legs')} />
        </svg>
        <div className="hw-donut-list" style={{ gap: 7 }}>{list.map((p) => <span key={p}><i style={{ background: f(p) }} /><span className="ell">{partName(p)}</span><b className="nw dim">{tn('unit.setsN', tot[p] ?? 0)}</b></span>)}</div>
      </div>
    },
  },
  // ── 표 ──
  tableRecent: {
    title: () => t('home.recent.title'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      const ss = [...d.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, it.size === 'l' ? 5 : 3)
      return <Rows cols="44px minmax(0, 1fr) auto" rows={ss.map((s) => ({ a: dotDate(s.date), b: d.routineName(s.routineId), c: s.durationSec ? t('rdh.w.minN', { n: Math.round(s.durationSec / 60) }) : tn('unit.setsN', setCount(s)) }))} />
    },
  },
  tablePR: {
    title: () => t('hw.title.tablePR'), ok: (_, d) => personalBests(d.sessions).length >= 3,
    body: (it, d) => {
      const p = [...personalBests(d.sessions)].sort((a, b) => b.weight - a.weight).slice(0, it.size === 'l' ? 5 : 3)
      return <Rows cols="18px minmax(0, 1fr) auto" rows={p.map((x, i) => ({ a: i + 1, b: d.exName(x.exerciseId), c: kg(x.weight) }))} />
    },
  },
  tableWeekCompare: {
    title: () => t('hw.title.tableWeekCompare'), ok: (_, d) => weeks(d.sessions, d.now, 2)[0].days > 0,
    body: (_, d) => {
      const [p, c] = weeks(d.sessions, d.now, 2), a = p.soFar, ton = (v: number) => `${(v / 1000).toFixed(1)}${t('rdh.unit.ton')}`
      const volPct = a.volume ? Math.round(((c.volume - a.volume) / a.volume) * 100) : null
      return <Rows cols="40px minmax(0, 1fr) auto" rows={[
        { a: t('rdh.w.workouts'), b: `${t('rdh.w.timesN', { n: a.days })} → ${t('rdh.w.timesN', { n: c.days })}`, c: signedInt(c.days - a.days), tone: upTone(c.days - a.days) === 'up' ? 'up' : undefined },
        { a: t('rdh.w.sets'), b: `${a.sets} → ${c.sets}`, c: signedInt(c.sets - a.sets), tone: c.sets > a.sets ? 'up' : undefined },
        { a: t('hw.volume'), b: `${ton(a.volume)} → ${ton(c.volume)}`, c: volPct === null ? signed((c.volume - a.volume) / 1000, t('rdh.unit.ton')) : `${volPct >= 0 ? '+' : MINUS}${Math.abs(volPct)}%`, tone: c.volume > a.volume ? 'up' : undefined },
      ]} />
    },
  },
  weightChange: {
    title: () => t('home.weightChange.title'), ok: (_, d) => weightChanges(d).length > 0,
    body: (_, d) => <Rows cols="14px minmax(0, 1fr) auto" rows={weightChanges(d).slice(0, 3).map((x) => ({ a: x.b > x.a ? '▲' : '▼', b: d.exName(x.id), c: signed(x.b - x.a), tone: x.b > x.a ? 'up' : 'dim' }))} />,
  },
  // ── 비교 ──
  beforeAfter: {
    title: (it, d) => { const id = exId(it, d); return it.size === 's' && id !== undefined ? d.exName(id) : t('hw.title.beforeAfter') },
    ok: (it, d) => { const id = exId(it, d); return id !== undefined && exerciseFits('beforeAfter', id, d) },
    body: (it, d) => {
      const S = it.size === 's'
      // 고른 운동(AI·사용자·앱 기본값)이 맨 앞 — M은 그 옆에 자주 하는 운동 하나를 더 보인다
      const first = exId(it, d)
      const ids = S ? [first] : [first, ...mainExercises(d.sessions, d.now).filter((id) => id !== first && exerciseSeries(d.sessions, id, d.now).length >= 13)].slice(0, 2)
      const rows = ids.map((id) => { const v = exerciseSeries(d.sessions, id, d.now); return { id, a: v[v.length - 13], b: v[v.length - 1] } })
      return <div className="hw-fill center" style={{ gap: 8 }}>
        {rows.map((r, i) => (
          <div key={r.id} className="hw-ba hw-w-fade" style={{ ...ms(i, 80), gridTemplateColumns: S ? 'auto 16px auto' : 'minmax(0, 1fr) auto 16px auto' }}>
            {!S && <span className="ell hw-ba-n">{d.exName(r.id)}</span>}
            <span className="hw-ba-a"><Num v={r.a} unit="kg" fs={S ? 22 : 18} /></span><Arrow /><Num v={r.b} unit="kg" fs={S ? 22 : 18} />
          </div>
        ))}
        {S && <span className={`hw-note nw ${upTone(rows[0].b - rows[0].a)}`}>{t('rdh.w.vs3m', { d: signed(rows[0].b - rows[0].a) })}</span>}
      </div>
    },
  },
  rankBars: {
    title: () => t('hw.title.rankBars'), ok: (_, d) => exerciseSetTotals(d.sessions, d.now, partDays(d, 30)).length >= 3,
    sub: (_, d) => ({ text: d.period === '3m' ? t('hw.period.3m') : t('rdh.w.recentDays', { n: 30 }), tone: 'dim' }),
    summary: (_, d) => exerciseSetTotals(d.sessions, d.now, partDays(d, 30)).slice(0, 3).map((x) => ({ v: String(x.sets), label: d.exName(x.exerciseId) })),
    body: (it, d) => {
      const arr = exerciseSetTotals(d.sessions, d.now, partDays(d, 30)).slice(0, it.size === 'l' ? 5 : 3), max = arr[0].sets
      return <div className="hw-rank">{arr.map((x, i) => (
        <div key={x.exerciseId}>
          <span className="num nw hw-rank-k">{i + 1}</span>
          <span className="ell hw-rank-n">{d.exName(x.exerciseId)}</span>
          <span className="hw-track" style={{ height: 10 }}><span className="hw-w-gx" style={{ ...ms(i, 70), width: `${(x.sets / max) * 100}%`, background: W.blue }} /></span>
          <span className="num nw hw-part-n">{x.sets}</span>
        </div>
      ))}</div>
    },
  },
  flow: {
    title: () => t('hw.title.flow'), ok: (it, d) => !!flowOf(it, d),
    sub: (it, d) => ({ text: t(flowOf(it, d)?.cycle ? 'rdh.w.cycle' : 'rdh.w.order'), tone: 'accent' }),
    body: (it, d) => {
      const flow = flowOf(it, d), nodes = flow?.nodes ?? [], n = nodes.length, w = 338, nw = Math.min(96, (w - (n - 1) * 22) / n), h = it.size === 'l' ? 120 : 76, y = h / 2 - 18
      const x = (i: number) => i * ((w - nw) / Math.max(1, n - 1))
      return <div className="hw-fill" style={{ gap: 8 }}>
        <div className="hw-flow hw-w-fade">
          <svg width="100%" viewBox={`0 0 ${w} ${h}`} style={{ maxHeight: it.size === 'l' ? 190 : 80, display: 'block' }} role="img" aria-label={nodes.join(' → ')}>
            <defs><marker id="hwArrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill={W.blue} /></marker></defs>
            {nodes.slice(1).map((_, i) => <line key={i} x1={x(i) + nw} y1={y + 18} x2={x(i + 1) - 3} y2={y + 18} stroke={W.slate} strokeWidth={1.5} markerEnd="url(#hwArrow)" />)}
            {flow?.cycle && n > 1 && <path d={`M${x(n - 1) + nw / 2},${y + 36} V${h - 4} H${nw / 2} V${y + 39}`} fill="none" stroke={W.slate} strokeWidth={1.5} strokeDasharray="4 3" markerEnd="url(#hwArrow)" />}
            {nodes.map((label, i) => <g key={i}><rect x={x(i)} y={y} width={nw} height={36} rx={9} fill={W.tint} stroke={W.tintBorder} /><text x={x(i) + nw / 2} y={y + 22} textAnchor="middle" className="hw-flow-t">{label}</text></g>)}
          </svg>
        </div>
        {it.analysis && <div className="hw-flow-ai"><span className="nw hw-ai-tag">AI</span><span className="ell">{t('rdh.w.flowWhy')}</span></div>}
      </div>
    },
  },
}

export function weightChanges(d: HomeData): { id: number; a: number; b: number }[] {
  const [p, c] = weeks(d.sessions, d.now, 2)
  const top = (ss: Session[], id: number) => Math.max(0, ...ss.flatMap((s) => s.entries.filter((e) => e.exerciseId === id).flatMap((e) => e.sets.filter((x) => x.status !== 'skipped').map((x) => x.weight))))
  const ids = [...new Set(c.sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)))]
  return ids.map((id) => ({ id, a: top(p.sessions, id), b: top(c.sessions, id) })).filter((x) => x.a > 0 && x.b > 0 && x.a !== x.b)
}

/** 기록이 모자라 그림 대신 카드 안에 보일 안내 */
export function emptyText(type: WidgetType): string {
  return type === 'bodyTrend' ? t('rdh.w.emptyBody') : type === 'flow' ? t('rdh.w.emptyFlow') : t('rdh.w.empty')
}

/**
 * AI 홈 요청용 앱 쪽 사실: 지금 그림이 나오는 위젯(순위 근거), 운동 하나를 다루는 위젯이 고를 수 있는 운동(그릴 수 있는 것만), 고정·숨김.
 * flow는 AI가 노드를 직접 쓰므로 순위만 ready로 알린다.
 */
export function composeInput(d: HomeData, exerciseIds: number[], layout: HomeLayout | null): ComposeInput {
  const ready = (Object.keys(WIDGETS) as WidgetType[]).filter((type) => WIDGET_DEFS[type].ok({ type, size: HOME_SIZE[type] }, d))
  const exercises = Object.fromEntries(EXERCISE_WIDGETS.map((type) => [type, exerciseIds.filter((id) => exerciseFits(type, id, d))]))
  // 이 카드가 지금 그릴 수 있는(exerciseIds에 든) 운동만 — 아니면 "그 id를 써라"가 파서 거부와 부딪혀 구성 전체가 실패한다
  const chosen = Object.fromEntries(EXERCISE_WIDGETS.flatMap((type) => { const id = layout?.user?.[type]?.exerciseId; return id !== undefined && exercises[type].includes(id) ? [[type, id]] : [] }))
  return { ready, exercises, pinned: layout?.pinned ?? [], hidden: layout?.hidden ?? [], chosen }
}

/** 카드 상세에서 사용자가 고를 수 있는 운동: 기록이 있고 이 위젯이 그릴 수 있는 운동(자주 한 순) */
export function exerciseChoices(type: ExerciseWidget, d: HomeData): number[] {
  return mainExercises(d.sessions, d.now).filter((id) => exerciseFits(type, id, d))
}
