import { createContext, useContext, useEffect, useState } from 'react'
import { reducedMotion } from '../lib/motion'

export const CountUpContext = createContext(false)
const MS = 700

/**
 * 숫자 카운트업(표시만, 형식·원본 값 유지). Provider가 true가 되는 순간 0→최종값을 한 번 굴린다 —
 * 홈 카드는 화면에 처음 보일 때(WidgetGrid), 상세는 열 때. 값이 바뀌면 그 값으로 다시. 보였다 숨었다 해도 다시 굴리지 않는다.
 */
export function useCountUpText(text: string): string {
  const play = useContext(CountUpContext)
  const enabled = play && !reducedMotion() && typeof requestAnimationFrame === 'function'
  const [frame, setFrame] = useState({ text, k: 0 })
  const k = frame.text === text ? frame.k : 0
  useEffect(() => {
    if (!enabled) return
    let raf = requestAnimationFrame((t0) => {
      const tick = (now: number) => { const p = Math.min(1, (now - t0) / MS); setFrame({ text, k: p }); if (p < 1) raf = requestAnimationFrame(tick) }
      tick(t0)
    })
    return () => cancelAnimationFrame(raf)
  }, [enabled, text])
  if (!enabled || k >= 1) return text
  const m = text.match(/[\d,]*\.?\d+/)
  if (!m) return text
  const target = parseFloat(m[0].replace(/,/g, '')), decimals = (m[0].split('.')[1] ?? '').length
  const v = (target * (1 - Math.pow(1 - k, 3))).toFixed(decimals)
  const shown = m[0].includes(',') ? Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v
  return text.replace(m[0], shown)
}
