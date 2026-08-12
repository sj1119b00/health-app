import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db'
import {
  ensureSettings, ensureDefaultExercises, getRoutine, getLatestSession, countSessions, listExercises,
} from '../repo'
import { startDemo, endDemo, getDemoRoutineId, cleanupOrphanDemos, DEMO_ROUTINE_NAME_EN } from './demo'

beforeEach(async () => {
  await db.delete()
  await db.open()
  localStorage.clear()
  await ensureSettings()
  await ensureDefaultExercises()
})

describe('사용법 체험(데모)', () => {
  it('startDemo: 체험 루틴과 어제 all-done 기록을 만든다', async () => {
    const id = await startDemo()
    expect(getDemoRoutineId()).toBe(id)

    const r = (await getRoutine(id))!
    expect(r.exercises).toHaveLength(1)
    expect(r.exercises[0].restSeconds).toBe(30)

    const last = await getLatestSession(id)
    expect(last?.entries[0].sets.every((s) => s.status === 'done')).toBe(true)
  })

  it('endDemo: 체험 루틴·기록·플래그를 모두 정리한다', async () => {
    const id = await startDemo()
    expect(await countSessions(id)).toBe(1)

    await endDemo()
    expect(await getRoutine(id)).toBeUndefined()
    expect(await countSessions(id)).toBe(0)
    expect(getDemoRoutineId()).toBeNull()
  })

  it('startDemo 재실행: 이전 체험을 정리하고 새로 만든다', async () => {
    const id1 = await startDemo()
    const id2 = await startDemo()
    expect(id2).not.toBe(id1)
    expect(await getRoutine(id1)).toBeUndefined()
    expect(getDemoRoutineId()).toBe(id2)
  })

  it('startDemo 동시 호출(더블탭): 체험 루틴을 하나만 만든다', async () => {
    const [a, b] = await Promise.all([startDemo(), startDemo()])
    expect(a).toBe(b)
    expect((await db.routines.toArray()).filter((r) => r.name.includes('체험'))).toHaveLength(1)
  })

  it('startDemo(en 모드): 루틴 이름은 DEMO_ROUTINE_NAME_EN이지만 운동 이름은 캐논(ko) 그대로 유지된다', async () => {
    localStorage.setItem('health:lang', 'en')
    const id = await startDemo()
    const r = (await getRoutine(id))!
    expect(r.name).toBe(DEMO_ROUTINE_NAME_EN)
    const exs = await listExercises()
    const ex = exs.find((e) => e.id === r.exercises[0].exerciseId)
    expect(ex?.name).toBe('벤치프레스') // 카탈로그 매칭용 캐논 이름은 언어와 무관하게 유지
    expect(exs.some((e) => e.name === 'Bench Press')).toBe(false) // 영어 이름 중복 운동 생성 안 됨
  })

  it('cleanupOrphanDemos: en 이름(DEMO_ROUTINE_NAME_EN)으로 남은 떠돌이 체험도 정리한다', async () => {
    localStorage.setItem('health:lang', 'en')
    const id = await startDemo()
    localStorage.removeItem('health:demoRoutineId') // 플래그 유실 상황을 흉내
    const cleaned = await cleanupOrphanDemos()
    expect(cleaned).toBe(1)
    expect(await getRoutine(id)).toBeUndefined()
    expect(await countSessions(id)).toBe(0)
  })
})
