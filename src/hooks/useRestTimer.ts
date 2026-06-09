import { useCallback, useEffect, useRef, useState } from 'react'

export interface RestTimer {
  secondsLeft: number
  running: boolean
  start: (seconds: number) => void
  skip: () => void
  addTime: (seconds: number) => void
}

export function useRestTimer(onComplete: () => void): RestTimer {
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [running, setRunning] = useState(false)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  const clear = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const start = useCallback((seconds: number) => {
    clear()
    setSecondsLeft(seconds)
    setRunning(true)
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clear()
          setRunning(false)
          onCompleteRef.current()
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [clear])

  const skip = useCallback(() => {
    clear()
    setRunning(false)
    setSecondsLeft(0)
  }, [clear])

  const addTime = useCallback((seconds: number) => {
    setSecondsLeft((prev) => prev + seconds)
  }, [])

  useEffect(() => clear, [clear])

  return { secondsLeft, running, start, skip, addTime }
}
