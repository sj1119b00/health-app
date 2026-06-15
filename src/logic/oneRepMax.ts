import type { Exercise, Session, SetRecord, Settings } from '../types'
import { EPLEY_COEF, ONE_RM_MAX_REPS, DEADLIFT_CORRECTION, ISOLATION_MUSCLES } from './suggestionConstants'
import { estimateOneRmFromBody } from './bodyEstimate'

export type OneRmSource = 'manual' | 'epley' | 'body'
export interface OneRmResult { value: number; source: OneRmSource; lowConfidence: boolean }

export function epleyOneRm(weight: number, reps: number): number {
  if (reps <= 1) return weight // 1회면 그 무게 자체가 1RM
  return weight * (1 + EPLEY_COEF * reps)
}

/** 운동의 전체 이력(해당 운동 세트만)에서 수행한 세트를 모은다. */
function performedSets(exercise: Exercise, sessions: Session[]): SetRecord[] {
  const out: SetRecord[] = []
  for (const s of sessions) {
    for (const e of s.entries) {
      if (e.exerciseId !== exercise.id) continue
      for (const set of e.sets) if (set.status !== 'skipped' && set.weight > 0) out.push(set)
    }
  }
  return out
}

/**
 * 신호 우선순위: 수동 1RM > 기록(Epley) > 신체정보 추정 > 없음(null).
 */
export function resolveOneRm(exercise: Exercise, exerciseSessions: Session[], settings: Settings): OneRmResult | null {
  if (exercise.manualOneRm != null && exercise.manualOneRm > 0) {
    return { value: exercise.manualOneRm, source: 'manual', lowConfidence: false }
  }

  const isolation = ISOLATION_MUSCLES.includes(exercise.muscle)
  const isDeadlift = exercise.name.includes('데드리프트')
  const sets = performedSets(exercise, exerciseSessions)

  if (sets.length > 0) {
    const valid = sets.filter((s) => s.reps >= 1 && s.reps <= ONE_RM_MAX_REPS)
    const used = valid.length > 0 ? valid : sets // ≤10 없으면 부득이 전체 사용
    let value = Math.max(...used.map((s) => epleyOneRm(s.weight, s.reps)))
    if (isDeadlift) value *= DEADLIFT_CORRECTION
    const lowConfidence = isolation || valid.length === 0
    return { value, source: 'epley', lowConfidence }
  }

  const body = estimateOneRmFromBody(exercise.muscle, settings)
  if (body) return { value: body.value, source: 'body', lowConfidence: true }

  return null
}
