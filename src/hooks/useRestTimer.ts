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
  const remainingRef = useRef(0)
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
    remainingRef.current = seconds
    setSecondsLeft(seconds)
    setRunning(true)
    intervalRef.current = setInterval(() => {
      // Decrement outside of any setState updater so no side effects run
      // during React's render phase (safe under StrictMode double-invoke).
      remainingRef.current -= 1
      if (remainingRef.current <= 0) {
        clear()
        remainingRef.current = 0
        setSecondsLeft(0)
        setRunning(false)
        onCompleteRef.current()
      } else {
        setSecondsLeft(remainingRef.current)
      }
    }, 1000)
  }, [clear])

  const skip = useCallback(() => {
    clear()
    remainingRef.current = 0
    setRunning(false)
    setSecondsLeft(0)
  }, [clear])

  const addTime = useCallback((seconds: number) => {
    remainingRef.current += seconds
    setSecondsLeft(remainingRef.current)
  }, [])

  useEffect(() => clear, [clear])

  return { secondsLeft, running, start, skip, addTime }
}
