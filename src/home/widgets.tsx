import type { ReactNode } from 'react'
import type { BodyMetric, Exercise, Session } from '../types'
import { t, tn, getLang } from '../i18n'
import { dowLabel, shortMonthDay } from '../lib/dateFmt'
import { fmtWeight } from '../lib/weight'
import { WIDGETS, type BlueprintItem, type DrawableWidget, type WidgetSize, type WidgetType } from './blueprint'
import {
  PARTS, type Part, partOf, weeks, exerciseSeries, personalBests, partTotals, exerciseSetTotals, mainExercises, bodySeries, dayHourGrid, setCount, mondayOf, usualDaysPerWeek,
} from './homeData'
import { LineChart, Bars, Ring, Donut, Delta, Num, Dots } from './charts'
import { C, PART_RAMP, linePath } from './chartMath'

/**
 * 위젯 카탈로그(목업 docs/design/ai/02-widget-catalog.html을 앱 데이터로 옮김).
 * 카드 겉면 = 제목(고정 문구) · 숫자 · 라벨 · 그림까지. AI 문장은 상세보기에만(HomeGrid가 처리).
 * 차트 규칙: 4점 미만 시계열은 숫자만, 계열 최대 3개(실선·점선 + 끝 라벨), 현재 막대만 accent.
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
  /** 카드 상세에서 고른 기간(목업 03 기간 칩). 홈 카드는 비워 두고 위젯마다 기본 기간으로 그린다 */
  period?: Period
}
export type Period = '3m' | '6m' | 'all' | '4w'
export interface SumCell { v: string; label: string; warn?: boolean }
interface Def {
  title: (it: BlueprintItem, d: HomeData) => string
  /** 데이터로 그릴 수 있나 — 못 그리면 홈에서 조용히 뺀다(스펙 §4.1) */
  ok: (it: BlueprintItem, d: HomeData) => boolean
  body: (it: BlueprintItem, d: HomeData) => ReactNode
  /** 상세 화면 그래프 아래 요약 숫자 3칸(목업 03) */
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
function spanWeeks(d: HomeData): number {
  if (d.period === '3m') return 13
  if (d.period !== 'all') return 26
  const first = d.sessions.reduce((a, s) => (s.date < a ? s.date : a), d.now.toISOString())
  return Math.min(520, Math.max(26, Math.ceil((d.now.getTime() - new Date(first).getTime()) / (7 * DAY)) + 1))
}
const partDays = (d: HomeData, base: number) => (d.period === '3m' ? 91 : base)
function bodyIn(d: HomeData) {
  const days = d.period === '3m' ? 91 : d.period === '6m' ? 182 : 0
  return days ? d.body.filter((m) => new Date(m.date).getTime() >= d.now.getTime() - days * DAY) : d.body
}
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${fmtWeight(Math.abs(Math.round(v * 10) / 10))}`
function partSummary(tot: Partial<Record<Part, number>>): SumCell[] {
  const arr = PARTS.map((p) => [p, tot[p] ?? 0] as const).sort((a, b) => b[1] - a[1]), low = arr[arr.length - 1]
  return [...arr.slice(0, 2).map(([p, v]) => ({ v: String(v), label: t('hw.sum.partSets', { part: partName(p) }) })), { v: String(low[1]), label: t('hw.sum.partSets', { part: partName(low[0]) }), warn: low[1] === 0 }]
}
function trendSummary(v: number[], latestLabel: string): SumCell[] {
  if (!v.length) return []
  const first = v[0], last = v[v.length - 1]
  return [{ v: kg(latestLabel === 'best' ? Math.max(...v) : last), label: t(latestLabel === 'best' ? 'hw.sum.best' : 'hw.sum.latest') }, { v: kg(first), label: t('hw.sum.first') }, { v: signed(last - first), label: t('hw.sum.change') }]
}

const chartWidth = (s: WidgetSize) => (s === 's' ? 150 : 338)
const kg = (v: number) => fmtWeight(v)
const wd = (i: number) => dowLabel((i + 1) % 7) // 0=월요일 인덱스 → 요일 라벨
const partName = (p: Part) => t(`hw.part.${p}` as 'hw.part.chest')
const md = (iso: string) => shortMonthDay(iso.slice(0, 10))
const todayIdx = (now: Date) => (now.getDay() + 6) % 7

const ton = (v: number) => (v >= 10000 ? <>{(v / 1000).toFixed(1)}<span className="u">t</span></> : <>{Math.round(v).toLocaleString('en-US')}<span className="u">kg</span></>)
const exId = (it: BlueprintItem, d: HomeData) => it.exerciseId ?? mainExercises(d.sessions, d.now)[0]

export const WIDGET_DEFS: Record<keyof typeof WIDGETS, Def> = {
  // ── 숫자 ──
  bigNumber: {
    title: () => t('hw.title.bigNumber'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      const w = weeks(d.sessions, d.now, 8), cur = w[7].sets, prev = w[6].soFar.sets
      const head = <><Num v={cur} size="xl" accent /><div className="hw-lab"><Delta cur={cur} prev={prev} /> <span className="hw-sub">{t('hw.vsLastSoFar')}</span></div></>
      return it.size === 's' ? head : <div className="hw-row-end"><div>{head}</div><div className="grow"><Bars vals={w.map((x) => x.sets)} w={200} h={56} /></div></div>
    },
  },
  numberGroup: {
    title: () => t('hw.title.numberGroup'), ok: () => true,
    body: (it, d) => {
      const [prev, cur] = weeks(d.sessions, d.now, 2), has = prev.sessions.length > 0
      const cell = (v: ReactNode, lab: string, delta: number | null, accent?: boolean) => (
        <div className="hw-cell"><Num v={v} accent={accent} /><div className="hw-lab ell">{lab}{delta !== null && <span className="faint"> · {delta >= 0 ? '+' : '−'}{Math.abs(delta)}</span>}</div></div>
      )
      return (
        <>
          <div className="hw-cells">
            {cell(cur.days, t('stats.daysWorked'), has ? cur.days - prev.soFar.days : null)}
            {cell(cur.sets, t('home.week.loggedSets'), has ? cur.sets - prev.soFar.sets : null, true)}
            {it.size === 'l' && cell(ton(cur.volume), t('hw.volume'), null)}
          </div>
          {it.size === 'l' && <Dots on={cur.dayIdx} today={todayIdx(d.now)} />}
        </>
      )
    },
  },
  prBadge: {
    title: () => t('hw.title.prBadge'), ok: (_, d) => personalBests(d.sessions).length > 0,
    body: (it, d) => {
      const p = personalBests(d.sessions)
      if (it.size === 's') return <><div className="hw-lab strong ell">{d.exName(p[0].exerciseId)}</div><Num v={kg(p[0].weight)} /><div className="hw-inline"><span className="hw-pill up">▲ {t('hw.newPr')}</span><span className="hw-sub">{md(p[0].date)}</span></div></>
      return <div className="hw-cols">{p.slice(0, 3).map((x) => <div key={x.exerciseId} className="hw-col"><div className="hw-lab ell">{d.exName(x.exerciseId)}</div><Num v={kg(x.weight)} size="md" /><span className="hw-sub">{md(x.date)}</span></div>)}</div>
    },
  },
  // ── 추이 ──
  lineEx: {
    title: (it, d) => d.exName(exId(it, d)), ok: (it, d) => { const id = exId(it, d); return id !== undefined && exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4 },
    summary: (it, d) => trendSummary(exerciseSeries(d.sessions, exId(it, d), d.now, spanWeeks(d)), 'best'),
    body: (it, d) => {
      const v = exerciseSeries(d.sessions, exId(it, d), d.now, spanWeeks(d)), first = v[0], last = v[v.length - 1]
      if (it.size === 's') return <><Num v={kg(last)} size="md" /><LineChart vals={v} w={150} h={52} /></>
      if (it.size === 'm') return <><div className="hw-inline"><Num v={kg(last)} /><Delta cur={last} prev={first} unit="kg" /></div><LineChart vals={v} w={338} h={62} /></>
      const p = linePath(v, 338, 150, { pad: 10, x1: 28 }), ticks = [Math.ceil(Math.min(...v) / 5) * 5, Math.floor(Math.max(...v) / 5) * 5]
      return <><div className="hw-inline"><Num v={kg(last)} size="xl" /><Delta cur={last} prev={first} unit="kg" /></div><LineChart vals={v} w={338} h={150} pad={10} x1={28} grid dots="all" extra={ticks.map((tk) => <text key={tk} x={338} y={p.y(tk) + 3} textAnchor="end" className="hw-axis">{tk}</text>)} /></>
    },
  },
  lineMulti: {
    title: () => t('hw.title.lineMulti'), ok: (_, d) => mainExercises(d.sessions, d.now).slice(0, 3).filter((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4).length >= 2,
    body: (it, d) => {
      const ids = mainExercises(d.sessions, d.now).filter((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4).slice(0, 3)
      const styles: [string, string | undefined][] = [[C.accent, undefined], [C.ink, '5 4'], [C.slate, '1.5 4']]
      const h = it.size === 'l' ? 160 : 92, all = ids.flatMap((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d))), lo = Math.min(...all) - 5, hi = Math.max(...all) + 5
      return <svg className="hw-chart" viewBox={`0 0 338 ${h}`} style={{ height: h }} aria-hidden="true">{ids.map((id, i) => {
        const v = exerciseSeries(d.sessions, id, d.now, spanWeeks(d)), p = linePath(v, 338, h, { lo, hi, pad: 6, x1: 80 })
        return <g key={id}><path d={p.d} fill="none" stroke={styles[i][0]} strokeWidth={2} strokeDasharray={styles[i][1]} strokeLinecap="round" /><text x={262} y={p.y(v[v.length - 1]) + 4} className="hw-lbl-ko">{d.exName(id).slice(0, 7)} <tspan className="hw-lbl">{v[v.length - 1]}</tspan></text></g>
      })}</svg>
    },
  },
  sparkline: {
    title: () => t('hw.title.sparkline'), ok: (_, d) => mainExercises(d.sessions, d.now).some((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4),
    body: (it, d) => {
      const ids = mainExercises(d.sessions, d.now).filter((id) => exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).length >= 4).slice(0, it.size === 'l' ? 5 : 3)
      return <div className="hw-list">{ids.map((id) => { const v = exerciseSeries(d.sessions, id, d.now, spanWeeks(d)).slice(d.period ? 0 : -10); return <div key={id} className="hw-listrow"><b className="ell">{d.exName(id)}</b><div style={{ width: 92 }}><LineChart vals={v} w={92} h={24} area={false} sw={1.8} pad={3} /></div><span className="hw-val">{kg(v[v.length - 1])}</span></div> })}</div>
    },
  },
  bodyTrend: {
    title: () => t('hw.title.bodyTrend'), ok: (_, d) => bodySeries(bodyIn(d), 'weightKg').length >= 4,
    summary: (_, d) => trendSummary(bodySeries(bodyIn(d), 'weightKg'), 'latest'),
    body: (it, d) => {
      const v = bodySeries(bodyIn(d), 'weightKg'), last = v[v.length - 1], head = <div className="hw-inline"><Num v={last} unit="kg" size={it.size === 's' ? 'md' : 'lg'} /><Delta cur={last} prev={v[0]} unit="kg" /></div>
      if (it.size !== 'l') return <>{head}<LineChart vals={v} w={chartWidth(it.size)} h={it.size === 's' ? 44 : 60} /></>
      const m = bodySeries(bodyIn(d), 'skeletalMuscleKg')
      return <>{head}<LineChart vals={v} w={338} h={130} pad={12} x1={60} />{m.length >= 4 && <div className="hw-sub">{t('hw.muscle')} <b className="hw-lbl-plain">{m[m.length - 1]}kg</b></div>}</>
    },
  },
  // ── 운동량 ──
  weeklyVolume: {
    title: () => t('hw.title.weeklyVolume'), ok: (_, d) => weeks(d.sessions, d.now, 8).filter((w) => w.days).length >= 4,
    body: (it, d) => {
      const n = it.size === 's' ? 6 : it.size === 'm' ? 8 : 12, w = weeks(d.sessions, d.now, n), cur = w[n - 1].volume
      const labels = it.size === 's' ? undefined : w.map((x, i) => (i === n - 1 ? t('stats.period.week') : i % 3 === (n - 1) % 3 ? md(x.start.toISOString()) : ''))
      return <><div className="hw-inline"><Num v={(cur / 1000).toFixed(1)} unit="t" size={it.size === 's' ? 'md' : 'lg'} />{it.size !== 's' && <Delta cur={cur / 1000} prev={w[n - 2].soFar.volume / 1000} unit="t" />}</div><Bars vals={w.map((x) => x.volume)} w={chartWidth(it.size)} h={it.size === 'l' ? 120 : 56} labels={labels} koLabels /></>
    },
  },
  partSets: {
    title: () => t('hw.title.partSets'), ok: (_, d) => d.sessions.length > 0,
    summary: (it, d) => partSummary(partTotals(d.sessions, d.exercises, d.now, partDays(d, it.size === 'l' ? 28 : 7))),
    body: (it, d) => {
      const tot = partTotals(d.sessions, d.exercises, d.now, partDays(d, it.size === 'l' ? 28 : 7))
      const rows = PARTS.map((p) => [p, tot[p] ?? 0] as const).sort((a, b) => b[1] - a[1]).slice(0, it.size === 's' ? 3 : 6), max = Math.max(1, ...rows.map((r) => r[1]))
      return <div className="hw-bars">{rows.map(([p, v]) => <div key={p} className="hw-barrow"><span className="name ell">{partName(p)}</span><span className="track"><span style={{ width: `${(v / max) * 100}%`, background: v === max ? C.accent : C.soft }} /></span><span className={`n${v ? '' : ' zero'}`}>{v}</span></div>)}</div>
    },
  },
  stackedParts: {
    title: () => t('hw.title.stackedParts'), ok: (_, d) => weeks(d.sessions, d.now, 8).filter((w) => w.days).length >= 4,
    body: (it, d) => {
      const w = weeks(d.sessions, d.now, 8).filter((x) => x.sets), byId = new Map(d.exercises.map((e) => [e.id, e]))
      const partsOf = (ss: Session[]) => { const o: Partial<Record<Part, number>> = {}; ss.forEach((s) => s.entries.forEach((e) => { const ex = byId.get(e.exerciseId); if (ex) { const n = e.sets.filter((x) => x.status !== 'skipped').length; const p = partOf(ex); o[p] = (o[p] ?? 0) + n } })); return o }
      const per = w.map((x) => partsOf(x.sessions)), total: Partial<Record<Part, number>> = {}
      per.forEach((o) => Object.entries(o).forEach(([k, v]) => { total[k as Part] = (total[k as Part] ?? 0) + (v ?? 0) }))
      const keys = PARTS.filter((p) => total[p]).sort((a, b) => (total[b] ?? 0) - (total[a] ?? 0)).slice(0, 3)
      const h = it.size === 'l' ? 140 : 76, gap = 7, n = w.length, bw = (338 - 62 - gap * (n - 1)) / n
      const fr = (o: Partial<Record<Part, number>>) => { const s = Object.values(o).reduce((a, b) => (a ?? 0) + (b ?? 0), 0) || 1; const arr = keys.map((k) => (o[k] ?? 0) / s); arr.push(1 - arr.reduce((a, b) => a + b, 0)); return arr }
      const lastFr = fr(per[n - 1]); let acc = 0
      return <svg className="hw-chart" viewBox={`0 0 338 ${h}`} style={{ height: h }} aria-hidden="true">
        {per.map((o, i) => { let y = 0; return fr(o).map((f, j) => { const r = <rect key={`${i}-${j}`} x={i * (bw + gap)} y={y} width={bw} height={Math.max(0, h * f - 2)} rx={3} fill={j < 3 ? PART_RAMP[j] : '#e3e8ef'} />; y += h * f; return r }) })}
        {lastFr.map((f, j) => { const y = acc; acc += h * f; return h * f > 11 ? <text key={j} x={282} y={y + (h * f) / 2 + 3.5} className="hw-lbl-ko">{j < 3 ? partName(keys[j]) : t('hw.etc')}</text> : null })}
      </svg>
    },
  },
  goalRing: {
    title: () => t('hw.title.goalRing'), ok: (_, d) => weeks(d.sessions, d.now, 9).slice(0, 8).filter((w) => w.days).length >= 4,
    body: (it, d) => {
      const w = weeks(d.sessions, d.now, 9), usual = Math.max(1, usualDaysPerWeek(d.sessions, d.now)), cur = w[8].days
      const label = <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="hw-ringtext">{cur}<tspan className="hw-ringsub">/{usual}</tspan></text>
      if (it.size === 's') return <div className="hw-center"><Ring frac={cur / usual} size={84} sw={9}>{label}</Ring><div className="hw-sub">{t('hw.usual', { n: usual })}</div></div>
      return <div className="hw-inline gap"><Ring frac={cur / usual} size={92} sw={10}>{label}</Ring><div className="grow"><div className="hw-lab">{t('hw.usual', { n: usual })}</div><Dots on={w[8].dayIdx} small /></div></div>
    },
  },
  // ── 날짜별 현황 ──
  heatGrass: {
    title: () => t('hw.title.heatGrass'), ok: (_, d) => d.sessions.length >= 8,
    body: (it, d) => {
      const nW = it.size === 'l' ? 26 : 20, w = weeks(d.sessions, d.now, nW), cell = it.size === 'l' ? 10.6 : 13.2, g = 2.4, H = 7 * (cell + g), Wd = nW * (cell + g)
      const lvl = (s?: Session) => (!s ? C.empty : setCount(s) > 13 ? C.accent : setCount(s) > 9 ? C.mid : C.soft)
      const total = w.reduce((a, x) => a + x.sessions.length, 0)
      return <>
        {it.size === 'l' && <div className="hw-inline gap"><div><Num v={total} /><div className="hw-lab">{t('hw.weeksN', { n: nW })}</div></div><div><Num v={(total / nW).toFixed(1)} /><div className="hw-lab">{t('hw.perWeek')}</div></div></div>}
        <svg className="hw-chart" viewBox={`0 0 ${Wd} ${H + 14}`} aria-hidden="true">
          {w.map((x, i) => Array.from({ length: 7 }, (_, k) => { const day = new Date(x.start); day.setDate(day.getDate() + k); if (day > d.now) return null; const s = x.sessions.find((q) => (new Date(q.date).getDay() + 6) % 7 === k); return <rect key={`${i}-${k}`} x={i * (cell + g)} y={k * (cell + g)} width={cell} height={cell} rx={2.6} fill={lvl(s)} /> }))}
          {w.map((x, i) => (x.start.getDate() <= 7 ? <text key={i} x={i * (cell + g)} y={H + 11} className="hw-axis">{x.start.getMonth() + 1}{getLang() === 'ko' ? '월' /* i18n-ok: 축 단위 */ : ''}</text> : null))}
        </svg>
      </>
    },
  },
  weekDots: {
    title: () => t('hw.title.numberGroup'), ok: () => true,
    body: (it, d) => { const w = weeks(d.sessions, d.now, 1)[0]; return <><Num v={w.days} unit={t('hw.daysUnit')} size={it.size === 's' ? 'md' : 'lg'} /><Dots on={w.dayIdx} today={todayIdx(d.now)} small={it.size === 's'} /></> },
  },
  miniCalendar: {
    title: () => t('hw.title.miniCalendar'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      // 최근 4주(월~일) 달력 — 월초에도 비어 보이지 않게
      const start = mondayOf(d.now); start.setDate(start.getDate() - 21)
      const done = new Set(d.sessions.map((s) => s.date.slice(0, 10)))
      const cells = Array.from({ length: 28 }, (_, i) => { const x = new Date(start); x.setDate(x.getDate() + i); return x })
      const key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
      return <div className={`hw-cal ${it.size}`}>{Array.from({ length: 7 }, (_, i) => <span key={`h${i}`} className="h">{wd(i)}</span>)}{cells.map((x) => {
        const on = done.has(key(x)), today = key(x) === key(d.now), future = x > d.now, other = x.getMonth() !== d.now.getMonth()
        return <span key={key(x)} className={`d${on ? ' on' : ''}${on && other ? ' dim' : ''}${today ? ' today' : ''}${future ? ' future' : ''}`}>{x.getDate()}</span>
      })}</div>
    },
  },
  dayHourHeat: {
    title: () => t('hw.title.dayHourHeat'), ok: (_, d) => d.sessions.length >= 12,
    body: (it, d) => {
      const g = dayHourGrid(d.sessions), max = Math.max(1, ...g.flat()), col = (v: number) => (!v ? C.empty : v / max > 0.66 ? C.accent : v / max > 0.33 ? C.mid : C.soft)
      return <div className="hw-heat"><span />{[t('hw.morning'), t('hw.noon'), t('hw.evening'), t('hw.night')].map((h) => <span key={h} className="h">{h}</span>)}{g.map((r, i) => [<span key={`d${i}`} className="h">{wd(i)}</span>, ...r.map((v, j) => <span key={`${i}-${j}`} className="c" style={{ height: it.size === 'l' ? 22 : 13, background: col(v) }} />)])}</div>
    },
  },
  // ── 비중·균형 ──
  donutParts: {
    title: () => t('hw.title.donutParts'), ok: (_, d) => Object.keys(partTotals(d.sessions, d.exercises, d.now, partDays(d, 28))).length >= 2,
    summary: (_, d) => partSummary(partTotals(d.sessions, d.exercises, d.now, partDays(d, 28))),
    body: (it, d) => {
      const tot = partTotals(d.sessions, d.exercises, d.now, partDays(d, 28)), arr = PARTS.map((p) => [p, tot[p] ?? 0] as const).filter((x) => x[1]).sort((a, b) => b[1] - a[1])
      const top = arr.slice(0, 4), rest = arr.slice(4).reduce((a, x) => a + x[1], 0), vals = [...top.map((x) => x[1]), ...(rest ? [rest] : [])], sum = vals.reduce((a, b) => a + b, 0)
      const name = (i: number) => (i < top.length ? partName(top[i][0]) : t('hw.etc'))
      const center = <><text x="50%" y="46%" textAnchor="middle" className="hw-donut-lab">{name(0)}</text><text x="50%" y="66%" textAnchor="middle" className="hw-donut-num">{Math.round((vals[0] / sum) * 100)}%</text></>
      if (it.size === 's') return <div className="hw-center"><Donut parts={vals} size={96} sw={13}>{center}</Donut></div>
      return <div className="hw-inline gap"><Donut parts={vals} size={104} sw={14}>{center}</Donut><div className="hw-legend grow">{vals.map((v, i) => <div key={i}><i style={{ background: PART_RAMP[i] }} /><span className="grow">{name(i)}</span><b>{Math.round((v / sum) * 100)}%</b></div>)}</div></div>
    },
  },
  radarParts: {
    title: () => t('hw.title.radarParts'), ok: (_, d) => d.sessions.length >= 8,
    summary: (_, d) => partSummary(partTotals(d.sessions, d.exercises, d.now, partDays(d, 28))),
    body: (it, d) => {
      const span = partDays(d, 28), now = partTotals(d.sessions, d.exercises, d.now, span), two = partTotals(d.sessions, d.exercises, d.now, span * 2)
      const prev = Object.fromEntries(PARTS.map((p) => [p, (two[p] ?? 0) - (now[p] ?? 0)])) as Record<Part, number>
      const max = Math.max(1, ...PARTS.map((p) => Math.max(now[p] ?? 0, prev[p])))
      const size = it.size === 's' ? 110 : it.size === 'm' ? 120 : 190, c = size / 2, R = c - (it.size === 's' ? 14 : 22)
      const pt = (i: number, f: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 6; return [c + Math.cos(a) * R * f, c + Math.sin(a) * R * f] }
      const poly = (vals: number[]) => vals.map((v, i) => pt(i, Math.max(0.06, v / max)).map((x) => x.toFixed(1)).join(',')).join(' ')
      return <>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="hw-radar" aria-hidden="true">
          {[0.33, 0.66, 1].map((f) => <polygon key={f} points={PARTS.map((_, i) => pt(i, f).join(',')).join(' ')} fill="none" stroke="var(--border)" />)}
          <polygon points={poly(PARTS.map((p) => prev[p]))} fill="none" stroke={C.slate} strokeDasharray="3 3" strokeWidth={1.5} />
          <polygon points={poly(PARTS.map((p) => now[p] ?? 0))} fill="rgba(37,99,235,.14)" stroke={C.accent} strokeWidth={2} strokeLinejoin="round" />
          {it.size !== 's' && PARTS.map((p, i) => { const [x, y] = pt(i, 1.2); return <text key={p} x={x} y={y + 3.5} textAnchor="middle" className={`hw-axis-ko${(now[p] ?? 0) === 0 ? ' warn' : ''}`}>{partName(p)}</text> })}
        </svg>
        {it.size !== 's' && <div className="hw-legend-row"><span><i className="solid" />{t(d.period === '3m' ? 'hw.recent3m' : 'hw.thisMonth')}</span><span><i className="dash" />{t(d.period === '3m' ? 'hw.prev3m' : 'hw.lastMonth')}</span></div>}
      </>
    },
  },
  bodyMap: {
    title: () => t('hw.title.bodyMap'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      const tot = partTotals(d.sessions, d.exercises, d.now, 7), rank = PARTS.filter((p) => tot[p]).sort((a, b) => (tot[b] ?? 0) - (tot[a] ?? 0))
      // 가장 많이 한 1~2부위만 진하게, 나머지 한 부위는 옅게, 안 한 부위는 바탕색(얼굴·근육 결 없는 추상 판 조각)
      const f = (p: Part) => { const r = rank.indexOf(p); return r < 0 ? '#e8edf4' : r < 2 ? C.accent : C.soft }
      const sc = it.size === 'l' ? 1.45 : 0.92
      const fig = (front: boolean) => (
        <svg width={80 * sc} height={130 * sc} viewBox="0 0 80 130" aria-hidden="true"><g stroke="#fff" strokeWidth={2}>
          <circle cx={40} cy={12} r={8.5} fill="none" stroke="#d5dde8" strokeWidth={1.6} />
          <rect x={26} y={24} width={28} height={9} rx={4} fill={f(front ? 'shoulders' : 'back')} />
          <rect x={15} y={25} width={12} height={13} rx={6} fill={f('shoulders')} /><rect x={53} y={25} width={12} height={13} rx={6} fill={f('shoulders')} />
          {front ? <><rect x={27} y={33} width={13} height={16} rx={5} fill={f('chest')} /><rect x={40} y={33} width={13} height={16} rx={5} fill={f('chest')} /><rect x={30} y={49} width={20} height={21} rx={5} fill={f('core')} /></>
            : <><rect x={26} y={33} width={28} height={22} rx={6} fill={f('back')} /><rect x={29} y={55} width={22} height={15} rx={5} fill={f('back')} /></>}
          <rect x={13} y={38} width={11} height={22} rx={5.5} fill={f('arms')} /><rect x={56} y={38} width={11} height={22} rx={5.5} fill={f('arms')} />
          <rect x={27} y={70} width={12.5} height={30} rx={6} fill={f('legs')} /><rect x={40.5} y={70} width={12.5} height={30} rx={6} fill={f('legs')} />
          <rect x={28} y={101} width={11} height={26} rx={5.5} fill={f('legs')} /><rect x={41} y={101} width={11} height={26} rx={5.5} fill={f('legs')} />
        </g></svg>
      )
      return <div className="hw-inline gap center">
        <div className="hw-fig">{fig(true)}<span className="hw-sub">{t('hw.front')}</span></div>
        <div className="hw-fig">{fig(false)}<span className="hw-sub">{t('hw.back')}</span></div>
        {it.size === 'm' && <div className="hw-legend grow">{rank.slice(0, 4).map((p) => <div key={p}><span className="grow">{partName(p)}</span><b>{tn('unit.setsN', tot[p] ?? 0)}</b></div>)}{!tot.core && <div className="warn"><span className="grow">{partName('core')}</span><b>0</b></div>}</div>}
      </div>
    },
  },
  // ── 표 ──
  tableRecent: {
    title: () => t('home.recent.title'), ok: (_, d) => d.sessions.length > 0,
    body: (it, d) => {
      const ss = [...d.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, it.size === 'l' ? 3 : 2)
      return <div className="hw-list">{ss.map((s) => { const dt = new Date(s.date); return <div key={s.id ?? s.date} className="hw-listrow recent"><span className="d"><b>{dt.getDate()}</b><span>{dowLabel(dt.getDay())}</span></span><span className="grow ell-col"><b className="ell">{d.routineName(s.routineId)}</b><span>{tn('workout.start.exerciseCount', s.entries.length)} · {tn('unit.setsN', setCount(s))}</span></span></div> })}</div>
    },
  },
  tablePR: {
    title: () => t('hw.title.tablePR'), ok: (_, d) => personalBests(d.sessions).length >= 3,
    body: (it, d) => {
      const p = [...personalBests(d.sessions)].sort((a, b) => b.weight - a.weight).slice(0, it.size === 'l' ? 6 : 3)
      return <table className="hw-table"><thead><tr><th>{t('hw.exercise')}</th><th className="n">{t('hw.best')}</th><th className="n">{t('hw.date')}</th></tr></thead><tbody>{p.map((x) => <tr key={x.exerciseId}><td className="ell">{d.exName(x.exerciseId)}</td><td className="n">{kg(x.weight)}</td><td className="n dim">{md(x.date)}</td></tr>)}</tbody></table>
    },
  },
  tableWeekCompare: {
    title: () => t('hw.title.tableWeekCompare'), ok: (_, d) => weeks(d.sessions, d.now, 2)[0].days > 0,
    body: (_, d) => {
      const [p, c] = weeks(d.sessions, d.now, 2), a = p.soFar
      const rows: [string, number, number, string][] = [[t('stats.daysWorked'), a.days, c.days, ''], [t('home.week.loggedSets'), a.sets, c.sets, ''], [t('hw.volume'), Math.round(a.volume / 100) / 10, Math.round(c.volume / 100) / 10, 't']]
      return <table className="hw-table"><thead><tr><th /><th className="n">{t('hw.lastWeekSoFar')}</th><th className="n">{t('stats.period.week')}</th><th className="n">{t('hw.change')}</th></tr></thead><tbody>{rows.map(([k, x, y, u]) => <tr key={k}><td className="dim">{k}</td><td className="n dim">{x}{u}</td><td className="n">{y}{u}</td><td className="n"><Delta cur={y} prev={x} unit={u} /></td></tr>)}</tbody></table>
    },
  },
  weightChange: {
    title: () => t('home.weightChange.title'), ok: (_, d) => weightChanges(d).length > 0,
    body: (_, d) => <div className="hw-list tight">{weightChanges(d).slice(0, 3).map((x) => <div key={x.id} className="hw-listrow"><b className="ell grow">{d.exName(x.id)}</b><span className="hw-val">{kg(x.a)} → <b>{kg(x.b)}</b></span></div>)}</div>,
  },
  // ── 비교 ──
  beforeAfter: {
    title: (it, d) => (it.size === 's' ? d.exName(exId(it, d)) : t('hw.title.beforeAfter')),
    ok: (it, d) => { const id = exId(it, d); return id !== undefined && exerciseSeries(d.sessions, id, d.now).length >= 13 },
    body: (it, d) => {
      const ids = it.size === 's' ? [exId(it, d)] : mainExercises(d.sessions, d.now).filter((id) => exerciseSeries(d.sessions, id, d.now).length >= 13).slice(0, 3)
      const rows = ids.map((id) => { const v = exerciseSeries(d.sessions, id, d.now); return { id, a: v[v.length - 13], b: v[v.length - 1] } }), max = Math.max(...rows.map((r) => r.b))
      if (it.size === 's') { const r = rows[0]; return <div className="hw-ba">{([[r.a, t('hw.monthsAgo3'), C.soft], [r.b, t('hw.now'), C.accent]] as const).map(([v, lab, col]) => <div key={lab}><span className="hw-num md">{kg(v)}</span><i style={{ height: (v / max) * 52, background: col }} /><span className="hw-sub">{lab}</span></div>)}</div> }
      return <div className="hw-bars">{rows.map((r) => <div key={r.id} className="hw-barrow wide"><span className="name ell">{d.exName(r.id)}</span><span className="track ba"><span style={{ width: `${(r.b / max) * 78}%`, background: 'var(--accent-tint)' }} /><span className="inner" style={{ width: `${(r.a / max) * 78}%` }} /><em style={{ left: `calc(${(r.b / max) * 78}% + 6px)` }}><span className="dim">{r.a} →</span> {r.b}</em></span></div>)}</div>
    },
  },
  rankBars: {
    title: () => t('hw.title.rankBars'), ok: (_, d) => exerciseSetTotals(d.sessions, d.now, partDays(d, 30)).length >= 3,
    summary: (_, d) => exerciseSetTotals(d.sessions, d.now, partDays(d, 30)).slice(0, 3).map((x) => ({ v: String(x.sets), label: d.exName(x.exerciseId) })),
    body: (it, d) => {
      const arr = exerciseSetTotals(d.sessions, d.now, partDays(d, 30)).slice(0, it.size === 'l' ? 6 : 3), max = arr[0].sets
      return <div className="hw-rank">{arr.map((x, i) => <div key={x.exerciseId}><span className={`r${i ? '' : ' first'}`}>{i + 1}</span><span className="track"><span style={{ width: `${(x.sets / max) * 100}%`, background: i ? 'var(--accent-tint)' : 'rgba(37,99,235,.16)' }} /><b className="ell">{d.exName(x.exerciseId)}</b></span><span className="n">{x.sets}</span></div>)}</div>
    },
  },
  flow: {
    title: () => t('hw.title.flow'), ok: (it) => !!it.flow,
    body: (it) => {
      const nodes = it.flow?.nodes ?? [], n = nodes.length, w = 338, nw = Math.min(96, (w - (n - 1) * 22) / n), h = it.size === 'l' ? 120 : 76, y = h / 2 - 18
      const x = (i: number) => i * ((w - nw) / Math.max(1, n - 1))
      return <svg className="hw-chart" viewBox={`0 0 ${w} ${h}`} style={{ height: h }} role="img" aria-label={nodes.join(' → ')}>
        <defs><marker id="hwArrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill={C.accent} /></marker></defs>
        {nodes.slice(1).map((_, i) => <line key={i} x1={x(i) + nw} y1={y + 18} x2={x(i + 1) - 3} y2={y + 18} stroke={C.slate} strokeWidth={1.5} markerEnd="url(#hwArrow)" />)}
        {it.flow?.cycle && n > 1 && <path d={`M${x(n - 1) + nw / 2},${y + 36} V${h - 4} H${nw / 2} V${y + 39}`} fill="none" stroke={C.slate} strokeWidth={1.5} strokeDasharray="4 3" markerEnd="url(#hwArrow)" />}
        {nodes.map((label, i) => <g key={i}><rect x={x(i)} y={y} width={nw} height={36} rx={9} fill="var(--accent-tint)" stroke="var(--accent-tint-border)" /><text x={x(i) + nw / 2} y={y + 22} textAnchor="middle" className="hw-flow-text">{label}</text></g>)}
      </svg>
    },
  },
}


function weightChanges(d: HomeData): { id: number; a: number; b: number }[] {
  const [p, c] = weeks(d.sessions, d.now, 2)
  const top = (ss: Session[], id: number) => Math.max(0, ...ss.flatMap((s) => s.entries.filter((e) => e.exerciseId === id).flatMap((e) => e.sets.filter((x) => x.status !== 'skipped').map((x) => x.weight))))
  const ids = [...new Set(c.sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)))]
  return ids.map((id) => ({ id, a: top(p.sessions, id), b: top(c.sessions, id) })).filter((x) => x.a > 0 && x.b > 0 && x.a !== x.b)
}

/** 홈에 실제로 그릴 항목만 — 카탈로그 밖·지원하지 않는 크기·데이터 부족 위젯은 뺀다 */
export function renderable(items: BlueprintItem[], d: HomeData): BlueprintItem[] {
  return items.filter((it) => it.type in WIDGET_DEFS && (WIDGETS[it.type] as readonly WidgetSize[]).includes(it.size) && WIDGET_DEFS[it.type].ok(it, d))
}

/**
 * AI 홈 요청용 "지금 그릴 수 있는 위젯" — 모델이 못 그리는 카드를 골라 홈이 기본 배치로 돌아가지 않게.
 * 운동 하나를 다루는 위젯(lineEx·beforeAfter)은 그릴 수 있는 운동 id까지, flow는 그림을 AI가 직접 쓰므로 늘 가능.
 */
export function drawableWidgets(d: HomeData, exerciseIds: number[]): DrawableWidget[] {
  return (Object.keys(WIDGETS) as WidgetType[]).flatMap((type): DrawableWidget[] => {
    const size = WIDGETS[type][0]
    if (type === 'flow') return [{ type }]
    if (type === 'lineEx' || type === 'beforeAfter') {
      const ids = exerciseIds.filter((exerciseId) => WIDGET_DEFS[type].ok({ type, size, exerciseId }, d))
      return ids.length ? [{ type, exerciseIds: ids }] : []
    }
    return WIDGET_DEFS[type].ok({ type, size }, d) ? [{ type }] : []
  })
}
