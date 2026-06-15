import type { TrainingGoal } from '../types'
import { PRESCRIPTION } from './suggestionConstants'

/** inc 배수로 반올림. inc>0이면 최소 inc 보장(0/음수 방지). */
export function roundToIncrement(weight: number, inc: number): number {
  if (inc <= 0) return weight
  const rounded = Math.round(weight / inc) * inc
  const safe = Math.max(inc, rounded)
  // 부동소수 정리(예: 62.50000001 → 62.5)
  return Math.round(safe * 100) / 100
}

export function prescribe(goal: TrainingGoal, oneRm: number, incrementKg: number): { weight: number; reps: number } {
  const { pct, reps } = PRESCRIPTION[goal]
  return { weight: roundToIncrement(oneRm * pct, incrementKg), reps }
}
