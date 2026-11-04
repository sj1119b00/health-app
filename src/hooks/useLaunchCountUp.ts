import { useEffect, useState } from 'react'
import { reducedMotion } from '../lib/motion'
import { useMotionVisit } from '../lib/motionVisit'
/** Presentation-only count-up on each screen visit and foreground return. */
export function useLaunchCountUp(target: number): number {
  const reduced = reducedMotion(), visit = useMotionVisit()
  const [frame, setFrame] = useState({ target, visit, k: 0 })
  const k = frame.target === target && frame.visit === visit ? frame.k : 0
  useEffect(() => {
    if (reduced) return
    let raf = 0
    const play = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame((t0) => {
        const tick = (now: number) => { const p = Math.min(1, (now - t0) / 900); setFrame({ target, visit, k: p }); if (p < 1) raf = requestAnimationFrame(tick) }
        tick(t0)
      })
    }
    play()
    const onVis = () => {
      if (document.visibilityState === 'visible') { setFrame({ target, visit, k: 0 }); play() }
      else cancelAnimationFrame(raf)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis) }
  }, [visit, reduced, target])
  return reduced ? target : Math.round(target * (1 - Math.pow(1 - k, 3)))
}
