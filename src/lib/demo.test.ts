import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db'
import {
  ensureSettings, ensureDefaultExercises, getRoutine, countSessions, listExercises, saveRoutine, addSession,
} from '../repo'
import {
  buildTrial, endDemo, getDemoRoutineId, cleanupOrphanDemos, DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN,
  TRIAL_REST_SECONDS, TRIAL_ROUTINE_ID,
} from './demo'

beforeEach(async () => {
  await db.delete()
  await db.open()
  localStorage.clear()
  await ensureSettings()
  await ensureDefaultExercises()
})

/** 옛 버전이 만들던 체험 루틴 + 기록 1개를 흉내 낸다. */
async function seedLegacyDemo(name: string, flag: boolean): Promise<number> {
  const id = await saveRoutine({ name, order: 0, exercises: [] })
  await addSession({ routineId: id, date: new Date().toISOString(), entries: [], note: '' })
  if (flag) localStorage.setItem('health:demoRoutineId', String(id))
  return id
}

describe('1분 체험 루틴(buildTrial)', () => {
  it('짧은 루틴(2~3운동·몇 세트)과 휴식 10초를 만든다', async () => {
    const { entries } = buildTrial(await listExercises(), new Date())
    expect(entries.length).toBeGreaterThanOrEqual(2)
    expect(entries.length).toBeLessThanOrEqual(3)
    const sets = entries.reduce((a, e) => a + e.sets.length, 0)
    expect(sets).toBeLessThanOrEqual(6)
    expect(entries.every((e) => e.restSeconds === TRIAL_REST_SECONDS)).toBe(true)
    expect(entries.every((e) => e.sets.every((s) => s == null) && e.drafts?.length === e.sets.length)).toBe(true)
  })

  it('지난번 칩용 어제 기록은 메모리 값일 뿐 DB에 아무것도 만들지 않는다', async () => {
    const now = new Date()
    const { history } = buildTrial(await listExercises(), now)
    expect(history).toHaveLength(1)
    expect(history[0].routineId).toBe(TRIAL_ROUTINE_ID)
    expect(history[0].origin).toBeUndefined() // 그릿 적립 대상 아님
    expect(new Date(history[0].date).getTime()).toBeLessThan(now.getTime())
    expect(await db.routines.count()).toBe(0)
    expect(await db.sessions.count()).toBe(0)
  })

  it('카탈로그에 없는 운동은 건너뛴다', () => {
    expect(buildTrial([], new Date())).toEqual({ entries: [], history: [] })
  })
})

describe('옛 데모 흔적 정리', () => {
  it('endDemo: 플래그가 가리키는 옛 체험 루틴·기록·플래그를 모두 지운다', async () => {
    const id = await seedLegacyDemo(DEMO_ROUTINE_NAME, true)
    expect(getDemoRoutineId()).toBe(id)
    await endDemo()
    expect(await getRoutine(id)).toBeUndefined()
    expect(await countSessions(id)).toBe(0)
    expect(getDemoRoutineId()).toBeNull()
  })

  it('cleanupOrphanDemos: en 이름으로 남은 떠돌이 체험도 정리한다', async () => {
    const id = await seedLegacyDemo(DEMO_ROUTINE_NAME_EN, false)
    expect(await cleanupOrphanDemos()).toBe(1)
    expect(await getRoutine(id)).toBeUndefined()
    expect(await countSessions(id)).toBe(0)
  })
})
