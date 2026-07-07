import type { Exercise, Routine, Session, Settings } from '../types'
import { suggestNextTargets } from './suggest'
import { representativeWeight } from './progression'

export interface StartSuggestionRow {
  exerciseId: number
  name: string
  baseWeight: number // 현재/원래 무게: 직전 세션 대표 무게(엔진 기준과 일치), 없으면 lastPerf·루틴 저장값
  suggestedWeight: number
  targetReps?: number // 엔진이 정한 목표 횟수(§4.1: 무게와 한 쌍으로 노출·적용)
  raised: boolean
  lowered: boolean
  reason: string
  lowConfidence: boolean
}

export interface StartSuggestions {
  rows: StartSuggestionRow[]
  /** §4.2: 운동 카드에 보일 중립 한 줄(운동ID→문구). 무게 안 바꾸는 정보라 모달엔 안 띄운다. */
  cardNotes: Record<number, string>
}

/** 엔진 결과 중 "바뀔 운동(raised/lowered)"은 모달 행으로, 중립 맥락(contextNote)은 카드 노트로. */
export function buildStartSuggestions(
  routine: Routine,
  allSessions: Session[],
  exercisesById: Record<number, Exercise>,
  settings: Settings,
  nowMs: number,
  lastPerf: Record<number, { weight: number; reps: number }>,
): StartSuggestions {
  const sugg = suggestNextTargets(routine, allSessions, exercisesById, settings, nowMs)
  const rows: StartSuggestionRow[] = []
  const cardNotes: Record<number, string> = {}
  routine.exercises.forEach((re, i) => {
    if (re.setTargets && re.setTargets.length > 0) return // 세트별로 직접 정한 운동은 자동 제안 제외
    const s = sugg[i]
    if (!s) return
    if (s.contextNote) cardNotes[re.exerciseId] = s.contextNote
    if (!(s.raised || s.lowered)) return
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
      targetReps: s.targetReps,
      raised: s.raised,
      lowered: s.lowered,
      reason: s.reason,
      lowConfidence: s.lowConfidence,
    })
  })
  return { rows, cardNotes }
}
