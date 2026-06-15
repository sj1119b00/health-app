import type { SessionEntry, SetRecord } from '../types'
import { PROGRESSION_CONSECUTIVE } from './suggestionConstants'

/** 실제로 가장 많이 든 무게(동률이면 높은 쪽). 수행 세트만 대상. */
export function representativeWeight(sets: SetRecord[]): number {
  const performed = sets.filter((s) => s.status !== 'skipped')
  const counts = new Map<number, number>()
  for (const s of performed) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1)
  let best = 0
  let bestCount = -1
  for (const [w, c] of counts) {
    if (c > bestCount || (c === bestCount && w > best)) { best = w; bestCount = c }
  }
  return best
}

/** 모든 세트를 목표 무게·횟수 이상으로, 스킵 없이, 목표 세트 수만큼 완수했는가. */
export function metTarget(entry: SessionEntry): boolean {
  return (
    entry.sets.length === entry.targetSets &&
    entry.sets.every((s) => s.status !== 'skipped' && s.weight >= entry.targetWeight && s.reps >= entry.targetReps)
  )
}

/** 최신순 엔트리 배열에서 최근 N회 연속 목표 달성이면 증량. */
export function shouldRaise(entriesNewestFirst: SessionEntry[]): boolean {
  if (entriesNewestFirst.length < PROGRESSION_CONSECUTIVE) return false
  return entriesNewestFirst.slice(0, PROGRESSION_CONSECUTIVE).every(metTarget)
}
