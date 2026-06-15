import type { Muscle, Settings } from '../types'
import { BODY_MULT, SMM_REF_RATIO, SMM_SENSITIVITY, SMM_MAX_ADJ } from './suggestionConstants'

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x))
}

/**
 * 신체정보로 거친 시작 1RM 추정. 검증된 공식 아님 → 항상 보조·lowConfidence.
 * 체중 없으면 null. 키(heightCm)는 v1에서 사용하지 않음(수집만).
 */
export function estimateOneRmFromBody(muscle: Muscle, settings: Settings): { value: number } | null {
  const bw = settings.bodyWeightKg
  if (!bw || bw <= 0) return null
  const sexKey = settings.sex ?? 'neutral'
  let value = bw * BODY_MULT[muscle][sexKey]

  if (settings.skeletalMuscleKg && settings.skeletalMuscleKg > 0) {
    const ratio = settings.skeletalMuscleKg / bw
    const factor = clamp(1 + (ratio - SMM_REF_RATIO[sexKey]) * SMM_SENSITIVITY, 1 - SMM_MAX_ADJ, 1 + SMM_MAX_ADJ)
    value *= factor
  }
  return { value }
}
