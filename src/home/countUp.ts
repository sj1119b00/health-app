import { createContext, useContext, useEffect, useState, type RefObject } from 'react'
import { MOTION_VISIBLE, reducedMotion } from '../lib/motion'

export const CountUpContext = createContext(false)
const MS = 700

/** Presentation only: preserve formatting and source data. */
export function useCountUpText(text: string, ref?: RefObject<HTMLElement | null>): string {
  const play = useContext(CountUpContext)
  const enabled = play && !reducedMotion() && typeof requestAnimationFrame === 'function'
  const [frame, setFrame] = useState({ text, k: 0 })
  const k = frame.text === text ? frame.k : 0
  useEffect(() => {
    if (!enabled) return
    let raf = 0
    const start = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame((t0) => {
        const tick = (now: number) => { const p = Math.min(1, (now - t0) / MS); setFrame({ text, k: p }); if (p < 1) raf = requestAnimationFrame(tick) }
        tick(t0)
      })
    }
    const replay = () => { setFrame({ text, k: 0 }); start() }
    start()
    const el = ref?.current
    el?.addEventListener(MOTION_VISIBLE, replay)
    return () => { cancelAnimationFrame(raf); el?.removeEventListener(MOTION_VISIBLE, replay) }
  }, [enabled, text, ref])
  if (!enabled || k >= 1) return text
  const m = text.match(/[\d,]*\.?\d+/)
  if (!m) return text
  const target = parseFloat(m[0].replace(/,/g, '')), decimals = (m[0].split('.')[1] ?? '').length
  const v = (target * (1 - Math.pow(1 - k, 3))).toFixed(decimals)
  const shown = m[0].includes(',') ? Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v
  return text.replace(m[0], shown)
}
