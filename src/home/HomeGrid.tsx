import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { shortMonthDay } from '../lib/dateFmt'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { collectAgentContext } from '../agent/facts'
import { DEFAULT_BLUEPRINT, MIN_HOME_CARDS, itemKey, mergeLayout, needsRuleUpgrade, shouldRecompose, toggleKey, type BlueprintItem, type ComposeRule, type HomeLayout } from './blueprint'
import { loadLayout, saveLayout, LAYOUT_EVENT, isLayoutSeen, markLayoutSeen } from './layoutStore'
import { WIDGET_DEFS, drawableWidgets, renderable, type HomeData } from './widgets'
import { mainExercises } from './homeData'
import { CountUpContext } from './countUp'
import { exit, measure, playFlip, type Rects } from '../lib/motion'
import { clearAIError, recordAIError } from '../ai/lastError'
import './home-widgets.css'

const Dots = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7" fill="currentColor" /><circle cx="12" cy="12" r="1.7" fill="currentColor" /><circle cx="18.5" cy="12" r="1.7" fill="currentColor" /></svg>
const icon = (d: string, s = 20) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const PIN = 'M9 4h6l-1 6 3 3H7l3-3-1-6ZM12 13v7'
const EYE_OFF = 'M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.3 9.5 6-.5.8-1.5 2.2-3 3.5M6.6 7.6C4.6 8.9 3.2 10.8 2.5 12c1 1.7 4.5 6 9.5 6 1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2'

/** 카드 한 장 — 겉면은 제목·숫자·그림까지(AI 문장 없음) */
export function WidgetCard({ item, data, pinned, onMenu, onOpen, menuOpen, hideHead }: { item: BlueprintItem; data: HomeData; pinned?: boolean; onMenu?: () => void; onOpen?: () => void; menuOpen?: boolean; hideHead?: boolean }) {
  const def = WIDGET_DEFS[item.type]
  return (
    <article className={`hw-card ${item.size}${menuOpen ? ' lifted' : ''}`} data-key={itemKey(item)} data-still={pinned ? '' : undefined} onClick={onOpen} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined}
      onKeyDown={(e) => { if (onOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}>
      {!hideHead && <div className="hw-head">
        {pinned && <span className="hw-pin" aria-label={t('hw.pinned')}>{icon(PIN, 13)}</span>}
        <span className="hw-title">{def.title(item, data)}</span>
        {onMenu && <button className="hw-more" aria-label={t('hw.menu.aria')} onClick={(e) => { e.stopPropagation(); onMenu() }}><Dots /></button>}
      </div>}
      <div className="hw-body">{def.body(item, data)}</div>
    </article>
  )
}

// 홈 구성은 앱 전체에서 한 번에 하나: 짜는 중에 홈을 다시 열어도(카드 상세·다른 탭에서 돌아옴) 같은 요청을 또 보내지 않는다.
// 결과는 LAYOUT_EVENT로 어느 화면에나 오고, "구성하는 중" 표시도 여기서 함께 본다.
let composingNow = false
const composeListeners = new Set<() => void>()
function setComposingNow(v: boolean) { composingNow = v; composeListeners.forEach((f) => f()) }
const subscribeComposing = (f: () => void) => { composeListeners.add(f); return () => { composeListeners.delete(f) } }
const getComposing = () => composingNow

/**
 * AI 구성 홈의 카드 영역(헤더·그릿·운동 시작 아래). 고정 영역은 Home이 그대로 그린다.
 * 처음이거나 지난 구성 후 7일이 지나 운동을 끝냈으면 한 번 다시 짠다(shouldRecompose). 새 카드 규칙 전에 짠 배치가 새 카드를 못 보이면
 * 주기를 기다리지 않고 한 번 다시 짠다(needsRuleUpgrade). 기록을 다 읽기 전엔 짜지 않고, 실패하면 이전 배치(없으면 기본 배치)를 그대로 둔다.
 */
export function AIHomeSection({ data, provider = nativeProvider }: { data: HomeData; provider?: Provider }) {
  const navigate = useNavigate()
  const [layout, setLayout] = useState<HomeLayout | null>(() => loadLayout())
  const composing = useSyncExternalStore(subscribeComposing, getComposing)
  const [menu, setMenu] = useState<BlueprintItem | null>(null)
  const [showHidden, setShowHidden] = useState(false)
  // Fresh composition stamp remains truthful; visibility replay is independent.
  const [play, setPlay] = useState<string | null>(() => { const l = loadLayout(); return l && !isLayoutSeen(l.composedAt) ? l.composedAt : null })
  const fresh = !!layout && play === layout.composedAt
  const tried = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const before = useRef<Rects | null>(null)
  const exiting = useRef<HTMLElement[]>([])
  const shownAt = useRef(layout?.composedAt)

  useEffect(() => {
    let alive = true
    // 빠지는 카드는 먼저 작아지며 사라지고 → 위치를 재 둔 뒤 새 배치를 그린다(남는 카드는 아래 layout effect에서 새 자리로 이동)
    const sync = async () => {
      const next = loadLayout(), root = rootRef.current
      if (root) {
        const keep = new Set((next?.items ?? []).filter((it) => !(next?.hidden ?? []).includes(itemKey(it))).map(itemKey))
        exiting.current = [...root.querySelectorAll<HTMLElement>('.hw-grid > [data-key]')].filter((el) => !keep.has(el.dataset.key!))
        await Promise.all(exiting.current.map((el) => exit(el)))
        if (!alive) return
        before.current = measure(root)
      }
      if (next && next.composedAt !== shownAt.current) setPlay(next.composedAt)
      setLayout(next)
    }
    const onEvent = () => { void sync() }
    window.addEventListener(LAYOUT_EVENT, onEvent)
    return () => { alive = false; window.removeEventListener(LAYOUT_EVENT, onEvent) }
  }, [])
  useEffect(() => { if (layout) markLayoutSeen(layout.composedAt) }, [layout])
  useLayoutEffect(() => {
    shownAt.current = layout?.composedAt
    // 사라짐 모션 뒤에도 남은 카드(기본 배치로 돌아간 경우 등)는 다시 보이게
    exiting.current.forEach((el) => { if (el.isConnected) el.getAnimations?.().forEach((a) => a.cancel()) })
    exiting.current = []
    if (rootRef.current && before.current) playFlip(rootRef.current, before.current, { enterNew: false })
    before.current = null
  }, [layout])


  const lastWorkoutAt = data.sessions.reduce<string | undefined>((a, s) => (!a || s.date > a ? s.date : a), undefined)
  useEffect(() => {
    // 자주 하는 운동 목록은 모델이 추이 위젯 대상(exerciseId)을 고를 수 있게 넘긴다
    const main = mainExercises(data.sessions, data.now).slice(0, 12).map((id) => ({ id, name: data.exName(id) }))
    // 기본 홈 카드·고정한 카드 말고 지금 그릴 수 있는 새 카드를 최소 2장 — 사용자가 "AI가 짰구나"를 알아보게(못 지키면 서비스가 한 번 다시 묻는다).
    // 그릴 수 있는 위젯 판정은 기록 전체를 훑어 비싸다 — 짤 때나 규칙 전 배치를 확인할 때만 만든다
    const makeRule = (): ComposeRule => ({
      drawable: drawableWidgets(data, main.map((e) => e.id)),
      canDraw: (it) => renderable([it], data).length > 0,
      pinned: layout?.pinned ?? [], hidden: layout?.hidden ?? [],
    })
    // 기록을 다 읽기 전엔 짜지 않는다 — 그릴 수 있는 위젯·자주 하는 운동을 빈 기록으로 판단하게 된다
    if (tried.current || data.loaded === false || (!shouldRecompose(layout, lastWorkoutAt, data.now) && !needsRuleUpgrade(layout, makeRule))) return
    tried.current = true
    if (composingNow) return // 다른 화면에서 시작한 구성이 이번 방문의 시도 — 그게 실패해도 숨기기·고정 때 다시 짜지 않는다
    const rule = makeRule()
    // 짜는 동안 사용자가 설정에서 처음으로 돌렸으면 그 배치를 덮지 않는다 — 고정·숨기기는 composedAt을 안 바꿔 그대로 합친다
    const startedFrom = loadLayout()?.composedAt
    const service = new AgentService(provider)
    setComposingNow(true)
    collectAgentContext()
      .then((ctx) => service.composeHome(ctx, main, rule))
      .then((items) => {
        const cur = loadLayout()
        if (cur?.composedAt === startedFrom) saveLayout(mergeLayout(cur, items, new Date()))
        clearAIError()
      })
      .catch((e) => { recordAIError('home', e) /* 화면은 마지막 배치 또는 기본 배치를 그대로 — 원인은 설정 › AI에 */ })
      .finally(() => { setComposingNow(false); service.dispose() })
  }, [layout, lastWorkoutAt, data, provider])

  const update = (fn: (l: HomeLayout) => HomeLayout) => { const cur = loadLayout(); if (cur) saveLayout(fn(cur)) }
  const hidden = layout?.hidden ?? [], pinned = layout?.pinned ?? []
  let items = renderable((layout?.items ?? []).filter((it) => !hidden.includes(itemKey(it))), data)
  if (items.length < MIN_HOME_CARDS) items = renderable(DEFAULT_BLUEPRINT, data)
  if (data.loaded === false) items = []
  const hiddenItems = (layout?.items ?? []).filter((it) => hidden.includes(itemKey(it)))
  const editable = !!layout

  return (
    <>
      <div className="hw-zone-head">
        <span className="t">{t('hw.zone.title')}</span>
        {composing ? <span className="hw-stamp">{t('hw.zone.composing')}</span>
          : layout && <span className={`hw-stamp${fresh ? ' new' : ''}`}>{t('hw.zone.stamp', { date: shortMonthDay(layout.composedAt.slice(0, 10)) })}</span>}
      </div>
      <div ref={rootRef} className="hw-flip">
      <CountUpContext.Provider value>
      <div key={layout?.composedAt ?? 'none'} className="hw-grid hw-animate">
        {items.map((it) => (
          <WidgetCard key={itemKey(it)} item={it} data={data} pinned={pinned.includes(itemKey(it))} menuOpen={menu === it}
            onMenu={editable ? () => setMenu(it) : undefined}
            onOpen={() => navigate(`/home/card/${encodeURIComponent(itemKey(it))}`)} />
        ))}
      </div>
      </CountUpContext.Provider>
      {/* 기본 홈의 "추이 보기"처럼 진행 통계 화면으로 가는 길(AI 홈에서도 통계 화면이 고립되지 않게) */}
      <Link to="/stats" data-key="__stats" className="tap44" style={{ display: 'block', textAlign: 'center', fontSize: 13, fontWeight: 700, color: 'var(--accent)', padding: '12px 10px' }}>{t('home.stats.viewTrend')}</Link>
      {hiddenItems.length > 0 && (
        <button className="hw-hidden-row" data-key="__hidden" onClick={() => setShowHidden(true)}>{icon(EYE_OFF, 16)} {t('hw.hidden.row', { n: hiddenItems.length })}</button>
      )}
      </div>

      {menu && (
        <div className="sheet-backdrop" onClick={() => setMenu(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={WIDGET_DEFS[menu.type].title(menu, data)} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 10 }}>{WIDGET_DEFS[menu.type].title(menu, data)}</div>
            {pinned.includes(itemKey(menu))
              ? <button className="hw-mrow" onClick={() => { update((l) => ({ ...l, pinned: toggleKey(l.pinned, itemKey(menu)) })); setMenu(null) }}>{icon(PIN)}<span>{t('hw.menu.unpin')}<small>{t('hw.menu.unpinSub')}</small></span></button>
              : <button className="hw-mrow" onClick={() => { update((l) => ({ ...l, pinned: toggleKey(l.pinned, itemKey(menu)) })); setMenu(null) }}>{icon(PIN)}<span>{t('hw.menu.pin')}<small>{t('hw.menu.pinSub')}</small></span></button>}
            <button className="hw-mrow" onClick={() => { update((l) => ({ ...l, hidden: [...l.hidden, itemKey(menu)], pinned: l.pinned.filter((k) => k !== itemKey(menu)) })); setMenu(null) }}>{icon(EYE_OFF)}<span>{t('hw.menu.hide')}<small>{t('hw.menu.hideSub')}</small></span></button>
            <button className="ghost block" style={{ marginTop: 8, color: 'var(--muted)', fontWeight: 700 }} onClick={() => setMenu(null)}>{t('hw.menu.close')}</button>
          </div>
        </div>
      )}
      {showHidden && (
        <div className="sheet-backdrop" onClick={() => setShowHidden(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t('hw.hidden.row', { n: hiddenItems.length })} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 4 }}>{t('hw.hidden.row', { n: hiddenItems.length })}</div>
            <p className="small-muted" style={{ margin: '0 0 12px' }}>{t('hw.hidden.desc')}</p>
            {hiddenItems.map((it) => (
              <div key={itemKey(it)} className="between" style={{ padding: '11px 0', borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{WIDGET_DEFS[it.type].title(it, data)}</span>
                <button className="tint small" onClick={() => { update((l) => ({ ...l, hidden: l.hidden.filter((k) => k !== itemKey(it)) })); if (hiddenItems.length === 1) setShowHidden(false) }}>{t('hw.hidden.restore')}</button>
              </div>
            ))}
            <button className="ghost block" style={{ marginTop: 6, color: 'var(--muted)', fontWeight: 700 }} onClick={() => setShowHidden(false)}>{t('hw.menu.close')}</button>
          </div>
        </div>
      )}
    </>
  )
}
