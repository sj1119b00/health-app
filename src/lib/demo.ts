import {
  importRoutines, getRoutine, saveRoutine, addSession, deleteRoutine, deleteSessionsForRoutine,
} from '../repo'

// 사용법 체험(데모): 체험용 루틴과 "어제 전부 성공한" 가짜 기록을 만들어
// 무게 자동 제안까지 한 사이클을 직접 보여준 뒤, 끝나면 흔적 없이 지운다.
const DEMO_KEY = 'health:demoRoutineId'

export const DEMO_WEIGHT = 40 // 어제 기록 무게(kg). 벤치프레스 증가폭 2.5 → 오늘 42.5 제안

export function getDemoRoutineId(): number | null {
  try {
    const v = localStorage.getItem(DEMO_KEY)
    return v ? Number(v) : null
  } catch { return null }
}

function clearDemoFlag(): void {
  try { localStorage.removeItem(DEMO_KEY) } catch { /* 무시 */ }
}

let starting: Promise<number> | null = null

/** 체험용 루틴 + 어제 기록을 만들고 루틴 id를 반환한다. 이전 체험이 남아 있으면 먼저 정리. */
export function startDemo(): Promise<number> {
  // 더블탭 등 동시 호출 시 체험 루틴이 두 개 생기지 않게 진행 중인 생성을 공유
  starting ??= doStartDemo().finally(() => { starting = null })
  return starting
}

async function doStartDemo(): Promise<number> {
  await endDemo()
  const [id] = await importRoutines([{
    name: '🧪 체험 루틴 (자동 삭제)',
    exercises: [{ name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', weight: DEMO_WEIGHT, reps: 10, sets: 2 }],
  }])
  const r = (await getRoutine(id))!
  // 체험이 늘어지지 않게 휴식은 30초로
  await saveRoutine({ ...r, exercises: r.exercises.map((e) => ({ ...e, restSeconds: 30 })) })
  await addSession({
    routineId: id,
    date: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    entries: [{
      exerciseId: r.exercises[0].exerciseId,
      targetWeight: DEMO_WEIGHT,
      targetReps: 10,
      targetSets: 2,
      sets: [
        { status: 'done', weight: DEMO_WEIGHT, reps: 10 },
        { status: 'done', weight: DEMO_WEIGHT, reps: 10 },
      ],
    }],
    note: '체험용 기록',
  })
  try { localStorage.setItem(DEMO_KEY, String(id)) } catch { /* 무시 */ }
  return id
}

/** 체험용 루틴과 기록을 모두 삭제한다. */
export async function endDemo(): Promise<void> {
  const id = getDemoRoutineId()
  if (id == null) return
  await deleteSessionsForRoutine(id)
  await deleteRoutine(id)
  clearDemoFlag()
}
