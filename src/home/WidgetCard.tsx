import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { t } from '../i18n'
import { itemKey, type BlueprintItem } from './blueprint'
import { WIDGET_DEFS, emptyText, type HomeData } from './widgets'
import { CountUpContext } from './countUp'
import { useMotionReturn } from '../lib/motionVisit'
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
 * 카드는 방문마다 화면에 처음 보이는 순간 한 번만 옆에서 들어온다(S는 칸 쪽에서, M·L은 오른쪽에서).
 * 숫자는 0부터 올라가고 선은 그려지고 막대는 자란다 — 이것도 그 순간 한 번만.
 * 보이기 전엔 카드 안 모션을 멈춰 둔다(.hw-wait, 화면 밖이라 보이지 않음). 처음 화면에 함께 보인 카드는 차례로, 스크롤로 만난 카드는 바로.
 * 스크롤에 묶인 등장(.m-cell-*)과 공용 "보이면 다시 재생"(observeVisibleMotion)은 쓰지 않는다 — 같은 카드가 두 번 움직이고 깜빡였다.
 * 들어오는 방향·시각은 처음 보일 때 정해 기억한다 — AI가 순서를 바꾸면 카드는 다시 들어오지 않고 새 자리로 옮겨 간다(HomeGrid FLIP).
 */
export function WidgetGrid({ items, data, pinned = [], onOpen }: { items: BlueprintItem[]; data: HomeData; pinned?: string[]; onOpen: (it: BlueprintItem) => void }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<Appear>({})
  const sides = cellSides(items)
  const sidesRef = useRef(new Map<string, 'l' | 'r'>())
  useEffect(() => { sidesRef.current = new Map(items.map((it, i) => [itemKey(it), sides[i]])) })
  const wait = canWait()
  const back = useMotionReturn() // 뒤로 돌아온 홈은 숫자를 다시 굴리지 않는다(등장·그리기는 RouteFrame이 끝난 모습으로)
  const order = items.map((it) => `${itemKey(it)}:${it.size}`).join('|')
  useEffect(() => {
    const waiting = [...(gridRef.current?.querySelectorAll<HTMLElement>('.hw-cell.hw-wait') ?? [])]
    if (!waiting.length || !canWait()) return
    const io = new IntersectionObserver((entries) => {
      const keys = entries.filter((e) => e.isIntersecting).map((e) => { io.unobserve(e.target); return (e.target as HTMLElement).dataset.key! })
      if (keys.length) setShown((prev) => reveal(prev, keys, sidesRef.current))
    })
    waiting.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [order])
  return (
    <div ref={gridRef} className="hw-grid">
      {items.map((it, i) => {
        const key = itemKey(it), title = WIDGET_DEFS[it.type].title(it, data)
        // 관찰할 수 없는 환경이면 기다리지 않고 바로 보여 준다(처음 화면처럼 차례로).
        // 뒤로 돌아온 홈도 기다리지 않는다 — 숨긴 채 IO를 기다리면 전환 첫 프레임에 빈 격자가 비치고, IO가 늦으면 전환 뒤 등장이 또 돌았다(RouteFrame이 첫 페인트 전에 끝난 모습으로 정리).
        const seen = wait && !back ? shown[key] : { from: sides[i], delay: i < 6 ? 220 + i * 90 : 0 }
        const { from, delay } = seen ?? { from: sides[i], delay: 0 }
        const open = () => onOpen(it)
        return (
          <div key={key} data-key={key} data-still={pinned.includes(key) ? '' : undefined} className={`hw-cell ${it.size}${seen ? '' : ' hw-wait'}`}
            role="button" tabIndex={0} aria-label={t('rdh.w.open', { title })} onClick={open}
            onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}>
            <div className="hw-press">
              <CountUpContext.Provider value={!!seen && !back}>
                <WidgetCard item={it} data={data} pinned={pinned.includes(key)} from={from} delay={delay} />
              </CountUpContext.Provider>
            </div>
          </div>
        )
      })}
    </div>
  )
}

const canWait = () => typeof IntersectionObserver === 'function'
type Appear = Record<string, { from: 'l' | 'r'; delay: number }>
/** 방금 보인 카드의 방향·시각을 더한다. 첫 화면에 함께 보인 카드는 0.22초 뒤부터 0.09초씩 차례로, 그 뒤 스크롤로 만난 카드는 바로(함께면 0.06초씩, 최대 0.18초). */
function reveal(prev: Appear, keys: string[], sides: Map<string, 'l' | 'r'>): Appear {
  const first = !Object.keys(prev).length
  const next = { ...prev }
  keys.filter((k) => !next[k]).forEach((k, j) => { next[k] = { from: sides.get(k) ?? 'r', delay: first ? 220 + Math.min(j, 5) * 90 : Math.min(j, 3) * 60 } })
  return next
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
