import { db } from '../db'
import { listRoutines } from '../repo'
import { getDemoRoutineId, DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN } from './demo'

const FLAG = 'health:gritOriginBackfilled'

/**
 * 그릿 기능 이전에 쌓인 진짜 운동 기록에 origin:'workout'을 일회성 백필한다.
 * - 데모(활성 데모 id 또는 이름이 DEMO_ROUTINE_NAME/DEMO_ROUTINE_NAME_EN인 루틴) 세션은 제외.
 * - origin이 이미 있는 세션은 건너뜀(멱등).
 * - 가드 플래그로 "한 번"을 못박아, 이후 추가될 못 믿을 세션의 소급 도장을 막는다(무결성).
 * @returns 도장 찍은 세션 수(플래그가 있으면 0).
 */
export async function backfillWorkoutOrigin(): Promise<number> {
  try { if (localStorage.getItem(FLAG) === '1') return 0 } catch { /* 무시 */ }

  const activeDemo = getDemoRoutineId()
  const demoIds = new Set(
    (await listRoutines())
      .filter((r) => r.id === activeDemo || [DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN].includes(r.name))
      .map((r) => r.id),
  )

  const n = await db.sessions
    .filter((s) => s.origin == null && !demoIds.has(s.routineId))
    .modify({ origin: 'workout' })

  try { localStorage.setItem(FLAG, '1') } catch { /* 무시 */ }
  return n
}
