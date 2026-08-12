import {
  importRoutines, getRoutine, saveRoutine, addSession, deleteRoutine, deleteSessionsForRoutine,
  listRoutines,
} from '../repo'
import { t, getLang } from '../i18n'

// 사용법 체험(데모): 체험용 루틴과 "어제 운동한" 가짜 기록을 만들어
// 기록·세트 체크 한 사이클을 직접 보여준 뒤, 끝나면 흔적 없이 지운다.
const DEMO_KEY = 'health:demoRoutineId'

/** 체험용 루틴 이름(ko). 플래그가 사라져도 이 이름으로 떠돌이 체험 흔적을 찾아 지운다. */
export const DEMO_ROUTINE_NAME = '🧪 체험 루틴 (자동 삭제)'
/** 체험용 루틴 이름(en). */
export const DEMO_ROUTINE_NAME_EN = '🧪 Demo Routine (auto-deleted)'

const DEMO_WEIGHT = 40 // 어제 기록 무게(kg)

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
    name: getLang() === 'en' ? DEMO_ROUTINE_NAME_EN : DEMO_ROUTINE_NAME,
    // 운동 name은 캐논(ko) 그대로 — importRoutines가 카탈로그를 이름으로 매칭한다.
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
    note: t('demo.pastNote'),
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
