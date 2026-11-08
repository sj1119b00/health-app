import { suggestNextTargets } from '../logic/suggest'
import { reconcileSetTargets, seedFor } from '../routineChange/plan'
import type { Exercise, Routine, RoutineExercise, Session, Settings } from '../types'

/**
 * 루틴 비교의 무게도 앱 기준(스펙 7.6). 모델이 준 무게는 기록과 맞춰 본다.
 * - 이미 하던 운동: 허용 = [최근 최고 세트 × 0.8, v2 엔진 제안 + 증가 단위 1칸]. 벗어나면 v2 제안값으로 바꾸고 adjusted에 넣는다.
 * - 처음 하는 운동: 앱 시작값(seedFor: 기구 20kg·맨몸 0kg).
 * - 바꾸지 않은 운동(평면 값이 원래와 같음): 손대지 않는다 — 원래 세트별 목표·드롭도 그대로(reconcileSetTargets).
 * - 바꾼 운동에 세트별 목표·드롭이 있었다면 새 값으로 통일(비교표가 호박색으로 드러낸다). 보정하면 모델의 세트별 목표도 버린다.
 */
export interface ClampCtx { routines: Routine[]; sessions: Session[]; exercises: Exercise[]; settings: Settings; now: number }
export interface Clamped { op: 'update' | 'create'; routineId?: number; name: string; exercises: RoutineExercise[]; adjusted: number[] }

const same = (a: RoutineExercise, b: RoutineExercise) => a.targetWeight === b.targetWeight && a.targetReps === b.targetReps && a.targetSets === b.targetSets && a.restSeconds === b.restSeconds

export function clampProposal(p: { op: 'update' | 'create'; routineId?: number; name: string; exercises: RoutineExercise[] }, ctx: ClampCtx): Clamped {
  const before = p.op === 'update' ? ctx.routines.find((r) => r.id === p.routineId)?.exercises : undefined
  const byId: Record<number, Exercise> = {}
  for (const e of ctx.exercises) if (e.id !== undefined) byId[e.id] = e
  const adjusted: number[] = []
  const exercises = p.exercises.map((e) => {
    const orig = before?.find((b) => b.exerciseId === e.exerciseId)
    if (orig && same(orig, e)) return e
    const ex = byId[e.exerciseId]
    if (!ex) return e
    const seed = seedFor(ex, ctx.sessions)
    if (seed.reps === undefined) {
      // 기록 없는 운동 — 앱 시작값
      if (e.targetWeight === seed.targetWeight) return e
      adjusted.push(e.exerciseId)
      const { setTargets: _s, ...rest } = e
      return { ...rest, targetWeight: seed.targetWeight }
    }
    const sug = suggestNextTargets({ name: '', order: 0, exercises: [e] }, ctx.sessions, byId, ctx.settings, ctx.now)[0]
    const lo = seed.targetWeight * 0.8, hi = (sug?.suggestedWeight ?? seed.targetWeight) + (ex.incrementKg || 0)
    if (e.targetWeight >= lo - 1e-9 && e.targetWeight <= hi + 1e-9) return e
    adjusted.push(e.exerciseId)
    const { setTargets: _s, ...rest } = e
    return { ...rest, targetWeight: sug?.suggestedWeight ?? seed.targetWeight }
  })
  return { op: p.op, ...(p.routineId !== undefined ? { routineId: p.routineId } : {}), name: p.name, exercises: reconcileSetTargets(before, exercises), adjusted }
}

/** 운동 시간 변화(분): 바뀐 세트 수 × (휴식 + 세트당 40초). 앱이 계산한다(시안의 "약 +5분"). */
export function extraMinutes(before: RoutineExercise[] | undefined, after: RoutineExercise[]): number {
  const cost = (list: RoutineExercise[] = []) => list.reduce((a, e) => a + e.targetSets * (e.restSeconds + 40), 0)
  return Math.round((cost(after) - cost(before)) / 60)
}
