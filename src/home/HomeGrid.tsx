import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { shortMonthDay } from '../lib/dateFmt'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { collectAgentContext } from '../agent/facts'
import { EXERCISE_WIDGETS, emptyLayout, hiddenItems, homeItems, itemKey, mergeLayout, shouldRecompose, type HomeLayout } from './blueprint'
import { loadLayout, saveLayout, LAYOUT_EVENT, isLayoutSeen, markLayoutSeen } from './layoutStore'
import { WIDGET_DEFS, composeInput, type HomeData } from './widgets'
import { mainExercises } from './homeData'
import { WidgetGrid } from './WidgetCard'
import { exit, measure, playFlip, type Rects } from '../lib/motion'
import { clearAIError, recordAIError } from '../ai/lastError'
import { Sheet, StatusChip } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'
import { TrackerCards } from '../tracker/TrackerCards'
import { useTrackerViews } from '../tracker/useTrackerViews'
import { setTrackerHomeHidden } from '../tracker/store'
import './home-widgets.css'

export { WidgetCard } from './WidgetCard'

const EYE_OFF = 'M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.3 9.5 6-.5.8-1.5 2.2-3 3.5M6.6 7.6C4.6 8.9 3.2 10.8 2.5 12c1 1.7 4.5 6 9.5 6 1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2'

/**
 * 홈 카드 영역(헤더·그릿·운동 시작 아래). 고정 영역은 Home이 그대로 그린다.
 * 위젯 25종을 늘 모두 보여 준다(숨긴 카드만 빠짐). AI가 없으면 기본 순서·앱 기본값으로.
 * ai = AI를 쓸 수 있음: 처음이거나 지난 구성 후 7일이 지나 운동을 끝냈으면 순서·채움을 한 번 다시 받는다.
 * 실패하면 이전 순서(없으면 기본 순서)를 그대로 둔다. 새 순서가 오면 카드가 새 자리로 미끄러져 옮겨 간다(FLIP).
 * 고정·숨기기는 카드 상세(CardDetail)에서 한다(AI 여부와 무관). 숨긴 카드는 맨 아래 줄에서 되살린다.
 */
export function AIHomeSection({ data, ai = true, provider = nativeProvider }: { data: HomeData; ai?: boolean; provider?: Provider }) {
  const navigate = useNavigate()
  const [layout, setLayout] = useState<HomeLayout | null>(() => loadLayout())
  const [composing, setComposing] = useState(false)
  const hiddenSheet = useClosable()
  // 내 기록장 카드(스펙 17.5): AI 순서 대상이 아닌 고정 줄 — 25종 설계도·AI 응답 형식은 그대로 둔다
  const trackerViews = useTrackerViews({ days: 28 })
  // 새 배치를 처음 보는 순간에만 "이번 주 배치" 라벨을 한 번 강조한다
  const [play, setPlay] = useState<string | null>(() => { const at = loadLayout()?.composedAt; return at && !isLayoutSeen(at) ? at : null })
  const fresh = !!layout?.composedAt && play === layout.composedAt
  const tried = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const before = useRef<Rects | null>(null)
  const exiting = useRef<HTMLElement[]>([])
  const shownAt = useRef(layout?.composedAt)

  useEffect(() => {
    let alive = true
    // 빠지는 카드(숨긴 카드)는 먼저 작아지며 사라지고 → 위치를 재 둔 뒤 새 배치를 그린다(남는 카드는 아래 layout effect에서 새 자리로 이동)
    const sync = async () => {
      const next = loadLayout(), root = rootRef.current
      if (root) {
        const keep = new Set(homeItems(next).map(itemKey))
        exiting.current = [...root.querySelectorAll<HTMLElement>('.hw-grid > [data-key]')].filter((el) => !keep.has(el.dataset.key!))
        await Promise.all(exiting.current.map((el) => exit(el)))
        if (!alive) return
        before.current = measure(root)
      }
      if (next?.composedAt && next.composedAt !== shownAt.current) setPlay(next.composedAt)
      setLayout(next)
    }
    const onEvent = () => { void sync() }
    window.addEventListener(LAYOUT_EVENT, onEvent)
    return () => { alive = false; window.removeEventListener(LAYOUT_EVENT, onEvent) }
  }, [])
  useEffect(() => { if (layout?.composedAt) markLayoutSeen(layout.composedAt) }, [layout])
  useLayoutEffect(() => {
    shownAt.current = layout?.composedAt
    // 사라짐 모션 뒤에도 남은 카드는 다시 보이게
    exiting.current.forEach((el) => { if (el.isConnected) el.getAnimations?.().forEach((a) => a.cancel()) })
    exiting.current = []
    // 새로 생긴 카드는 자기 등장(WidgetGrid)으로 들어온다 — 여기서 또 내려앉히면 두 번 움직인다
    if (rootRef.current && before.current) playFlip(rootRef.current, before.current, { enterNew: false })
    before.current = null
  }, [layout])

  const lastWorkoutAt = data.sessions.reduce<string | undefined>((a, s) => (!a || s.date > a ? s.date : a), undefined)
  useEffect(() => {
    // 기록을 다 읽은 뒤에 짠다 — 빈 기록으로 "데이터 없음" 순위를 받지 않게
    if (!ai || data.loaded === false || tried.current || !shouldRecompose(layout, lastWorkoutAt, data.now)) return
    tried.current = true
    const service = new AgentService(provider)
    // 자주 하는 운동 목록은 모델이 운동 하나를 다루는 위젯의 대상(exerciseId)을 고를 수 있게 넘긴다
    // 사용자가 카드에 고른 운동도 넣는다 — AI가 그 운동으로 분석을 쓸 수 있게
    const picked = EXERCISE_WIDGETS.flatMap((type) => layout?.user?.[type]?.exerciseId ?? [])
    const ids = [...new Set([...picked, ...mainExercises(data.sessions, data.now).slice(0, 12)])]
    const main = ids.map((id) => ({ id, name: data.exName(id) })), input = composeInput(data, ids, layout)
    setComposing(true)
    collectAgentContext()
      .then((ctx) => service.composeHome(ctx, main, input))
      .then((bp) => { saveLayout(mergeLayout(loadLayout(), bp, new Date())); clearAIError() })
      .catch((e) => { recordAIError('home', e) /* 화면은 마지막 순서 또는 기본 순서를 그대로 — 원인은 설정 › AI에 */ })
      .finally(() => { setComposing(false); service.dispose() })
  }, [ai, layout, lastWorkoutAt, data, provider])

  const update = (fn: (l: HomeLayout) => HomeLayout) => saveLayout(fn(loadLayout() ?? emptyLayout()))
  const pinned: string[] = layout?.pinned ?? []
  const items = data.loaded === false ? [] : homeItems(layout)
  const hiddenList = hiddenItems(layout)
  const hiddenTr = trackerViews.filter((v) => v.tr.homeHidden)
  const hiddenCount = hiddenList.length + hiddenTr.length

  return (
    <>
      <TrackerCards views={trackerViews.filter((v) => !v.tr.homeHidden)} />
      {ai && <div className="hw-zone-head">
        <span className="t">{t('hw.zone.title')}</span>
        {composing ? <StatusChip kind="wait" label={t('hw.zone.composing')} />
          : layout?.composedAt && <span className={`hw-stamp nw${fresh ? ' new' : ''}`}>{t('hw.zone.stamp', { date: shortMonthDay(layout.composedAt.slice(0, 10)) })}</span>}
      </div>}
      <div ref={rootRef} className="hw-flip">
        {/* 순서가 바뀌어도 같은 카드(키 = 위젯 종류)를 옮긴다 — 다시 만들지 않아야 FLIP으로 미끄러진다 */}
        <WidgetGrid items={items} data={data} pinned={pinned}
          onOpen={(it) => navigate(`/home/card/${encodeURIComponent(itemKey(it))}`, { state: { editable: true } })} />
        {hiddenCount > 0 && (
          <button type="button" className="hw-hidden-row m-rise m-press nw" data-key="__hidden" onClick={hiddenSheet.show}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={EYE_OFF} /></svg>
            {t('hw.hidden.row', { n: hiddenCount })}
          </button>
        )}
      </div>

      {hiddenSheet.open && (
        <Sheet closing={hiddenSheet.closing} onClose={() => hiddenSheet.hide()} label={t('hw.hidden.row', { n: hiddenCount })}>
          <h2 className="rdh-sheet-title">{t('hw.hidden.row', { n: hiddenCount })}</h2>
          <p className="rdh-sheet-desc">{t('hw.hidden.desc')}</p>
          {hiddenList.map((it) => (
            <div key={itemKey(it)} className="rdh-hidden-item">
              <span className="ell">{WIDGET_DEFS[it.type].title(it, data)}</span>
              <button type="button" className="rdh-btn-soft m-press nw" onClick={() => { update((l) => ({ ...l, hidden: l.hidden.filter((k) => k !== it.type) })); if (hiddenCount === 1) hiddenSheet.hide() }}>{t('hw.hidden.restore')}</button>
            </div>
          ))}
          {hiddenTr.map((v) => (
            <div key={v.tr.uid} className="rdh-hidden-item">
              <span className="ell">{v.tr.name}</span>
              <button type="button" className="rdh-btn-soft m-press nw" onClick={() => { void setTrackerHomeHidden(v.tr.uid, false); if (hiddenCount === 1) hiddenSheet.hide() }}>{t('hw.hidden.restore')}</button>
            </div>
          ))}
          <button type="button" className="rdh-btn-ghost nw" onClick={() => hiddenSheet.hide()}>{t('hw.menu.close')}</button>
        </Sheet>
      )}
    </>
  )
}
