import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { reducedMotion } from '../../lib/motion'

const MOVE_EASE = 'cubic-bezier(.22, 1, .36, 1)'
// 캔버스(WorkoutScreen.dc.html) 조립 길이: 1.5초 조립 + 마지막 카드 안착 여유
const ASM_MS = 2000

/**
 * 화면이 처음 열릴 때 1.5초 조립(위 바가 내려오고, 탭 카드가 날아들고, 세트가 맞춰진다).
 * on 동안만 조립 클래스를 붙이고(끝나면 떼서 순서가 바뀌어도 다시 재생되지 않게),
 * p(0→1)로 시계·볼륨 숫자를 올린다. 조립 중에도 모든 버튼은 누를 수 있다.
 */
export function useAssembly(active: boolean): { on: boolean; p: number } {
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle')
  const [p, setP] = useState(0)
  // 첫 그림이 그려지기 전에 조립 상태로 바꿔야 완성된 화면이 한 번 번쩍이지 않는다.
  // 동작 줄이기여도 조립 클래스는 붙인다(CSS가 이동 대신 짧은 페이드로 바꾼다). 숫자만 바로 최종값.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active && phase === 'idle') { setPhase('run'); if (reducedMotion()) setP(1) }
  }, [active, phase])
  useEffect(() => {
    if (phase !== 'run') return
    const id = setTimeout(() => setPhase('done'), ASM_MS)
    if (reducedMotion()) return () => clearTimeout(id)
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const x = Math.min(1, Math.max(0, (now - t0 - 200) / 1100))
      setP(1 - Math.pow(1 - x, 3))
      if (x < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); clearTimeout(id) }
  }, [phase])
  return { on: phase === 'run', p: phase === 'run' ? p : 1 }
}

type Row = { top: number; kind: string }
const isScriptAnim = (a: Animation) => !('animationName' in a) && !('transitionProperty' in a)

/**
 * 세트 카드 이동(FLIP): 탭·완료·되돌리기로 순서가 바뀌면 각 카드가 옛 자리에서 새 자리로 미끄러진다.
 * 캔버스 wsMove(살짝 작아졌다 1.015로 넘쳤다 제자리) + 새로 '이번 세트'가 된 카드는 파란 빛, 내려간 카드는 연파랑→흰색.
 * 목록의 직계 자식 중 data-k(운동:세트)·data-kind(sel/idle/done/edit)가 있는 것만 본다.
 * 위치는 offsetTop(레이아웃 값 — 진행 중 transform·스크롤 무시)으로 재서 이중 모션이 생기지 않는다.
 */
export function useSetFlip(listRef: RefObject<HTMLElement | null>): void {
  const prev = useRef<Map<string, Row>>(new Map())
  const prevOrder = useRef('')
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) { prev.current = new Map(); prevOrder.current = ''; return }
    const rows = (Array.from(list.children) as HTMLElement[]).filter((el) => el.dataset.k != null)
    const order = rows.map((el) => el.dataset.k).join(',')
    const changed = order !== prevOrder.current
    prevOrder.current = order
    const next = new Map<string, Row>()
    const measured = rows.map((el) => {
      const cur = { top: el.offsetTop, kind: el.dataset.kind ?? '' }
      next.set(el.dataset.k as string, cur)
      return { el, cur, was: prev.current.get(el.dataset.k as string) }
    })
    prev.current = next
    if (!changed || typeof list.animate !== 'function') return
    const reduce = reducedMotion()
    for (const { el, cur, was } of measured) {
      if (!was) continue
      const dy = was.top - cur.top
      const kindChanged = was.kind !== cur.kind
      if (Math.abs(dy) < 1 && !kindChanged) continue
      for (const a of el.getAnimations()) if (isScriptAnim(a)) a.cancel() // 겹치는 이동은 하나만
      if (reduce) { el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200 }); continue }
      el.style.zIndex = cur.kind === 'sel' ? '2' : '1'
      const a = el.animate(
        [{ transform: `translateY(${dy}px) scale(.97)` }, { transform: 'translateY(0) scale(1.015)', offset: 0.7 }, { transform: 'none' }],
        { duration: 500, easing: MOVE_EASE })
      a.onfinish = a.oncancel = () => { el.style.zIndex = '' }
      const inner = el.firstElementChild as HTMLElement | null
      if (!inner || !kindChanged) continue
      if (cur.kind === 'sel') {
        inner.animate([
          { boxShadow: '0 0 0 0 rgba(37,99,235,0)' },
          { boxShadow: '0 0 0 0 rgba(37,99,235,0)', offset: 0.4 },
          { boxShadow: '0 0 0 6px rgba(191,211,251,.9)', offset: 0.6 },
          { boxShadow: '0 16px 30px -14px rgba(37,99,235,.55)' },
        ], { duration: 700, easing: 'ease-out' })
      } else if (was.kind === 'sel' && cur.kind === 'idle') {
        inner.animate([{ background: '#dbeafe' }, { background: '#ffffff' }], { duration: 700, easing: 'ease-out' })
      }
    }
  })
}

/**
 * 운동 탭 카드 순서 이동(FLIP, 가로). 고른 운동이 맨 앞으로, 끝낸 운동은 뒤로 미끄러진다.
 * 위치는 offsetLeft(콘텐츠 기준) — 전환 때 가로 스크롤을 0으로 되돌리면 그 양을 noteScroll로 알려 준다.
 */
export function useTabFlip(rowRef: RefObject<HTMLElement | null>): (scrollBefore: number) => void {
  const prev = useRef<Map<string, number>>(new Map())
  const prevOrder = useRef('')
  const shift = useRef(0)
  useLayoutEffect(() => {
    const row = rowRef.current
    if (!row) { prev.current = new Map(); prevOrder.current = ''; return }
    const tabs = (Array.from(row.children) as HTMLElement[]).filter((el) => el.dataset.k != null)
    const order = tabs.map((el) => el.dataset.k).join(',')
    const changed = order !== prevOrder.current
    prevOrder.current = order
    const s = shift.current
    shift.current = 0
    const next = new Map<string, number>()
    const measured = tabs.map((el) => { next.set(el.dataset.k as string, el.offsetLeft); return { el, left: el.offsetLeft, was: prev.current.get(el.dataset.k as string) } })
    prev.current = next
    if (!changed || typeof row.animate !== 'function') return
    const reduce = reducedMotion()
    for (const { el, left, was } of measured) {
      if (was == null) continue
      const dx = was - s - left
      if (Math.abs(dx) < 1) continue
      for (const a of el.getAnimations()) if (isScriptAnim(a)) a.cancel()
      if (reduce) el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200 })
      else el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 420, easing: MOVE_EASE })
    }
  })
  return (scrollBefore: number) => { shift.current = scrollBefore }
}

/** 캔버스 burst(): n개 조각이 원 둘레로 퍼진다(색은 그릿 주황·파랑·초록·호박). */
export function burstPoints(n: number, spread: number) {
  const colors = ['#ea580c', '#2563eb', '#22c55e', '#fbbf24']
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const r = spread * (0.6 + ((i * 37) % 10) / 25)
    return { x: `${Math.round(Math.cos(a) * r)}px`, y: `${Math.round(Math.sin(a) * r)}px`, d: `${(i % 4) * 40}ms`, c: colors[i % 4] }
  })
}
