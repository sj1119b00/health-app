import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { t, tn, type MsgKey } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { dowLabel, monthDayLabel } from '../lib/dateFmt'
import { fmtWeight } from '../lib/weight'
import { partTotals, PARTS, type Part } from '../home/homeData'
import { WIDGET_DEFS, partName, type HomeData } from '../home/widgets'
import { WidgetCard } from '../home/WidgetCard'
import { BodyFigure } from '../home/BodyFigure'
import { W } from '../home/chartMath'
import { formatFact } from './format'
import { KNOWLEDGE } from './knowledge'
import { tableRowFacts } from './parse'
import { BLOCK_FROM } from './pacing'
import { routineMinutes } from './labels'
import type { BarsB, ChatBlock, Fact, FactPack, FlowB, KnowledgeB, LineB, Rich, StatB, TableB, WeekPlanB, BodyMapB, WidgetB } from './types'
import type { Routine } from '../types'

/** 블록 렌더러에 필요한 것: 이 답의 사실(토큰 값)·홈 데이터(위젯·몸 지도)·지금 루틴·대화 동작 */
export interface BlockCtx {
  pack: FactPack
  data: HomeData
  routines: Routine[]
  busy: boolean
  send: (q: string) => void
  openRoutine: (id: number) => void
  startRoutine: (id: number) => void
  openWidget: (b: WidgetB) => void
  /** 입력창에 글을 채운다(기록장 [고쳐줘]) */
  fill: (text: string) => void
  /** 기록장 빠른 입력 시트를 채팅 위에 연다 */
  openEntry: (trackerUid: string) => void
}

// ── 모델 글: 굵게·사실 토큰(앱 값)·운동/루틴 이름 ──
export function RichText({ r, pack }: { r: Rich; pack: Pick<FactPack, 'facts' | 'exercises' | 'routines'> }) {
  return <>{r.map((s, i) => {
    if ('s' in s) return s.b ? <b key={i}>{s.s}</b> : <Fragment key={i}>{s.s}</Fragment>
    if ('f' in s) { const f = pack.facts[s.f]; return f ? <b key={i} className={`rdc-fact${f.tone ? ` ${f.tone}` : ''}`}>{formatFact(f)}</b> : null }
    if ('ex' in s) return <b key={i}>{exName(pack.exercises.find((e) => e.id === s.ex)?.name ?? '')}</b>
    return <b key={i}>{pack.routines.find((x) => x.id === s.rt)?.name ?? ''}</b>
  })}</>
}
const dms = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties

/** 블록 하나를 등장 모션(종류별 날아오는 방향)과 함께. 같은 key면 다시 그려져도 모션이 반복되지 않는다. */
export function BlockView({ b, ctx, children }: { b: ChatBlock; ctx: BlockCtx; children?: ReactNode }) {
  const from = BLOCK_FROM[b.t]
  const cls = from === 'up' ? 'rdc-txt' : from === 'pop' ? 'rdc-popin' : 'rdc-asm'
  const style = typeof from === 'object' ? ({ '--ax': from.ax, '--ay': from.ay, '--ar': from.ar } as CSSProperties) : undefined
  return <div className={cls} style={style} data-block={b.t}>{children ?? inner(b, ctx)}</div>
}

function inner(b: ChatBlock, ctx: BlockCtx): ReactNode {
  switch (b.t) {
    case 'text': return <p className="rdc-text"><RichText r={b.text} pack={ctx.pack} /></p>
    case 'stat': return <StatBlock b={b} ctx={ctx} />
    case 'line': return <LineBlock b={b} ctx={ctx} />
    case 'bars': return <BarsBlock b={b} ctx={ctx} />
    case 'table': return <TableBlock b={b} ctx={ctx} />
    case 'flow': return <FlowBlock b={b} ctx={ctx} />
    case 'bodyMap': return <BodyMapBlock b={b} ctx={ctx} />
    case 'weekPlan': return <WeekPlanBlock b={b} ctx={ctx} />
    case 'chips': return <div className="rdc-chips">{b.items.map((c, i) => <button key={c} type="button" className="rdc-chip m-press" style={dms(i * 80)} disabled={ctx.busy} onClick={() => ctx.send(c)}>{c}</button>)}</div>
    case 'widget': return <WidgetBlock b={b} ctx={ctx} />
    case 'knowledge': return <KnowledgeBlock b={b} ctx={ctx} />
    case 'offTopic': return (
      <div className="rdc-off">
        <span className="rdc-off-chip">{t('rdc.off.chip')}</span>
        <p className="rdc-text">{t('rdc.off.msg')}</p>
        {b.chips.length > 0 && <div className="rdc-chips">{b.chips.map((c, i) => <button key={c} type="button" className="rdc-chip m-press" style={dms(i * 80)} disabled={ctx.busy} onClick={() => ctx.send(c)}>{c}</button>)}</div>}
      </div>
    )
    case 'safety': return <div className="rdc-safety" role="note"><b>{t('rdc.safety.t')}</b><span>{t('rdc.safety.m')}</span></div>
    case 'notice': return <div className="rdc-notice" role="note">{t('rdc.notice.trackersFull')}</div>
    case 'routineCard': return <RoutineCardBlock id={b.routineId} start={b.start} ctx={ctx} />
    default: return null // routineDiff·기록장 블록은 상태가 있어 따로 그린다
  }
}

const Head = ({ title, sub }: { title: ReactNode; sub?: ReactNode }) => <div className="rdc-card-h"><b>{title}</b>{sub && <span>{sub}</span>}</div>
const Take = ({ r, pack, calm }: { r?: Rich; pack: FactPack; calm?: boolean }) => (r?.length ? <span className={`rdc-take${calm ? ' calm' : ''} rdc-fadein`} style={dms(700)}><RichText r={r} pack={pack} /></span> : null)

function StatBlock({ b, ctx }: { b: StatB; ctx: BlockCtx }) {
  const [a, c] = b.ids.map((id) => ctx.pack.facts[id])
  return (
    <div className="rdc-stat">
      <span className="rdc-stat-l">{b.label?.length ? <RichText r={b.label} pack={ctx.pack} /> : a.label}</span>
      <span className="rdc-stat-v">{formatFact(a)}</span>
      {c && <span className="rdc-stat-c">{c.label} <b>{formatFact(c)}</b></span>}
    </div>
  )
}

// ── 선 그래프: 선이 그려지고, 정체 구간은 호박색 띠 ──
const RANGE_WEEKS: Record<LineB['range'], number> = { '8w': 8, '3m': 13, '6m': 26, all: 9999 }
const rangeLabel = (r: LineB['range']) => (r === '3m' ? t('hw.period.3m') : r === 'all' ? t('hw.period.all') : t('hw.weeksN', { n: RANGE_WEEKS[r] }))
const valueText = (v: number, unit: string, trackerUnit?: string) => (unit === 'kg' ? fmtWeight(v) : unit === 'tracker' ? `${Math.round(v * 10) / 10}${trackerUnit ?? ''}` : String(Math.round(v * 10) / 10))
function LineBlock({ b, ctx }: { b: LineB; ctx: BlockCtx }) {
  const now = ctx.data.now.getTime(), cut = now - RANGE_WEEKS[b.range] * 7 * 864e5
  const all = b.series.map((id) => ctx.pack.series[id]).filter(Boolean)
  const series = all.map((s) => ({ ...s, points: s.points.filter((p) => Date.parse(p.at) >= cut) })).filter((s) => s.points.length)
  if (!series.length) return null
  const vals = series.flatMap((s) => s.points.map((p) => p.v)), lo = Math.min(...vals), hi = Math.max(...vals)
  const W0 = 24, W1 = 304, Y0 = 100, Y1 = 30
  const longest = series.reduce((a, s) => (s.points.length > a.points.length ? s : a))
  const x = (i: number, n: number) => (n <= 1 ? (W0 + W1) / 2 : W0 + (i * (W1 - W0)) / (n - 1))
  const y = (v: number) => (hi === lo ? (Y0 + Y1) / 2 : Y0 - ((v - lo) * (Y0 - Y1)) / (hi - lo))
  const colors = [W.blue, W.ink, W.slate]
  const one = series.length === 1 ? series[0] : null
  const flatFrom = one?.flatFrom !== undefined ? Math.max(0, one.points.length - (all[0].points.length - one.flatFrom)) : undefined
  const exId = one ? /^ex:(\d+):weekly$/.exec(one.id)?.[1] : undefined
  const plateau: Fact | undefined = exId ? ctx.pack.facts[`ex:${exId}:plateau`] : undefined
  const agoW = (at: string) => Math.max(0, Math.round((now - Date.parse(at)) / (7 * 864e5)))
  const daily = longest.unit === 'tracker'
  const xl = (at: string, last: boolean) => (daily ? (last ? t('rdc.x.today') : monthDayLabel(at)) : last && agoW(at) === 0 ? t('rdc.x.thisWeek') : t('rdc.x.weeksAgo', { n: agoW(at) }))
  const first = longest.points[0], lastP = longest.points[longest.points.length - 1]
  const n0 = one?.points.length ?? 0
  return (
    <div className="rdc-card">
      <Head title={b.title?.length ? <RichText r={b.title} pack={ctx.pack} /> : longest.label} sub={rangeLabel(b.range)} />
      <svg className="rdc-svg" viewBox="0 0 320 132" height="132" role="img" aria-label={series.map((s) => `${s.label} ${valueText(s.points[0].v, s.unit, s.trackerUnit)} → ${valueText(s.points[s.points.length - 1].v, s.unit, s.trackerUnit)}`).join(', ')}>
        <line x1="14" y1={Y1} x2="306" y2={Y1} stroke="#eef2f7" />
        <line x1="14" y1={Y0} x2="306" y2={Y0} stroke="#eef2f7" />
        <text x="0" y={Y1 + 4} fontSize="10" fill="#94a3b8">{valueText(hi, longest.unit, longest.trackerUnit)}</text>
        {hi !== lo && <text x="0" y={Y0 + 4} fontSize="10" fill="#94a3b8">{valueText(lo, longest.unit, longest.trackerUnit)}</text>}
        {one && flatFrom !== undefined && flatFrom < n0 - 1 && <rect className="rdc-fadein" style={dms(1000)} x={x(flatFrom, n0) - 8} y={y(one.points[n0 - 1].v) - 10} width={x(n0 - 1, n0) - x(flatFrom, n0) + 16} height="20" rx="10" fill={W.amber} fillOpacity=".14" />}
        {series.map((s, si) => (
          <polyline key={s.id} className={si === 2 ? 'rdc-fadein' : 'rdc-draw'} pathLength={100} points={s.points.map((p, i) => `${x(i, s.points.length)},${y(p.v)}`).join(' ')} fill="none" stroke={colors[si]} strokeWidth="3" strokeDasharray={si === 2 ? '6 5' : undefined} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {one && one.points.map((p, i) => <circle key={i} className="rdc-pt" style={dms(450 + i * 70)} cx={x(i, n0)} cy={y(p.v)} r={flatFrom !== undefined && i >= flatFrom ? 4.5 : 3.5} fill={flatFrom !== undefined && i >= flatFrom ? W.amber : W.blue} />)}
        {one && plateau && flatFrom !== undefined && <text className="rdc-fadein" style={dms(1100)} x={(x(flatFrom, n0) + x(n0 - 1, n0)) / 2} y={Math.min(118, y(one.points[n0 - 1].v) + 28)} textAnchor="middle" fontSize="12" fontWeight="800" fill="#b45309">{t('rdc.flat', { v: formatFact(plateau) })}</text>}
        <text x={W0} y="126" fontSize="10" fill="#94a3b8">{xl(first.at, false)}</text>
        <text x={W1} y="126" textAnchor="end" fontSize="10" fill="#94a3b8">{xl(lastP.at, true)}</text>
      </svg>
      {series.length > 1 && <div className="rdc-legend">{series.map((s, i) => <span key={s.id} className="nw"><i style={{ background: colors[i] }} />{s.label}</span>)}</div>}
      <Take r={b.takeaway} pack={ctx.pack} />
    </div>
  )
}

// ── 막대: 가로(부위·운동)는 왼쪽부터 자라고, 세로(주별·하루)는 아래에서 자란다 ──
function BarsBlock({ b, ctx }: { b: BarsB; ctx: BlockCtx }) {
  const { facts } = ctx.pack
  const titleKey: Record<BarsB['metric'], MsgKey> = { partSets: 'rdc.bars.partSets', exerciseSets: 'rdc.bars.exerciseSets', weeklyCount: 'rdc.bars.weeklyCount', tracker: 'rdc.bars.7d' }
  const head = <Head title={b.title?.length ? <RichText r={b.title} pack={ctx.pack} /> : b.metric === 'tracker' ? ctx.pack.series[b.series!]?.label : t(titleKey[b.metric])} sub={t(`rdc.bars.${b.range}` as MsgKey)} />
  if (b.metric === 'partSets' || b.metric === 'exerciseSets') {
    const rows: { k: string; label: string; v: number }[] = b.metric === 'partSets'
      ? PARTS.map((p) => ({ k: p, label: partName(p), v: facts[`part:${p}:${b.range === 'prev4w' ? 'setsPrev4w' : 'sets4w'}`]?.value ?? 0 }))
      : Object.values(facts).filter((f) => /^ex:\d+:sets4w$/.test(f.id) && f.value > 0).map((f) => { const id = Number(f.id.split(':')[1]); return { k: `ex:${id}`, label: exName(ctx.pack.exercises.find((e) => e.id === id)?.name ?? ''), v: f.value } })
    const list = rows.sort((a, c) => c.v - a.v).slice(0, b.metric === 'partSets' ? 6 : 5), max = Math.max(1, ...list.map((r) => r.v))
    return (
      <div className="rdc-card">
        {head}
        {list.map((r, i) => (
          <div key={r.k} className={`rdc-bar${b.highlight.includes(r.k) ? ' hi' : ''}`}>
            <span className="rdc-bar-k">{r.label}</span>
            <span className="rdc-bar-track"><span className="rdc-bar-fill" style={{ ...dms(150 + i * 90), width: `${(r.v / max) * 100}%`, display: 'block' }} /></span>
            <span className="rdc-bar-v">{Math.round(r.v * 10) / 10}</span>
          </div>
        ))}
        <Take r={b.takeaway} pack={ctx.pack} />
      </div>
    )
  }
  const s = ctx.pack.series[b.metric === 'weeklyCount' ? 'freq:weekly' : b.series!]
  if (!s) return null
  const points = b.metric === 'tracker' && b.range === '7d' ? s.points.slice(-7) : s.points
  const max = Math.max(1, ...points.map((p) => p.v)), goal = b.metric === 'tracker' ? ctx.pack.trackers.find((tr) => s.id.startsWith(`tr:${tr.uid}:`))?.goal : undefined
  const label = (at: string, i: number) => (b.metric === 'weeklyCount' ? (i === points.length - 1 ? t('rdc.x.thisWeek') : i === 0 ? t('rdc.x.weeksAgo', { n: points.length - 1 }) : '') : points.length <= 7 ? dowLabel(new Date(`${at}T12:00:00`).getDay()) : i === 0 ? monthDayLabel(at) : i === points.length - 1 ? t('rdc.x.today') : '')
  return (
    <div className="rdc-card">
      {head}
      <div className="rdc-vbars" role="img" aria-label={points.map((p) => p.v).join(', ')}>
        {points.map((p, i) => (
          <span key={p.at} className="rdc-vbar">
            <i className={goal && goal.per === 'day' && p.v >= goal.lo ? 'goal' : i === points.length - 1 ? 'on' : ''} style={{ ...dms(i * 40), height: `${Math.max(p.v ? 6 : 3, (p.v / max) * 86)}%` }} />
            <span>{label(p.at, i)}</span>
          </span>
        ))}
      </div>
      <Take r={b.takeaway} pack={ctx.pack} />
    </div>
  )
}

// ── 표: 그 전 4주 vs 최근 4주, 나빠졌거나(정체) 그대로인 무게·횟수는 호박색 ──
function TableBlock({ b, ctx }: { b: TableB; ctx: BlockCtx }) {
  const rows = b.rows.map((base) => {
    const [cur, prev] = tableRowFacts(base)!
    const a = ctx.pack.facts[prev], c = ctx.pack.facts[cur]
    const worse = !!a && (c.value < a.value || (c.value === a.value && /^ex:\d+:(top|reps)$/.test(base)))
    return { base, label: c.label, a: a ? formatFact(a) : '—', c: formatFact(c), worse }
  })
  return (
    <div className="rdc-card">
      <Head title={b.title?.length ? <RichText r={b.title} pack={ctx.pack} /> : t('rdc.table.last')} />
      <div className="rdc-table" role="table" aria-label={t('rdc.table.item')}>
        <div className="rdc-tr th" role="row"><span role="columnheader">{t('rdc.table.item')}</span><span role="columnheader">{t('rdc.table.prev')}</span><span role="columnheader">{t('rdc.table.last')}</span></div>
        {rows.map((r, i) => (
          <div key={r.base} className="rdc-tr" role="row" style={dms(120 + i * 80)}>
            <span role="cell" className="rdc-tr-k">{r.label}</span><span role="cell" className="rdc-tr-a">{r.a}</span><span role="cell" className={`rdc-tr-b${r.worse ? ' warn' : ''}`}>{r.c}</span>
          </div>
        ))}
      </div>
      <Take r={b.takeaway} pack={ctx.pack} />
    </div>
  )
}

// ── 순서도: 칸이 하나씩 튀어나오고 화살표가 이어진다 ──
const Down = () => <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true"><path d="M7 1v17M2 13l5 6 5-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
function FlowBlock({ b, ctx }: { b: FlowB; ctx: BlockCtx }) {
  const node = (n: FlowB['nodes'][number], i: number) => <div key={`n${i}`} className={`rdc-node${n.kind === 'effect' ? ' effect' : ''}`} style={dms(200 + i * 180)}><RichText r={n.text} pack={ctx.pack} /></div>
  const title = b.title?.length ? <RichText r={b.title} pack={ctx.pack} /> : t('rdc.flow.title')
  if (b.shape === 'merge' && b.nodes.length >= 3) {
    const causes = b.nodes.slice(0, -1), effect = b.nodes[b.nodes.length - 1]
    return (
      <div className="rdc-card">
        <Head title={title} />
        <div className="rdc-fl-merge">
          {causes.map(node)}
          <span className="rdc-merge-arrow" style={dms(200 + causes.length * 180)}><svg width="200" height="24" viewBox="0 0 200 24" aria-hidden="true"><path d="M50 1v8h100V1M100 9v12M95 16l5 6 5-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          {node(effect, causes.length + 1)}
        </div>
        <Take r={b.takeaway} pack={ctx.pack} />
      </div>
    )
  }
  return (
    <div className="rdc-card">
      <Head title={title} />
      <div className="rdc-fl-line">{b.nodes.map((n, i) => <Fragment key={i}>{i > 0 && <span className="rdc-arrow" style={dms(100 + i * 180)}><Down /></span>}{node(n, i)}</Fragment>)}</div>
      <Take r={b.takeaway} pack={ctx.pack} />
    </div>
  )
}

function BodyMapBlock({ b, ctx }: { b: BodyMapB; ctx: BlockCtx }) {
  const week = partTotals(ctx.data.sessions, ctx.data.exercises, ctx.data.now, 7)
  const rank = PARTS.filter((p) => week[p]).sort((a, c) => (week[c] ?? 0) - (week[a] ?? 0))
  const fill = (p: Part) => (b.mode === 'focus' ? (b.parts.includes(p) ? W.amber : W.empty) : b.parts.includes(p) ? W.amber : rank.indexOf(p) >= 0 ? [W.deep, W.mid, W.soft][Math.min(rank.indexOf(p), 2)] : W.empty)
  const list = b.mode === 'focus' ? b.parts : [...new Set([...b.parts, ...rank])].slice(0, 4)
  return (
    <div className="rdc-card">
      <Head title={b.title?.length ? <RichText r={b.title} pack={ctx.pack} /> : t(b.mode === 'focus' ? 'rdc.bmap.focus' : 'rdc.bmap.week')} />
      <div className="rdc-bmap">
        <BodyFigure height={130} fill={fill} />
        <div className="rdc-bmap-list">{list.map((p) => <span key={p}><i style={{ background: fill(p) }} /><span className="ell">{partName(p)}</span>{b.mode === 'week' && <b className="nw">{tn('unit.setsN', week[p] ?? 0)}</b>}</span>)}</div>
      </div>
      <Take r={b.takeaway} pack={ctx.pack} calm />
    </div>
  )
}

function WeekPlanBlock({ b, ctx }: { b: WeekPlanB; ctx: BlockCtx }) {
  const name = (id: number) => ctx.routines.find((r) => r.id === id)?.name ?? ctx.pack.routines.find((r) => r.id === id)?.name ?? ''
  return (
    <div className="rdc-card">
      <Head title={b.title?.length ? <RichText r={b.title} pack={ctx.pack} /> : t('rdc.wplan.title')} />
      <div className="rdc-wplan">
        {Array.from({ length: 7 }, (_, i) => <span key={`d${i}`} className="nw">{dowLabel((i + 1) % 7)}</span>)}
        {b.days.map((d, i) => <span key={i} className={`rdc-wday${d === null ? '' : b.newDays.includes(i) ? ' new' : ' on'}`} style={dms(i * 60)}><span>{d === null ? t('rdc.wplan.rest') : name(d)}</span></span>)}
      </div>
      {b.newDays.length > 0 && <span className="rdc-src">{t('rdc.wplan.new')}</span>}
      <Take r={b.takeaway} pack={ctx.pack} calm />
    </div>
  )
}

function WidgetBlock({ b, ctx }: { b: WidgetB; ctx: BlockCtx }) {
  const item = { type: b.type, size: b.size, ...(b.exerciseId !== undefined ? { exerciseId: b.exerciseId } : {}) }
  if (!WIDGET_DEFS[b.type].ok(item, ctx.data)) return null // 지금 기록으로 못 그리는 위젯은 버린다
  return (
    <div className="rdc-widget" role="button" tabIndex={0} aria-label={t('rdc.widget.open')} onClick={() => ctx.openWidget(b)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.openWidget(b) } }}>
      <WidgetCard item={item} data={ctx.data} />
    </div>
  )
}

function KnowledgeBlock({ b, ctx }: { b: KnowledgeB; ctx: BlockCtx }) {
  const k = ctx.pack.facts[b.id]
  if (!k) return null
  return (
    <div className="rdc-card">
      <Head title={k.label} />
      <span className="rdc-know-v">{formatFact(k)}</span>
      {b.calc.map((id) => { const f = ctx.pack.facts[id]; return f ? <div key={id} className="rdc-know-row"><span className="ell">{f.label}</span><b>{formatFact(f)}</b></div> : null })}
      <span className="rdc-src">{t('rdc.know.src', { src: KNOWLEDGE[b.id].src })}</span>
      <Take r={b.takeaway} pack={ctx.pack} calm />
    </div>
  )
}

/** 루틴 카드: 내용 + (선택) [이 루틴으로 시작] — 채팅을 떠나는 유일한 버튼 */
function RoutineCardBlock({ id, start, ctx }: { id: number; start: boolean; ctx: BlockCtx }) {
  const r = ctx.routines.find((x) => x.id === id) ?? ctx.pack.routines.find((x) => x.id === id)
  if (!r) return null
  const nm = (eid: number) => exName(ctx.pack.exercises.find((e) => e.id === eid)?.name ?? '')
  return (
    <div className="rdc-card">
      <button type="button" className="rdc-card-h rdc-link" style={{ color: 'var(--ink)', textAlign: 'left' }} onClick={() => ctx.openRoutine(id)}>
        <b style={{ fontSize: 15 }}>{r.name}</b><span>{t('rdc.rcard.meta', { n: r.exercises.length, m: routineMinutes(r) })}</span>
      </button>
      <div className="rdc-rc-chips">{r.exercises.map((e) => <span key={e.exerciseId}>{nm(e.exerciseId)} <span className="num">{e.targetSets}×{e.targetReps}</span></span>)}</div>
      {start && <button type="button" className="rdc-btn blue m-press" onClick={() => ctx.startRoutine(id)}>{t('rdc.rcard.start')}</button>}
    </div>
  )
}
