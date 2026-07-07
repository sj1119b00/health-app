import type { Exercise, Routine, Session, SessionEntry, SetRecord, Settings } from '../types'
import { resolveOneRm } from './oneRepMax'
import { prescribe, roundToIncrement } from './prescription'
import { workingWeight, decideProgression } from './progression'
import { elapsedDays, detrainFactor } from './detraining'
import { REP_RANGE, DETRAIN_GRACE_DAYS } from './suggestionConstants'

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
  /** §4.2: 부위는 계속 훈련 중인데 이 종목만 오래됐을 때 카드에 보일 중립 한 줄(무게 안 바꿈, 모달 비노출). */
  contextNote?: string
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

/** 이 부위를 (어떤 종목으로든) 마지막으로 훈련한 세션 날짜. 기록 없으면 null. */
function muscleLastDate(
  muscle: Exercise['muscle'], all: Session[], exercisesById: Record<number, Exercise>,
): string | null {
  let latest: string | null = null
  for (const s of all) {
    if (latest != null && s.date <= latest) continue
    const hit = s.entries.some((e) =>
      exercisesById[e.exerciseId]?.muscle === muscle && e.sets.some((x) => x.status !== 'skipped'))
    if (hit) latest = s.date
  }
  return latest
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
      const range = REP_RANGE[settings.goal]

      // 장기 휴식: 디트레이닝 감량이 먼저(아래 점진 판정의 "오래된 기록" 가드도 겸한다).
      if (factor < 1) {
        // §4.2 부위 게이트: 디트레이닝(근력 손실)은 "부위 미사용"에서 온다. 같은 부위를 다른
        // 종목으로 계속 훈련했다면(벤치 → 3주 덤벨프레스 → 벤치 복귀) 감량 근거가 없다.
        const mLast = muscleLastDate(ex.muscle, allSessions, exercisesById)
        const muscleDays = mLast != null ? elapsedDays(mLast, nowMs) : days
        if (muscleDays <= DETRAIN_GRACE_DAYS) {
          // 부위는 활동 중 · 이 종목 기록만 오래됨 → 감량도, 오래된 reps 추세로 한 증량/디로드
          // 자동판정도 보류. 지난 무게 그대로 미리채우고 카드에 중립 한 줄만(모달 안 띄움).
          return {
            ...blank, suggestedWeight: base, basis: 'progression', lowConfidence: true,
            lastSets, lastTargetWeight,
            contextNote: `${ex.muscle} 계속 훈련 중 · 지난 ${base}kg 유지`,
          }
        }
        const w = Math.max(ex.incrementKg, roundToIncrement(base * factor, ex.incrementKg))
        const lowered = w < base // 반올림 결과가 같은 무게면 감량 아님(P2-8)
        return {
          ...blank, suggestedWeight: w, lowered, basis: 'detraining', lastSets, lastTargetWeight,
          targetReps: range.lo, // 복귀는 목표범위 바닥부터 재빌드(P2-7)
          reason: lowered
            // %는 반올림된 실제 무게 기준으로(P2-9: 문구·숫자 불일치 방지)
            ? `${days}일 쉬었어요 → 관절 적응을 위해 직전 무게의 ${Math.round((w / base) * 100)}%(${w}kg)로 시작하길 권해요.`
            : `${days}일 쉬었어요 → 무게는 지난번 그대로, 가볍게 몸 풀고 시작해요.`,
        }
      }

      // 기록 기반 자가학습 더블 프로그레션 (세션 저장 목표값 의존 X — 자유운동에선 가짜라서).
      // 목표별 반복수 범위로 판정(근력 저반복도 정상 동작).
      const d = decideProgression(history, ex.incrementKg, range)
      if (d.kind === 'deload') {
        const dropPct = Math.round((1 - d.weight / base) * 100) // 실제 반올림 무게 기준(P2-9)
        const reason = d.reason === 'returned'
          ? `오랜만에 복귀했네요 → 가볍게 ${d.weight}kg부터 다시 쌓아가요.`
          : d.reason === 'stuck'
            ? `이 무게가 아직 버거워 보여요(${d.lastReps}회) → ${d.weight}kg로 살짝 낮춰 반복수부터 쌓아요.`
            : `이 무게에서 반복수가 줄고 있어요 → 약 ${dropPct}% 낮춰(${d.weight}kg) 폼을 다지고 다시 올려요.`
        return {
          ...blank, suggestedWeight: d.weight, lowered: true, basis: 'progression',
          targetReps: Math.min(range.lo, d.ceiling), // 바닥부터 재빌드(§4.1, 저반복 패턴이면 그 천장)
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

    // 3) 기록 없음 → 신체정보 추정 1RM으로 목표별 처방
    const oneRm = resolveOneRm(ex, allSessions, settings)
    if (oneRm) {
      const { weight, reps } = prescribe(settings.goal, oneRm.value, ex.incrementKg)
      return {
        ...blank, suggestedWeight: weight, targetReps: reps, basis: 'prescription', lowConfidence: oneRm.lowConfidence,
        reason: `추정 1RM ~${Math.round(oneRm.value)}kg · ${pctLabel(settings.goal)}로 계산했어요. 신체정보 기반 대략적인 출발점이에요(기록이 쌓이면 더 정확해져요).`,
      }
    }

    // 4) 아무 신호 없음
    return { ...blank, suggestedWeight: 0, reason: '기록이 쌓이면 제안할 수 있어요.' }
  })
}

function pctLabel(goal: Settings['goal']): string {
  return goal === 'strength' ? '근력 85%' : goal === 'endurance' ? '근지구력 60%' : '근비대 72%'
}
