import { useEffect, useRef, useState } from 'react'

/** 열고 닫는 모션이 있는 상태(닫을 때 0.22초 내려간 뒤 사라짐). */
export function useClosable(ms = 220) {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    open, closing,
    show: () => { clearTimeout(timer.current); setClosing(false); setOpen(true) },
    hide: (after?: () => void) => {
      clearTimeout(timer.current)
      setClosing(true)
      timer.current = setTimeout(() => { setOpen(false); setClosing(false); after?.() }, ms)
    },
  }
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** 0부터 목표값까지 0.8초 동안 올라가는 숫자(동작 줄이기·꺼짐이면 바로 목표값). */
export function useCountUp(target: number, { duration = 800, delay = 120, enabled = true } = {}) {
  const animate = enabled && !reducedMotion()
  const [v, setV] = useState(animate ? 0 : target)
  useEffect(() => {
    if (!animate) return
    let raf = 0
    const t0 = performance.now() + delay
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / duration))
      setV(target * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, delay, animate])
  return animate ? v : target
}
