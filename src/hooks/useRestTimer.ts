import { useCallback, useEffect, useRef, useState } from 'react'

export interface RestTimer {
  secondsLeft: number
  /** 이번 휴식의 총 시간(초). 진행 링 채움 비율 계산용. +30초·복원 시 갱신. */
  total: number
  running: boolean
  endsAt: number | null
  start: (seconds: number) => void
  /** 저장된 종료 시각으로 재개(앱 재시작 복원용). 이미 지난 시각이면 무시. */
  resume: (endsAt: number) => void
  skip: () => void
  addTime: (seconds: number) => void
}

const remaining = (endsAt: number) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))

// 종료 시각(timestamp) 기준으로 동작 → 백그라운드/앱 종료 후 다시 열어도 남은 시간이 정확하다.
export function useRestTimer(onComplete: () => void): RestTimer {
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [total, setTotal] = useState(0)
  const [running, setRunning] = useState(false)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const endsAtRef = useRef<number | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => { onCompleteRef.current = onComplete }, [onComplete])

  const clear = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const finish = useCallback(() => {
    clear()
    endsAtRef.current = null
    setSecondsLeft(0)
    setTotal(0)
    setRunning(false)
    setEndsAt(null)
    onCompleteRef.current()
  }, [clear])

  const begin = useCallback((end: number) => {
    clear()
    endsAtRef.current = end
    setEndsAt(end)
    setRunning(true)
    setSecondsLeft(remaining(end))
    setTotal(remaining(end))
    intervalRef.current = setInterval(() => {
      const left = remaining(end)
      // 부수효과를 setState 업데이터 밖에서 실행(StrictMode 안전)
      if (left <= 0) finish()
      else setSecondsLeft(left)
    }, 500)
  }, [clear, finish])

  const start = useCallback((seconds: number) => begin(Date.now() + seconds * 1000), [begin])

  const resume = useCallback((end: number) => {
    if (remaining(end) > 0) begin(end)
  }, [begin])

  const skip = useCallback(() => {
    clear()
    endsAtRef.current = null
    setRunning(false)
    setEndsAt(null)
    setSecondsLeft(0)
    setTotal(0)
  }, [clear])

  const addTime = useCallback((seconds: number) => {
    const base = endsAtRef.current ?? Date.now()
    begin(base + seconds * 1000)
  }, [begin])

  // 백그라운드에서 돌아오면 즉시 재계산.
  // 백그라운드에 있는 동안 0초를 지났다면(타이머가 멈춰 못 울린 경우) 복귀 즉시 완료 처리해서 띡 소리를 낸다.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !endsAtRef.current) return
      const left = remaining(endsAtRef.current)
      if (left <= 0) finish()
      else setSecondsLeft(left)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [finish])

  useEffect(() => clear, [clear])

  return { secondsLeft, total, running, endsAt, start, resume, skip, addTime }
}
