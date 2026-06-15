import type { Exercise, Routine, Session, SessionEntry, SetRecord, Settings } from '../types'
import { resolveOneRm } from './oneRepMax'
import { prescribe, roundToIncrement } from './prescription'
import { representativeWeight, shouldRaise } from './progression'
import { elapsedDays, detrainFactor } from './detraining'

export interface Suggestion {
  exerciseId: number
  suggestedWeight: number
  targetReps?: number
  raised: boolean
  lowered: boolean
  reason: string
  lowConfidence: boolean
  basis: 'progression' | 'detraining' | 'prescription' | 'none'
  lastSets?: SetRecord[]
  lastTargetWeight?: number
}

/** 해당 운동이 (수행 세트 1개 이상으로) 등장하는 세션을 최신순으로. */
function exerciseSessions(exerciseId: number, all: Session[]): { date: string; entry: SessionEntry }[] {
  const out: { date: string; entry: SessionEntry }[] = []
  for (const s of all) {
    const entry = s.entries.find((e) => e.exerciseId === exerciseId)
    if (entry && entry.sets.some((x) => x.status !== 'skipped')) out.push({ date: s.date, entry })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

function oneRmSuffix(exercise: Exercise, sessions: Session[], settings: Settings): string {
  const r = resolveOneRm(exercise, sessions, settings)
  return r ? ` (추정 1RM ~${Math.round(r.value)}kg)` : ''
}

export function suggestNextTargets(
  routine: Routine,
  allSessions: Session[],
  exercisesById: Record<number, Exercise>,
  settings: Settings,
  nowMs: number,
): Suggestion[] {
  return routine.exercises.map((re): Suggestion => {
    const ex = exercisesById[re.exerciseId]
    const blank: Suggestion = {
      exerciseId: re.exerciseId, suggestedWeight: re.targetWeight, raised: false, lowered: false,
      reason: '', lowConfidence: false, basis: 'none',
    }

    // 1) 맨몸 운동: 무게 제안 없음
    if (!ex || ex.equipment === 'bodyweight') {
      return { ...blank, suggestedWeight: 0, reason: '맨몸 운동이라 무게 제안이 없어요.' }
    }

    const history = exerciseSessions(re.exerciseId, allSessions)

    // 2) 기록 있음 → 점진증량 + 디트레이닝
    if (history.length > 0) {
      const newest = history[0]
      const performed = newest.entry.sets.filter((s) => s.status !== 'skipped')
      const base = representativeWeight(newest.entry.sets)
      const lastSets = newest.entry.sets
      const lastTargetWeight = newest.entry.targetWeight
      const days = elapsedDays(newest.date, nowMs)
      const factor = detrainFactor(days)

      if (factor < 1) {
        const w = Math.max(ex.incrementKg, roundToIncrement(base * factor, ex.incrementKg))
        return {
          ...blank, suggestedWeight: w, lowered: true, basis: 'detraining', lastSets, lastTargetWeight,
          reason: `${days}일 쉬었어요 → 관절 적응을 위해 직전 무게의 ${Math.round(factor * 100)}%로 시작하길 권해요.`,
        }
      }

      const raise = shouldRaise(history.map((h) => h.entry))
      if (raise) {
        // performed는 exerciseSessions 가드로 비지 않지만, 빈 배열 -Infinity 방지로 base 폴백
        const top = performed.length > 0 ? Math.max(...performed.map((s) => s.weight)) : base
        const w = roundToIncrement(top + ex.incrementKg, ex.incrementKg)
        return {
          ...blank, suggestedWeight: w, raised: true, basis: 'progression', lastSets, lastTargetWeight,
          reason: `지난 2회 모두 목표를 채웠어요 → ${ex.incrementKg}kg 올렸어요.${oneRmSuffix(ex, allSessions, settings)}`,
        }
      }
      const lowered = base < lastTargetWeight
      return {
        ...blank, suggestedWeight: base, lowered, basis: 'progression', lastSets, lastTargetWeight,
        reason: lowered
          ? '지난번 무게를 낮춰서 했어요 → 그 무게로 두었어요.'
          : '아직 2회 연속으로는 다 못 채워서 같은 무게로 둘게요.',
      }
    }

    // 3) 기록 없음 → 1RM(수동/신체정보)으로 목표별 처방
    const oneRm = resolveOneRm(ex, allSessions, settings)
    if (oneRm) {
      const { weight, reps } = prescribe(settings.goal, oneRm.value, ex.incrementKg)
      const note = oneRm.source === 'body'
        ? ' 신체정보 기반 대략적인 출발점이에요(기록이 쌓이면 더 정확해져요).'
        : oneRm.lowConfidence ? ' ⚠ 추정 정확도가 낮으니 참고만 하세요.' : ''
      return {
        ...blank, suggestedWeight: weight, targetReps: reps, basis: 'prescription', lowConfidence: oneRm.lowConfidence,
        reason: `추정 1RM ~${Math.round(oneRm.value)}kg · ${pctLabel(settings.goal)}로 계산했어요.${note}`,
      }
    }

    // 4) 아무 신호 없음
    return { ...blank, suggestedWeight: 0, reason: '기록이 쌓이면 제안할 수 있어요.' }
  })
}

function pctLabel(goal: Settings['goal']): string {
  return goal === 'strength' ? '근력 85%' : goal === 'endurance' ? '근지구력 60%' : '근비대 72%'
}
