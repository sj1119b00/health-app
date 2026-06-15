import { DETRAIN_GRACE_DAYS, DETRAIN_PER_WEEK, DETRAIN_MAX } from './suggestionConstants'

export function elapsedDays(lastDateIso: string, nowMs: number): number {
  const last = Date.parse(lastDateIso)
  return Math.floor((nowMs - last) / (24 * 3600 * 1000))
}

/** 경과일 → 무게 곱 계수(≤1). 임계(21일) 이하면 1. 초과 시 주당 2.5% 감량, 최대 −20%. */
export function detrainFactor(days: number): number {
  if (days <= DETRAIN_GRACE_DAYS) return 1
  const weeks = Math.ceil(days / 7)
  const graceWeeks = Math.ceil(DETRAIN_GRACE_DAYS / 7) // 임계 주수를 상수에서 유도
  const reduction = Math.min(DETRAIN_MAX, (weeks - graceWeeks) * DETRAIN_PER_WEEK)
  return 1 - Math.max(0, reduction)
}
