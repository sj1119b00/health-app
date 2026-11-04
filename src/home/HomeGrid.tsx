import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { shortMonthDay } from '../lib/dateFmt'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { collectAgentContext } from '../agent/facts'
import { DEFAULT_BLUEPRINT, itemKey, mergeLayout, shouldRecompose, toggleKey, type BlueprintItem, type HomeLayout } from './blueprint'
import { loadLayout, saveLayout, LAYOUT_EVENT, isLayoutSeen, markLayoutSeen } from './layoutStore'
import { WIDGET_DEFS, renderable, type HomeData } from './widgets'
import { mainExercises } from './homeData'
import './home-widgets.css'

const Dots = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7" fill="currentColor" /><circle cx="12" cy="12" r="1.7" fill="currentColor" /><circle cx="18.5" cy="12" r="1.7" fill="currentColor" /></svg>
const icon = (d: string, s = 20) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const PIN = 'M9 4h6l-1 6 3 3H7l3-3-1-6ZM12 13v7'
const EYE_OFF = 'M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.3 9.5 6-.5.8-1.5 2.2-3 3.5M6.6 7.6C4.6 8.9 3.2 10.8 2.5 12c1 1.7 4.5 6 9.5 6 1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2'

/** 카드 한 장 — 겉면은 제목·숫자·그림까지(AI 문장 없음) */
export function WidgetCard({ item, data, pinned, onMenu, onOpen, menuOpen, hideHead }: { item: BlueprintItem; data: HomeData; pinned?: boolean; onMenu?: () => void; onOpen?: () => void; menuOpen?: boolean; hideHead?: boolean }) {
  const def = WIDGET_DEFS[item.type]
  return (
    <article className={`hw-card ${item.size}${menuOpen ? ' lifted' : ''}`} data-key={itemKey(item)} onClick={onOpen} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined}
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

/**
 * AI 구성 홈의 카드 영역(헤더·그릿·운동 시작 아래). 고정 영역은 Home이 그대로 그린다.
 * 처음이거나 지난 구성 후 7일이 지나 운동을 끝냈으면 한 번 다시 짠다. 실패하면 이전 배치(없으면 기본 배치)를 그대로 둔다.
 */
export function AIHomeSection({ data, provider = nativeProvider }: { data: HomeData; provider?: Provider }) {
  const navigate = useNavigate()
  const [layout, setLayout] = useState<HomeLayout | null>(() => loadLayout())
  const [composing, setComposing] = useState(false)
  const [menu, setMenu] = useState<BlueprintItem | null>(null)
  const [showHidden, setShowHidden] = useState(false)
  const [fresh] = useState(() => { const l = loadLayout(); return !!l && !isLayoutSeen(l.composedAt) })
  const tried = useRef(false)

  useEffect(() => {
    const sync = () => setLayout(loadLayout())
    window.addEventListener(LAYOUT_EVENT, sync)
    return () => window.removeEventListener(LAYOUT_EVENT, sync)
  }, [])
  useEffect(() => { if (layout) markLayoutSeen(layout.composedAt) }, [layout])

  const lastWorkoutAt = data.sessions.reduce<string | undefined>((a, s) => (!a || s.date > a ? s.date : a), undefined)
  useEffect(() => {
    if (tried.current || !shouldRecompose(layout, lastWorkoutAt, data.now)) return
    tried.current = true
    const service = new AgentService(provider)
    // 자주 하는 운동 목록은 모델이 추이 위젯 대상(exerciseId)을 고를 수 있게 넘긴다
    const main = mainExercises(data.sessions, data.now).slice(0, 12).map((id) => ({ id, name: data.exName(id) }))
    setComposing(true)
    collectAgentContext()
      .then((ctx) => service.composeHome(ctx, main))
      .then((items) => saveLayout(mergeLayout(loadLayout(), items, new Date())))
      .catch(() => { /* AI 실패·오프라인: 마지막 배치 또는 기본 배치를 그대로 보여준다 */ })
      .finally(() => { setComposing(false); service.dispose() })
  }, [layout, lastWorkoutAt, data, provider])

  const update = (fn: (l: HomeLayout) => HomeLayout) => { const cur = loadLayout(); if (cur) saveLayout(fn(cur)) }
  const hidden = layout?.hidden ?? [], pinned = layout?.pinned ?? []
  let items = renderable((layout?.items ?? []).filter((it) => !hidden.includes(itemKey(it))), data)
  if (items.length < 3) items = renderable(DEFAULT_BLUEPRINT, data)
  const hiddenItems = (layout?.items ?? []).filter((it) => hidden.includes(itemKey(it)))
  const editable = !!layout

  return (
    <>
      <div className="hw-zone-head">
        <span className="t">{t('hw.zone.title')}</span>
        {composing ? <span className="hw-stamp">{t('hw.zone.composing')}</span>
          : layout && <span className={`hw-stamp${fresh ? ' new' : ''}`}>{t('hw.zone.stamp', { date: shortMonthDay(layout.composedAt.slice(0, 10)) })}</span>}
      </div>
      <div className={`hw-grid${fresh ? ' hw-animate' : ''}`}>
        {items.map((it) => (
          <WidgetCard key={itemKey(it)} item={it} data={data} pinned={pinned.includes(itemKey(it))} menuOpen={menu === it}
            onMenu={editable ? () => setMenu(it) : undefined}
            onOpen={() => navigate(`/home/card/${encodeURIComponent(itemKey(it))}`)} />
        ))}
      </div>
      {hiddenItems.length > 0 && (
        <button className="hw-hidden-row" onClick={() => setShowHidden(true)}>{icon(EYE_OFF, 16)} {t('hw.hidden.row', { n: hiddenItems.length })}</button>
      )}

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
