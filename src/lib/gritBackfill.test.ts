import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db'
import { addSession, saveRoutine } from '../repo'
import { DEMO_ROUTINE_NAME } from './demo'
import { backfillWorkoutOrigin } from './gritBackfill'
import { gritToday } from '../logic/grit'

const FLAG = 'health:gritOriginBackfilled'

describe('backfillWorkoutOrigin', () => {
  beforeEach(async () => {
    await db.sessions.clear()
    await db.routines.clear()
    localStorage.clear()
  })

  it('데모 아닌 origin-없는 세션에 origin:workout을 찍는다', async () => {
    const id = await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [] })
    const n = await backfillWorkoutOrigin()
    expect(n).toBe(1)
    const s = await db.sessions.get(id)
    expect(s!.origin).toBe('workout')
  })

  it('데모 루틴(이름 매칭) 세션은 안 찍는다', async () => {
    const demoId = await saveRoutine({ name: DEMO_ROUTINE_NAME, order: 0, exercises: [] })
    const sid = await addSession({ routineId: demoId, date: new Date().toISOString(), note: '', entries: [] })
    await backfillWorkoutOrigin()
    const s = await db.sessions.get(sid)
    expect(s!.origin).toBeUndefined()
  })

  it('이미 origin 있는 세션은 안 건드리고, 멱등이다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    const n = await backfillWorkoutOrigin()
    expect(n).toBe(0)
  })

  it('가드 플래그가 있으면 아무 것도 안 한다', async () => {
    localStorage.setItem(FLAG, '1')
    const id = await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [] })
    const n = await backfillWorkoutOrigin()
    expect(n).toBe(0)
    const s = await db.sessions.get(id)
    expect(s!.origin).toBeUndefined()
  })

  it('백필 후 gritToday가 과거 기록을 반영한다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [] })
    expect(gritToday(await db.sessions.toArray(), new Date())).toBe(0) // 백필 전엔 0
    await backfillWorkoutOrigin()
    expect(gritToday(await db.sessions.toArray(), new Date())).toBe(6) // 백필 후 오늘 기록 +6
  })
})
