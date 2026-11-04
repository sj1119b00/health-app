import type { Routine, RoutineExercise, Session } from '../types'

/**
 * 이전 기록에서 루틴 가져오기(목업 06) — 스냅샷 없이 과거 세션으로 루틴을 다시 만든다.
 * 건너뛴 세트는 빼고, 세트마다 무게·횟수가 다르거나 드롭이 있으면 세트별 목표(setTargets)로 그대로 옮긴다.
 */
export function routineExercisesFromSession(s: Session, restFor: (exerciseId: number) => number): RoutineExercise[] {
  const out: RoutineExercise[] = []
  for (const e of s.entries) {
    const sets = e.sets.filter((x) => x.status !== 'skipped')
    if (!sets.length || out.some((x) => x.exerciseId === e.exerciseId)) continue
    const first = sets[0]
    const uniform = sets.every((x) => x.weight === first.weight && x.reps === first.reps && !x.drops?.length)
    out.push({
      exerciseId: e.exerciseId, targetWeight: first.weight, targetReps: first.reps, targetSets: Math.min(20, sets.length), restSeconds: restFor(e.exerciseId),
      ...(uniform ? {} : { setTargets: sets.slice(0, 20).map((x) => ({ weight: x.weight, reps: x.reps, ...(x.drops?.length ? { drops: x.drops.map((d) => ({ weight: d.weight, reps: d.reps })) } : {}) })) }),
    })
  }
  return out
}

/** 지금 루틴 목록에 없는 루틴의 기록인가(보관·삭제·자유 운동) */
export function isOrphan(s: Session, active: Routine[]): boolean {
  return !active.some((r) => r.id === s.routineId)
}

/** 목록에서 같은 운동 구성은 가장 최근 기록 하나만 */
export function dedupeByComposition(sessions: Session[]): Session[] {
  const seen = new Set<string>()
  return [...sessions].sort((a, b) => b.date.localeCompare(a.date)).filter((s) => {
    const key = `${s.routineId}|${s.entries.map((e) => e.exerciseId).join(',')}`
    if (seen.has(key)) return false
    seen.add(key)
    return s.entries.some((e) => e.sets.some((x) => x.status !== 'skipped'))
  })
}
