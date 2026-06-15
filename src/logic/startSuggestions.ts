import type { Exercise, Routine, Session, Settings } from '../types'
import { suggestNextTargets } from './suggest'

export interface StartSuggestionRow {
  exerciseId: number
  name: string
  baseWeight: number // 현재/원래 무게: 직전 수행, 없으면 루틴 저장값
  suggestedWeight: number
  raised: boolean
  lowered: boolean
  reason: string
  lowConfidence: boolean
}

/** 엔진 결과 중 "바뀔 운동(raised/lowered)"만 모달 행으로. 없으면 빈 배열. */
export function buildStartSuggestions(
  routine: Routine,
  allSessions: Session[],
  exercisesById: Record<number, Exercise>,
  settings: Settings,
  nowMs: number,
  lastPerf: Record<number, { weight: number; reps: number }>,
): StartSuggestionRow[] {
  const sugg = suggestNextTargets(routine, allSessions, exercisesById, settings, nowMs)
  const rows: StartSuggestionRow[] = []
  routine.exercises.forEach((re, i) => {
    const s = sugg[i]
    if (!s || !(s.raised || s.lowered)) return
    const ex = exercisesById[re.exerciseId]
    if (!ex) return
    rows.push({
      exerciseId: re.exerciseId,
      name: ex.name,
      baseWeight: lastPerf[re.exerciseId]?.weight ?? re.targetWeight,
      suggestedWeight: s.suggestedWeight,
      raised: s.raised,
      lowered: s.lowered,
      reason: s.reason,
      lowConfidence: s.lowConfidence,
    })
  })
  return rows
}
