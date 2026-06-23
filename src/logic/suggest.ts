import type { Exercise, Routine, Session, SessionEntry, SetRecord, Settings } from '../types'
import { resolveOneRm } from './oneRepMax'
import { prescribe, roundToIncrement } from './prescription'
import { workingWeight, decideProgression } from './progression'
import { elapsedDays, detrainFactor } from './detraining'
import { REP_RANGE, DELOAD_PCT } from './suggestionConstants'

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
function exerciseSessions(exerciseId: number, all: Session[]): { date: string; id?: number; entry: SessionEntry }[] {
  // 같은 날(YYYY-MM-DD) 같은 운동을 여러 번 기록해도 진행 판정에선 '하루=한 세션'으로 합친다(세트 이어붙임)
  // → "연속 2세션"이 '연속 2일'을 뜻하게(오전·오후 비교로 조기 증감 방지). 기록 화면 표시는 세션별 카드 그대로.
  const byDay = new Map<string, { date: string; id?: number; entry: SessionEntry }>()
  for (const s of all) {
    const entry = s.entries.find((e) => e.exerciseId === exerciseId)
    if (!entry || !entry.sets.some((x) => x.status !== 'skipped')) continue
    const day = s.date.slice(0, 10)
    const prev = byDay.get(day)
    if (!prev) {
      byDay.set(day, { date: s.date, id: s.id, entry })
    } else {
      // 같은 날 두 번째 기록: 세트를 합치고, 더 늦은 시각/큰 id를 대표로.
      const later = s.date > prev.date || (s.date === prev.date && (s.id ?? 0) > (prev.id ?? 0))
      byDay.set(day, {
        date: later ? s.date : prev.date,
        id: later ? s.id : prev.id,
        entry: { ...prev.entry, sets: [...prev.entry.sets, ...entry.sets] },
      })
    }
  }
  // 같은 날짜(또는 날짜만 있는 옛 기록)의 동점은 삽입 id 내림차순으로 결정적 정렬.
  return [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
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
      const base = workingWeight(newest.entry.sets)
      const lastSets = newest.entry.sets
      const lastTargetWeight = newest.entry.targetWeight
      const days = elapsedDays(newest.date, nowMs)
      const factor = detrainFactor(days)

      // 장기 휴식: 디트레이닝 감량이 먼저(아래 점진 판정의 "오래된 기록" 가드도 겸한다).
      if (factor < 1) {
        const w = Math.max(ex.incrementKg, roundToIncrement(base * factor, ex.incrementKg))
        return {
          ...blank, suggestedWeight: w, lowered: true, basis: 'detraining', lastSets, lastTargetWeight,
          reason: `${days}일 쉬었어요 → 관절 적응을 위해 직전 무게의 ${Math.round(factor * 100)}%로 시작하길 권해요.`,
        }
      }

      // 기록 기반 자가학습 더블 프로그레션 (세션 저장 목표값 의존 X — 자유운동에선 가짜라서).
      // 목표별 반복수 범위로 판정(근력 저반복도 정상 동작).
      const d = decideProgression(history, ex.incrementKg, REP_RANGE[settings.goal])
      if (d.kind === 'deload') {
        const reason = d.reason === 'returned'
          ? `오랜만에 복귀했네요 → 가볍게 ${d.weight}kg부터 다시 쌓아가요.`
          : d.reason === 'stuck'
            ? `이 무게가 아직 버거워 보여요(${d.lastReps}회) → ${d.weight}kg로 살짝 낮춰 반복수부터 쌓아요.`
            : `이 무게에서 반복수가 줄고 있어요 → 약 ${Math.round(DELOAD_PCT * 100)}% 낮춰(${d.weight}kg) 폼을 다지고 다시 올려요.`
        return {
          ...blank, suggestedWeight: d.weight, lowered: true, basis: 'progression',
          lowConfidence: d.lowConfidence, lastSets, lastTargetWeight, reason,
        }
      }
      if (d.kind === 'bump') {
        return {
          ...blank, suggestedWeight: d.weight, raised: true, targetReps: d.repsReset, basis: 'progression',
          lowConfidence: d.lowConfidence, lastSets, lastTargetWeight,
          reason: `${base}kg에서 ${d.lastReps}회로 정체됐어요(당신의 증량 기준 약 ${d.ceiling}회) → ${ex.incrementKg}kg 올려요. 이 무게에 익숙해지면 또 올려드릴게요.${oneRmSuffix(ex, allSessions, settings)}`,
        }
      }
      // build/hold — 천장 전이거나 같은무게 기록 부족: 반복수부터 쌓기.
      return {
        ...blank, suggestedWeight: base, basis: 'progression', targetReps: d.ceiling,
        lowConfidence: d.lowConfidence, lastSets, lastTargetWeight,
        reason: d.lastReps == null
          ? `이 무게 기록이 더 쌓이면 정확해져요 — 우선 반복수를 늘려봐요(목표 ${d.ceiling}회).`
          : `아직 증량 기준(${d.ceiling}회)엔 못 미쳤어요 → 무게는 그대로, 반복수를 더 늘려봐요.`,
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
