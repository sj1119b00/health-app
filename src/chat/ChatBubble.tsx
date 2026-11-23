import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { useAIStatus } from '../home/useAIReady'
import { chatPeek, useChatChanges } from './live'
import './chat.css'

/**
 * 떠 있는 채팅 버튼(2026-11-22): AI를 쓸 수 있으면 앱의 모든 화면 위에 떠 있고, 누르면 채팅 화면 — 하던 대화가 있으면 그대로 이어진다.
 * 끌어서 옮길 수 있고 놓으면 가까운 옆 가장자리에 붙는다(자리는 기기에 기억). 채팅 화면·첫 실행 안내 화면, 그리고 입력 칸에 적는 동안은 숨는다.
 */
const POS_KEY = 'gritset.chatBubble.pos.v1'
const SIZE = 56, EDGE = 12, TOP = 72, BOTTOM = 96, DRAG = 6
// 숨는 곳: 채팅 화면 자체, 처음 언어 고르기·사용 설명서
const HIDDEN = (p: string) => p.startsWith('/ai-chat') || p === '/language' || p === '/guide'

type Pos = { side: 'l' | 'r'; y: number }
const clampY = (y: number) => Math.min(Math.max(y, TOP), Math.max(TOP, window.innerHeight - SIZE - BOTTOM))
function loadPos(): Pos {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as Pos | null
    if (v && (v.side === 'l' || v.side === 'r') && typeof v.y === 'number') return { side: v.side, y: clampY(v.y) }
  } catch { /* 처음 자리로 */ }
  // 처음 자리: 오른쪽, 하단 바·식단 + 버튼·운동 화면 아래 버튼과 겹치지 않게 넉넉히 위
  return { side: 'r', y: clampY(window.innerHeight - SIZE - 260) }
}
const sideX = (side: Pos['side']) => (side === 'l' ? EDGE : (document.documentElement.clientWidth || window.innerWidth) - SIZE - EDGE)

export function ChatBubble() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const ai = useAIStatus() === 'ready'
  useChatChanges()
  const peek = chatPeek()
  const [pos, setPos] = useState<Pos>(loadPos)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false) // 끌다 놓은 직후 따라오는 클릭은 열기가 아니다
  // 입력 칸에 적는 동안은 숨는다(칸을 가리지 않게 — 키보드가 올라오면 어차피 자리가 없다)
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const field = (el: EventTarget | null) => el instanceof HTMLElement && (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select') || el.isContentEditable)
    const onIn = (e: FocusEvent) => setTyping(field(e.target))
    const onOut = (e: FocusEvent) => setTyping(field(e.relatedTarget))
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut) }
  }, [])
  // 화면 크기가 바뀌면(회전 등) 오른쪽 자리를 다시 셈한다
  const [, setW] = useState(0)
  useEffect(() => {
    const onResize = () => { setW(window.innerWidth); setPos((p) => ({ ...p, y: clampY(p.y) })) }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  if (!ai || typing || HIDDEN(pathname)) return null

  const onDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    start.current = { px: e.clientX, py: e.clientY, x: sideX(pos.side), y: pos.y, moved: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = start.current
    if (!s) return
    const dx = e.clientX - s.px, dy = e.clientY - s.py
    if (!s.moved && Math.hypot(dx, dy) < DRAG) return
    s.moved = true
    setDrag({ x: s.x + dx, y: s.y + dy })
  }
  const onUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = start.current
    start.current = null
    if (!s?.moved) return
    dragged.current = true
    const vw = document.documentElement.clientWidth || window.innerWidth
    const next: Pos = { side: e.clientX < vw / 2 ? 'l' : 'r', y: clampY(s.y + (e.clientY - s.py)) }
    setDrag(null)
    setPos(next)
    try { localStorage.setItem(POS_KEY, JSON.stringify(next)) } catch { /* 다음엔 처음 자리 */ }
  }
  const onClick = () => {
    if (dragged.current) { dragged.current = false; return }
    navigate('/ai-chat')
  }

  const x = drag ? drag.x : sideX(pos.side), y = drag ? drag.y : pos.y
  return (
    <div className={`rdc-bubble-pos${drag ? ' dragging' : ''}`} style={{ transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)` }}>
    <button type="button" className={`rdc-bubble m-pop${peek?.busy ? ' busy' : ''}`}
      aria-label={t(peek ? 'rdc.bubble.resume' : 'rdc.bubble.open')}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { start.current = null; setDrag(null) }}
      onClick={onClick}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 18l-1 3 4-1.5A8 8 0 1 0 4 12c0 1.5.4 2.9 1 4.1" /></svg>
      {peek && <span className="rdc-bubble-dot" aria-hidden="true" />}
    </button>
    </div>
  )
}
