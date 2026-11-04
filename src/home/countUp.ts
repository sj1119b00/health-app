import { createContext, useContext, useEffect, useState } from 'react'
import { reducedMotion } from '../lib/motion'

/**
 * 숫자 카운트업(목업 08 ⑤). 새 배치가 처음 보이는 순간·카드 상세를 열 때만 Provider가 true를 준다.
 * 마운트 때 한 번 0→최종값(700ms ease-out-cubic). 소수 자릿수·천단위 쉼표 유지, 숫자 폭은 tabular라 흔들리지 않는다.
 */
export const CountUpContext = createContext(false)
const MS = 700

export function useCountUpText(text: string): string {
  const play = useContext(CountUpContext)
  const [k, setK] = useState(() => (play && !reducedMotion() && typeof requestAnimationFrame === 'function' && /\d/.test(text) ? 0 : 1))
  useEffect(() => {
    if (k >= 1) return
    let raf = 0
    raf = requestAnimationFrame((t0) => {
      const tick = (now: number) => { const p = Math.min(1, (now - t0) / MS); setK(p); if (p < 1) raf = requestAnimationFrame(tick) }
      tick(t0)
    })
    return () => cancelAnimationFrame(raf)
    // 마운트 때 한 번만 굴린다(값이 바뀌어도 다시 굴리지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (k >= 1) return text
  const m = text.match(/[\d,]*\.?\d+/)
  if (!m) return text
  const target = parseFloat(m[0].replace(/,/g, '')), decimals = (m[0].split('.')[1] ?? '').length
  const v = (target * (1 - Math.pow(1 - k, 3))).toFixed(decimals)
  const shown = m[0].includes(',') ? Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v
  return text.replace(m[0], shown)
}
