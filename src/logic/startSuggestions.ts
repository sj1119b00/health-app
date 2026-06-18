import type { Exercise, Routine, Session, Settings } from '../types'
import { suggestNextTargets } from './suggest'
import { representativeWeight } from './progression'

export interface StartSuggestionRow {
  exerciseId: number
  name: string
  baseWeight: number // 현재/원래 무게: 직전 세션 대표 무게(엔진 기준과 일치), 없으면 lastPerf·루틴 저장값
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
    if (re.setTargets && re.setTargets.length > 0) return // 세트별로 직접 정한 운동은 자동 제안 제외
    const s = sugg[i]
    if (!s || !(s.raised || s.lowered)) return
    const ex = exercisesById[re.exerciseId]
    if (!ex) return
    rows.push({
      exerciseId: re.exerciseId,
      name: ex.name,
      // 엔진이 비교한 "직전 세션" 기준과 맞춤 → 예전에 더 무겁게 든 기록 때문에 "현재>제안 ▲" 모순 방지
      baseWeight: s.lastSets && s.lastSets.length > 0
        ? representativeWeight(s.lastSets)
        : (lastPerf[re.exerciseId]?.weight ?? re.targetWeight),
      suggestedWeight: s.suggestedWeight,
      raised: s.raised,
      lowered: s.lowered,
      reason: s.reason,
      lowConfidence: s.lowConfidence,
    })
  })
  return rows
}
