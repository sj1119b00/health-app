import { useState, type CSSProperties, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { t, tn } from '../i18n'
import { shortMonthDay } from '../lib/dateFmt'
import { fmtWeight } from '../lib/weight'
import type { Session } from '../types'
import { EXERCISE_WIDGETS, HOME_SIZE, WIDGETS, emptyLayout, fillOf, homeItems, moveCard, setUserPick, toggleKey, typeOfKey, type BlueprintItem, type ExerciseWidget, type HomeLayout, type UserPick, type WidgetSize, type WidgetType } from './blueprint'
import { loadLayout, saveLayout } from './layoutStore'
import { WIDGET_DEFS, PERIODS, spanWeeks, bodyIn, partName, exerciseOf, exerciseChoices, routineFlow, type HomeData, type Period } from './widgets'
import { weeks, personalBests, exerciseSetTotals, partOf, setCount, PARTS, type Part } from './homeData'
import { useHomeData } from './useHomeData'
import { CountUpContext } from './countUp'
import { SegTabs, Sheet } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'
import './home-widgets.css'
import '../styles/rd-home.css'

const PIN = 'M9 4h6l-1 5 4 3v2H6v-2l4-3zM12 14v6'
const dotDate = (d: Date | string) => { const x = new Date(d); return `${String(x.getMonth() + 1).padStart(2, '0')}.${String(x.getDate()).padStart(2, '0')}` }
const ton = (v: number) => `${(v / 1000).toFixed(1)}${t('rdh.unit.ton')}`
const isExerciseWidget = (k: WidgetType): k is ExerciseWidget => (EXERCISE_WIDGETS as readonly string[]).includes(k)

/** 상세에서 사용자가 고를 수 있는 것(대상 운동·흐름) — 고를 게 하나뿐이면 없음 */
function pickOptions(k: WidgetType, layout: HomeLayout | null, d: HomeData): { auto: string; options: { pick: UserPick; label: string }[] } | null {
  const own = layout?.user?.[k]
  if (isExerciseWidget(k)) {
    const ids = exerciseChoices(k, d)
    if (ids.length < 2 && own?.exerciseId === undefined) return null
    const auto = exerciseOf({ ...layout?.fills[k], type: k, size: HOME_SIZE[k] }, d)
    return { auto: auto === undefined ? '' : d.exName(auto), options: ids.map((id) => ({ pick: { exerciseId: id }, label: d.exName(id) })) }
  }
  if (k === 'flow') {
    const ai = !!layout?.fills.flow?.flow
    if (!own && !(ai && routineFlow(d))) return null
    return { auto: t(ai ? 'rdh.pick.aiFlow' : 'rdh.pick.routine'), options: [{ pick: { flow: 'routine' }, label: t('rdh.pick.routine') }] }
  }
  return null
}
const samePick = (a: UserPick | undefined, b: UserPick) => !!a && a.exerciseId === b.exerciseId && a.flow === b.flow

/** 상세 아래 기록 표(캔버스 det2.rows): 그래프가 무엇으로 그려졌는지 실제 기록 줄로 보여 준다. 해당 없는 위젯은 표 없음. */
function detailRows(it: BlueprintItem, d: HomeData): { a: ReactNode; b: ReactNode; c: ReactNode }[] {
  const byId = new Map(d.exercises.map((e) => [e.id, e]))
  const recentWeeks = (n: number) => weeks(d.sessions, d.now, n).slice().reverse()
  switch (it.type) {
    case 'lineEx': case 'beforeAfter': {
      const id = exerciseOf(it, d)
      const rows = recentWeeks(spanWeeks(d)).map((w) => {
        let best: { weight: number; reps: number } | null = null
        for (const s of w.sessions) for (const e of s.entries) if (e.exerciseId === id) for (const x of e.sets) if (x.status !== 'skipped' && (!best || x.weight > best.weight)) best = x
        return best && best.weight > 0 ? { start: w.start, best } : null
      }).filter((r): r is { start: Date; best: { weight: number; reps: number } } => !!r).slice(0, 6)
      const top = Math.max(0, ...rows.map((r) => r.best.weight))
      return rows.map((r) => ({ a: dotDate(r.start), b: `${fmtWeight(r.best.weight)} × ${r.best.reps}`, c: r.best.weight === top ? t('hw.best') : '' }))
    }
    case 'bodyTrend': {
      const ms = [...bodyIn(d)].filter((m) => (m.weightKg ?? 0) > 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7)
      return ms.slice(0, 6).map((m, i) => { const prev = ms[i + 1]?.weightKg, diff = prev ? Math.round((m.weightKg! - prev) * 10) / 10 : null; return { a: dotDate(m.date), b: `${m.weightKg}kg`, c: diff === null ? '' : `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)}kg` } })
    }
    case 'bigNumber': case 'numberGroup': case 'weekDots': case 'goalRing': case 'weeklyVolume': case 'tableWeekCompare': case 'heatGrass': case 'miniCalendar':
      return recentWeeks(4).map((w) => ({ a: dotDate(w.start), b: `${t('rdh.w.timesN', { n: w.days })} · ${tn('unit.setsN', w.sets)}`, c: ton(w.volume) }))
    case 'partSets': case 'donutParts': case 'radarParts': case 'stackedParts': case 'bodyMap':
      return recentWeeks(d.period === '3m' ? 13 : 4).map((w) => {
        const o: Partial<Record<Part, number>> = {}
        w.sessions.forEach((s: Session) => s.entries.forEach((e) => { const ex = byId.get(e.exerciseId); const n = e.sets.filter((x) => x.status !== 'skipped').length; if (ex && n) o[partOf(ex)] = (o[partOf(ex)] ?? 0) + n }))
        const parts = PARTS.filter((p) => o[p]).sort((a, b) => (o[b] ?? 0) - (o[a] ?? 0)).slice(0, 3).map((p) => `${partName(p)} ${o[p]}`).join(' · ')
        return { a: dotDate(w.start), b: parts || '—', c: tn('unit.setsN', w.sets) }
      })
    case 'tableRecent':
      return [...d.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map((s) => ({ a: dotDate(s.date), b: d.routineName(s.routineId), c: tn('unit.setsN', setCount(s)) }))
    case 'tablePR': case 'prBadge':
      return [...personalBests(d.sessions)].sort((a, b) => b.weight - a.weight).slice(0, 8).map((x) => ({ a: dotDate(x.date), b: d.exName(x.exerciseId), c: fmtWeight(x.weight) }))
    case 'rankBars':
      return exerciseSetTotals(d.sessions, d.now, d.period === '3m' ? 91 : 30).slice(0, 8).map((x, i) => ({ a: i + 1, b: d.exName(x.exerciseId), c: tn('unit.setsN', x.sets) }))
    default: return []
  }
}

/**
 * 홈 카드 상세(캔버스 App.dc.html 위젯 상세) — 경로 전환(밀어 넣기)은 App의 RouteFrame이 한다.
 * 기간 탭 · 큰 숫자와 그래프 · 요약 3칸 · AI 분석(배치에 문장이 있을 때만) · 기록 표 · 홈에서 숨기기/고정.
 * 고정·숨기기는 홈 카드에서 들어왔을 때만(AI 여부와 무관 — 아직 배치가 없으면 기본 순서로 새로 만든다).
 * 주소의 키는 위젯 종류(예전 "type:exerciseId" 주소도 받는다).
 */
export default function CardDetail() {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const base = useHomeData()
  const [layout, setLayout] = useState(() => loadLayout())
  const type = typeOfKey(decodeURIComponent(key))
  const item: BlueprintItem | undefined = type ? { ...fillOf(layout, type), type, size: HOME_SIZE[type] } : undefined
  const periods = item ? PERIODS[item.type] : undefined
  const [period, setPeriod] = useState<Period | undefined>(periods?.def)
  const [dir, setDir] = useState<'r' | 'l'>('r')
  const pickSheet = useClosable()
  const data = period ? { ...base, period } : base
  if (!item) return <div className="rdh-detail"><button type="button" className="rdh-icon-btn m-press" onClick={() => navigate('/')} aria-label={t('common.back')}><Back /></button></div>
  const k = item.type
  const editable = !!(location.state as { editable?: boolean } | null)?.editable
  const pinned = !!layout?.pinned.includes(k)
  const sizes = WIDGETS[item.type] as readonly WidgetSize[]
  const big = { ...item, size: sizes.includes('l') ? 'l' : sizes.includes('m') ? 'm' : 's' } as typeof item
  // 기록을 불러오기 전(빈 데이터)에는 그리지 않는다 — 빈 시계열로 그래프 좌표가 깨지지 않게
  const drawable = WIDGET_DEFS[big.type].ok(big, data)
  const sum = drawable ? WIDGET_DEFS[big.type].summary?.(big, data) ?? [] : []
  const rows = drawable ? detailRows(big, data) : []
  const save = (fn: (l: HomeLayout) => HomeLayout) => { const next = fn(loadLayout() ?? emptyLayout()); saveLayout(next); setLayout(next) }
  const togglePin = () => save((l) => ({ ...l, pinned: toggleKey(l.pinned, k) }))
  const hide = () => { save((l) => ({ ...l, hidden: l.hidden.includes(k) ? l.hidden : [...l.hidden, k], pinned: l.pinned.filter((x) => x !== k) })); navigate(-1) }
  const sub = WIDGET_DEFS[big.type].sub?.(big, data)
  // 운동 하나를 다루는 카드는 제목 = 보이는 운동(눌러서 바꾸기). 고르기·옮기기는 홈 카드에서 들어왔을 때만.
  const title = isExerciseWidget(k) && exerciseOf(item, data) !== undefined ? data.exName(exerciseOf(item, data)) : WIDGET_DEFS[item.type].title(item, data)
  const picks = editable ? pickOptions(k, layout, base) : null
  const own = layout?.user?.[k]
  const choose = (pick: UserPick | undefined) => { save((l) => setUserPick(l, k, pick)); pickSheet.hide() }
  const shown = homeItems(layout).map((i) => i.type), pos = shown.indexOf(k)
  const move = (d: -1 | 1) => save((l) => moveCard(l, k, d))
  const pIdx = periods && period ? periods.options.indexOf(period) : 0

  return (
    <div className="rdh-detail">
      <div className="rdh-detail-top">
        <button type="button" className="rdh-icon-btn m-press" onClick={() => navigate(-1)} aria-label={t('common.back')}><Back /></button>
        {picks
          ? <h1><button type="button" className="rdh-title-btn m-press" onClick={pickSheet.show} aria-label={t('rdh.detail.change', { name: title })}>
              <span className="ell">{title}</span><Chevron />
            </button></h1>
          : <h1 className="ell">{title}</h1>}
        {editable
          ? <button type="button" className={`rdh-icon-btn m-press${pinned ? ' on' : ''}`} onClick={togglePin} aria-label={t(pinned ? 'hw.menu.unpin' : 'hw.menu.pin')} aria-pressed={pinned}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill={pinned ? '#2563eb' : 'none'} stroke={pinned ? '#2563eb' : '#475569'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PIN} /></svg>
            </button>
          : <span />}
      </div>
      <div className="rdh-detail-body">
        {periods && period && <div className="m-rise" style={{ '--d': '40ms' } as CSSProperties}>
          <SegTabs label={t('hw.period.aria')} items={periods.options.map((p) => t(`hw.period.${p}` as 'hw.period.3m'))} value={pIdx} height={38}
            onChange={(i) => { setDir(i > pIdx ? 'r' : 'l'); setPeriod(periods.options[i]) }} />
        </div>}
        {/* 기간을 바꾸면 다시 그린다(옆에서 밀려 들어오며 선 그리기·카운트업) */}
        {drawable && <CountUpContext.Provider value>
          <div key={`${period ?? 'all'}:${item.exerciseId ?? ''}:${own?.flow ?? ''}`} className={`rdh-chart-card m-sl-${dir}`} style={{ '--d': '80ms' } as CSSProperties}>
            {sub && <span className={`hw-sub nw ${sub.tone ?? ''}`}>{sub.text}</span>}
            <div className={`hw-body detail ${big.size}`}>{WIDGET_DEFS[big.type].body(big, data)}</div>
          </div>
        </CountUpContext.Provider>}
        {base.loaded !== false && !drawable && <p className="rdh-few">{t('hw.detail.few')}</p>}
        {sum.length > 0 && <div key={`s${period}`} className="hw-sum">{sum.map((c, i) => (
          <div key={c.label} className="m-sl-r" style={{ '--d': `${140 + i * 60}ms` } as CSSProperties}><span className="ell">{c.label}</span><b className={`num nw${c.warn ? ' warn' : ''}`}>{c.v}</b></div>
        ))}</div>}
        {item.analysis && (
          <section className="rdh-ai m-sl-r" style={{ '--d': '260ms' } as CSSProperties} aria-label={t('hw.detail.ai')}>
            <span className="rdh-ai-h"><span className="nw rdh-ai-tag">{t('hw.detail.ai')}</span>{layout?.composedAt && <span className="ell">{t('rdh.detail.aiSub', { date: shortMonthDay(layout.composedAt.slice(0, 10)) })}</span>}</span>
            <p>{item.analysis}</p>
          </section>
        )}
        {rows.length > 0 && <div key={`r${period}`} className="rdh-rows m-sl-r" style={{ '--d': '320ms' } as CSSProperties}>{rows.map((r, i) => (
          <div key={i}><span className="num nw">{r.a}</span><span className="ell">{r.b}</span><span className="num nw">{r.c}</span></div>
        ))}</div>}
        {editable && pos >= 0 && <div className="rdh-move">
          <span className="rdh-move-t"><b className="nw">{t('rdh.detail.pos', { n: pos + 1 })}</b><span>{t('rdh.detail.moveHint')}</span></span>
          <button type="button" className="rdh-icon-btn m-press" onClick={() => move(-1)} disabled={pos === 0} aria-label={t('rdh.detail.up')}><Arrow up /></button>
          <button type="button" className="rdh-icon-btn m-press" onClick={() => move(1)} disabled={pos === shown.length - 1} aria-label={t('rdh.detail.down')}><Arrow /></button>
        </div>}
        {editable && <div className="rdh-detail-actions">
          <button type="button" className="rdh-btn-line m-press nw" onClick={hide}>{t('rdh.detail.hide')}</button>
          <button type="button" className="rdh-btn-navy m-press nw" onClick={togglePin}>{t(pinned ? 'hw.menu.unpin' : 'hw.menu.pin')}</button>
        </div>}
      </div>

      {picks && pickSheet.open && (
        <Sheet closing={pickSheet.closing} onClose={() => pickSheet.hide()} label={t(k === 'flow' ? 'rdh.pick.flowTitle' : 'rdh.pick.exTitle')}>
          <h2 className="rdh-sheet-title">{t(k === 'flow' ? 'rdh.pick.flowTitle' : 'rdh.pick.exTitle')}</h2>
          <p className="rdh-sheet-desc">{t('rdh.pick.desc')}</p>
          <button type="button" className={`rdh-pick m-press${own ? '' : ' on'}`} aria-pressed={!own} onClick={() => choose(undefined)}>
            <span className="rdh-pick-t"><b className="ell">{t('rdh.pick.auto')}</b>{picks.auto && <span className="ell">{t('rdh.pick.autoSub', { name: picks.auto })}</span>}</span>
            {!own && <Check />}
          </button>
          {picks.options.map((o) => {
            const on = samePick(own, o.pick)
            return <button key={o.label} type="button" className={`rdh-pick m-press${on ? ' on' : ''}`} aria-pressed={on} onClick={() => choose(o.pick)}>
              <span className="rdh-pick-t"><b className="ell">{o.label}</b></span>
              {on && <Check />}
            </button>
          })}
          <button type="button" className="rdh-btn-ghost nw" onClick={() => pickSheet.hide()}>{t('hw.menu.close')}</button>
        </Sheet>
      )}
    </div>
  )
}

function Chevron() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
}
function Check() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
}
function Arrow({ up }: { up?: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={up ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'} /></svg>
}

function Back() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
}
