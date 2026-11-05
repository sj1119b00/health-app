import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import { t } from '../i18n'
import { itemKey, type BlueprintItem } from './blueprint'
import { WIDGET_DEFS, emptyText, type HomeData } from './widgets'
import { CountUpContext } from './countUp'
import './home-widgets.css'

const PIN = 'M9 4h6l-1 5 4 3v2H6v-2l4-3zM12 14v6'

/**
 * 위젯 카드 한 장(캔버스 Widget.dc.html) — 겉면은 제목·작은 라벨·숫자·그림까지(AI 문장 없음).
 * from·delay = 홈에 처음 그려질 때 옆에서 밀려 들어오는 방향과 시작 시각.
 * 기록이 모자라 그릴 수 없으면 카드는 그대로 두고 안에 빈 상태 안내를 보인다(홈은 25종을 늘 모두 보여 준다).
 */
export function WidgetCard({ item, data, pinned, hideHead, from = 'r', delay = 0 }: { item: BlueprintItem; data: HomeData; pinned?: boolean; hideHead?: boolean; from?: 'l' | 'r'; delay?: number }) {
  const def = WIDGET_DEFS[item.type]
  const ok = def.ok(item, data)
  const sub = ok ? def.sub?.(item, data) : null
  return (
    <article className={`hw-card ${item.size} hw-in-${from}`} style={{ '--b': `${delay}ms` } as CSSProperties}>
      {!hideHead && <div className="hw-head">
        <span className="hw-title ell">
          {pinned && <span className="hw-pin" role="img" aria-label={t('hw.pinned')}><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={PIN} /></svg></span>}
          {def.title(item, data)}
        </span>
        {sub && <span className={`hw-sub nw ${sub.tone ?? ''}`}>{sub.text}</span>}
      </div>}
      <div className="hw-body">{ok ? def.body(item, data)
        : <div className="hw-fill center hw-empty hw-w-fade"><span className="hw-note dim">{emptyText(item.type)}</span></div>}</div>
    </article>
  )
}

/**
 * 홈 위젯 2열 격자(캔버스 App.dc.html 홈). S = 반 칸, M·L = 한 줄.
 * 첫 6장은 차례로 옆에서 들어오고, 그 아래는 스크롤해 보일 때 왼쪽·오른쪽에서 하나씩 들어온다(.m-cell-l/r).
 * 숫자는 0부터 올라가고 선은 그려지고 막대는 자란다.
 * 들어오는 방향·시각은 카드가 처음 보일 때 한 번 정한다 — AI가 순서를 바꾸면 카드는 다시 들어오지 않고 새 자리로 옮겨 간다(HomeGrid FLIP).
 */
export function WidgetGrid({ items, data, pinned = [], onOpen }: { items: BlueprintItem[]; data: HomeData; pinned?: string[]; onOpen: (it: BlueprintItem) => void }) {
  // 처음 보인 카드의 방향·시각을 기억한다. 새 카드가 생기면 렌더 중에 상태를 맞춘다(React 권장 패턴 — ref를 렌더 중 읽지 않음).
  const [first, setFirst] = useState(() => firstAppearance(items, {}))
  const next = firstAppearance(items, first)
  if (next !== first) setFirst(next)
  return (
    <CountUpContext.Provider value>
      <div className="hw-grid">
        {items.map((it) => {
          const key = itemKey(it), title = WIDGET_DEFS[it.type].title(it, data)
          const { from, delay } = next[key]
          const open = () => onOpen(it)
          return (
            <div key={key} data-key={key} data-still={pinned.includes(key) ? '' : undefined} className={`hw-cell ${it.size} m-cell-${from}`}
              role="button" tabIndex={0} aria-label={t('rdh.w.open', { title })} onClick={open}
              onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}>
              <div className="hw-press">
                <WidgetCard item={it} data={data} pinned={pinned.includes(key)} from={from} delay={delay} />
              </div>
            </div>
          )
        })}
      </div>
    </CountUpContext.Provider>
  )
}

type Appear = Record<string, { from: 'l' | 'r'; delay: number }>
/** 아직 기억에 없는 카드만 지금 자리 기준으로 방향·시각을 정해 더한다(없으면 같은 객체를 돌려줘 다시 그리지 않는다). */
function firstAppearance(items: BlueprintItem[], seen: Appear): Appear {
  const sides = cellSides(items)
  let out = seen
  items.forEach((it, i) => {
    const key = itemKey(it)
    if (out[key]) return
    if (out === seen) out = { ...seen }
    out[key] = { from: sides[i], delay: i < 6 ? 220 + i * 90 : 0 }
  })
  return out
}

/** S 카드는 왼쪽 칸이면 왼쪽에서, 오른쪽 칸이면 오른쪽에서 들어온다. M·L은 오른쪽에서. */
function cellSides(items: BlueprintItem[]): ('l' | 'r')[] {
  const out: ('l' | 'r')[] = []
  let col = 0
  for (const it of items) {
    const isS = it.size === 's'
    out.push(isS && col === 0 ? 'l' : 'r')
    col = isS ? (col + 1) % 2 : 0
  }
  return out
}
