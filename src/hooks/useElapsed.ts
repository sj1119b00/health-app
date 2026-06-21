import { useEffect, useState } from 'react'

/**
 * startedAt(ms)부터 지금까지 경과 초. 1초마다 갱신.
 * Date.now() 기준이라 백그라운드 갔다 와도(아이폰 복귀) 자동으로 맞는다.
 * startedAt이 null이면 0.
 */
export function useElapsed(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startedAt == null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [startedAt])
  if (startedAt == null) return 0
  return Math.max(0, Math.floor((now - startedAt) / 1000))
}
