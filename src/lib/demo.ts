import { deleteRoutine, deleteSessionsForRoutine, listRoutines } from '../repo'
import type { Exercise, Session } from '../types'
import type { ActiveWorkEntry } from './activeWorkout'

// ── 1분 체험: 실제 운동 화면(/workout?trial=1)의 체험 모드 ─────────────
// DB·진행 중 운동 저장소에 아무것도 만들지 않는다. 체험 루틴과 '지난번' 기록은 메모리에서만 쓰고,
// 끝내거나 나가면 그대로 사라진다(기록·통계·그릿·무게 추천 학습에 닿을 길이 없다).

/** 체험 화면 주소 */
export const TRIAL_PATH = '/workout?trial=1'
/** 체험 중 세트 사이 휴식(초). 기다리지 않고 휴식 바를 볼 수 있게 짧게. */
export const TRIAL_REST_SECONDS = 10
/** 체험 운동의 가짜 루틴 id(어디에도 저장되지 않음). 자유 운동(0)과 달라 '목표' 표시가 켜진다. */
export const TRIAL_ROUTINE_ID = -1

// 운동 name은 캐논(ko) 그대로 — 카탈로그를 이름으로 찾는다. 2+2+1세트 ≈ 1분.
const TRIAL_PLAN: { name: string; weight: number; reps: number; sets: number; last: boolean }[] = [
  { name: '벤치프레스', weight: 40, reps: 10, sets: 2, last: true },
  { name: '랫풀다운', weight: 35, reps: 10, sets: 2, last: true },
  { name: '푸쉬업', weight: 0, reps: 12, sets: 1, last: false }, // 지난 기록 없음 → '첫 도전'
]

/**
 * 체험용 운동 항목과 '어제 한' 가짜 기록(지난번·최고 칩용)을 만든다. 순수 함수 — 아무것도 저장하지 않는다.
 * 카탈로그에 없는 운동은 건너뛴다.
 */
export function buildTrial(catalog: Exercise[], now: Date): { entries: ActiveWorkEntry[]; history: Session[] } {
  const entries: ActiveWorkEntry[] = []
  const past: Session['entries'] = []
  for (const p of TRIAL_PLAN) {
    const ex = catalog.find((e) => e.name === p.name)
    if (ex?.id == null) continue
    const weight = ex.equipment === 'bodyweight' ? 0 : p.weight
    entries.push({
      exerciseId: ex.id, targetWeight: weight, targetReps: p.reps, restSeconds: TRIAL_REST_SECONDS,
      sets: Array(p.sets).fill(null),
      drafts: Array.from({ length: p.sets }, () => ({ weight, reps: p.reps })),
    })
    if (p.last) {
      past.push({
        exerciseId: ex.id, targetWeight: weight, targetReps: p.reps, targetSets: p.sets,
        sets: Array.from({ length: p.sets }, () => ({ status: 'done' as const, weight, reps: p.reps })),
      })
    }
  }
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000).toISOString()
  return { entries, history: past.length ? [{ routineId: TRIAL_ROUTINE_ID, date: yesterday, entries: past, note: '' }] : [] }
}

// ── 옛 데모(체험 루틴을 DB에 만들던 방식)의 흔적 정리 ─────────────────
// 새 체험은 아무것도 저장하지 않지만, 옛 버전에서 만든 체험 루틴·기록이 남아 있을 수 있어
// 플래그·이름으로 찾아 걸러내고(기록·통계·홈) 지운다.
const DEMO_KEY = 'health:demoRoutineId'

/** 옛 체험용 루틴 이름(ko). 플래그가 사라져도 이 이름으로 떠돌이 체험 흔적을 찾아 지운다. */
export const DEMO_ROUTINE_NAME = '🧪 체험 루틴 (자동 삭제)'
/** 옛 체험용 루틴 이름(en). */
export const DEMO_ROUTINE_NAME_EN = '🧪 Demo Routine (auto-deleted)'

export function getDemoRoutineId(): number | null {
  try {
    const v = localStorage.getItem(DEMO_KEY)
    return v ? Number(v) : null
  } catch { return null }
}

function clearDemoFlag(): void {
  try { localStorage.removeItem(DEMO_KEY) } catch { /* 무시 */ }
}

/** 옛 체험용 루틴과 기록을 모두 삭제한다. */
export async function endDemo(): Promise<void> {
  const id = getDemoRoutineId()
  if (id == null) return
  await deleteSessionsForRoutine(id)
  await deleteRoutine(id)
  clearDemoFlag()
}

/**
 * 플래그가 가리키지 않는(=진행 중이 아닌) 떠돌이 체험 루틴+기록을 이름 기준으로 정리한다.
 * 체험을 끝까지 안 했거나 플래그가 유실돼 기록에 영영 남은 경우를 자동으로 청소한다.
 * 정리한 체험 루틴 수를 반환. (진행 중인 체험은 플래그가 가리키므로 건드리지 않는다.)
 */
export async function cleanupOrphanDemos(): Promise<number> {
  const activeId = getDemoRoutineId()
  const orphans = (await listRoutines()).filter(
    (r) => [DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN].includes(r.name) && r.id !== activeId,
  )
  for (const r of orphans) {
    if (r.id == null) continue
    await deleteSessionsForRoutine(r.id)
    await deleteRoutine(r.id)
  }
  return orphans.length
}
