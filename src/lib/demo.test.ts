import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db'
import {
  ensureSettings, ensureDefaultExercises, getRoutine, getLatestSession, countSessions,
} from '../repo'
import { startDemo, endDemo, getDemoRoutineId } from './demo'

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
})
