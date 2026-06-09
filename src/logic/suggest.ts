import type { Exercise, Routine, Session, SetRecord } from '../types'

export interface Suggestion {
  exerciseId: number
  suggestedWeight: number
  raised: boolean
  lowered: boolean
  lastSets?: SetRecord[]
  lastTargetWeight?: number
}

/** 실제로 가장 많이 든 무게(동률이면 높은 쪽). */
function representativeWeight(sets: SetRecord[]): number {
  const counts = new Map<number, number>()
  for (const s of sets) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1)
  let best = 0
  let bestCount = -1
  for (const [w, c] of counts) {
    if (c > bestCount || (c === bestCount && w > best)) {
      best = w
      bestCount = c
    }
  }
  return best
}

/**
 * 다음 세션 목표 제안. 실제 수행한 무게를 기준으로 한다.
 * - 모든 세트를 목표 무게·횟수 이상으로 완수 → 실제 최고 무게 + 증가폭(올림 제안)
 * - 일부 미달/감량 → 실제로 가장 많이 든 무게로 제안(내려갔으면 내림 반영)
 * - 맨몸/기록 없음 → 루틴 기준값 유지
 */
export function suggestNextTargets(
  routine: Routine,
  lastSession: Session | null,
  exercisesById: Record<number, Exercise>,
): Suggestion[] {
  return routine.exercises.map((re) => {
    const ex = exercisesById[re.exerciseId]
    let suggestedWeight = re.targetWeight
    let raised = false
    let lowered = false
    let lastSets: SetRecord[] | undefined
    let lastTargetWeight: number | undefined

    const lastEntry = lastSession?.entries.find((e) => e.exerciseId === re.exerciseId)
    if (lastEntry) {
      lastSets = lastEntry.sets
      lastTargetWeight = lastEntry.targetWeight
    }

    if (ex && ex.equipment !== 'bodyweight' && lastEntry) {
      const performed = lastEntry.sets.filter((s) => s.status !== 'skipped')
      if (performed.length === 0) {
        suggestedWeight = lastEntry.targetWeight
      } else {
        const metAll =
          lastEntry.sets.length === lastEntry.targetSets &&
          lastEntry.sets.every(
            (s) => s.status !== 'skipped' && s.weight >= lastEntry.targetWeight && s.reps >= lastEntry.targetReps,
          )
        if (metAll) {
          suggestedWeight = Math.max(...performed.map((s) => s.weight)) + ex.incrementKg
          raised = true
        } else {
          suggestedWeight = representativeWeight(performed)
          lowered = suggestedWeight < lastEntry.targetWeight
        }
      }
    }

    return { exerciseId: re.exerciseId, suggestedWeight, raised, lowered, lastSets, lastTargetWeight }
  })
}
