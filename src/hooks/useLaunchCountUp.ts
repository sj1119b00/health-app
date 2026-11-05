import { useEffect, useState } from 'react'

// "앱을 켠 순간"당 1회만 굴러가게 하는 모듈 플래그.
// 페이지 로드 때 true로 시작하고, 백그라운드로 나가면 다시 무장해
// 복귀(아이폰 PWA는 페이지가 유지된 채 다시 켜짐) 때도 굴러간다.
let armed = true
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') armed = true })
}

const COUNT_MS = 900 // 운동 종료 화면(FinishCard) 카운트업과 같은 길이

/**
 * 그릿 점수 표시용 카운트업: 앱을 켤 때마다(첫 로드·백그라운드 복귀) 0→target으로 굴러간다.
 * 화면 이동으로 다시 마운트될 땐 굴러가지 않고 target 그대로. reduced-motion이면 항상 target.
 */
export function useLaunchCountUp(target: number): number {
  // jsdom엔 matchMedia가 없을 수 있어 가드 (운동 종료 화면(FinishCard)과 동일)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  // k = 진행률(0~1). 재생 대상이면 0에서 시작해 첫 페인트부터 굴러가는 모습이 보인다.
  const [k, setK] = useState(() => (armed && !reduced ? 0 : 1))

  useEffect(() => {
    if (reduced) return
    let raf = 0
    let started = false
    let done = false
    const play = () => {
      started = true
      armed = false
      setK(0)
      // t0는 rAF가 주는 타임스탬프로 잡는다(가짜 타이머에서도 일관, 운동 종료 화면(FinishCard)과 동일)
      raf = requestAnimationFrame((t0) => {
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / COUNT_MS)
          setK(p)
          if (p < 1) raf = requestAnimationFrame(tick)
          else done = true
        }
        tick(t0)
      })
    }
    if (armed) play()
    const onVis = () => { if (document.visibilityState === 'visible' && armed) play() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
      // 완주 못 하고 끊긴 재생은 소비로 치지 않는다(StrictMode 이중 마운트에서 k=0으로 멈추는 것 방지,
      // 재생 도중 화면 이동 시엔 다음 마운트에서 다시 굴러간다)
      if (started && !done) armed = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return Math.round(target * (1 - Math.pow(1 - k, 3))) // ease-out cubic (운동 종료 화면(FinishCard)과 동일)
}
