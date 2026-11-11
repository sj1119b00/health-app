import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import { restoreRoutineSnapshot, routineFingerprint } from './actions'

vi.mock('../lib/chatgptNative', () => ({ getChatGPTConnection: vi.fn(async () => { throw new Error('ChatGPT must not be needed for undo') }) }))
const ex = (w: number) => ({ exerciseId: 1, targetWeight: w, targetReps: 8, targetSets: 3, restSeconds: 90 })
beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open() })

describe('되돌리기 신뢰 경로(스펙 8장 4) — ChatGPT 연결·동의 없이', () => {
  it('restores the exact previous routine', async () => {
    const id = await db.routines.add({ name: 'A', order: 0, exercises: [ex(60)] })
    const original = (await db.routines.get(id))!
    await db.routines.put({ ...original, exercises: [ex(62.5)] })
    const applied = (await db.routines.get(id))!
    expect(await restoreRoutineSnapshot(original, { routineId: id, fingerprint: routineFingerprint(applied) })).toBe('restored')
    expect(await db.routines.get(id)).toEqual(original)
  })
  it('refuses when the user edited the routine after applying', async () => {
    const id = await db.routines.add({ name: 'A', order: 0, exercises: [ex(60)] })
    const original = (await db.routines.get(id))!
    await db.routines.put({ ...original, exercises: [ex(62.5)] })
    const applied = (await db.routines.get(id))!
    await db.routines.put({ ...applied, name: 'A (내가 고침)' }) // i18n-ok: 테스트 데이터
    await expect(restoreRoutineSnapshot(original, { routineId: id, fingerprint: routineFingerprint(applied) })).rejects.toThrow('ROUTINE_CHANGED')
    expect((await db.routines.get(id))?.name).toBe('A (내가 고침)') // i18n-ok: 테스트 데이터
  })
  it('a created routine is undone by archiving it (history stays)', async () => {
    const id = await db.routines.add({ name: 'New', order: 1, exercises: [ex(20)] })
    const created = (await db.routines.get(id))!
    expect(await restoreRoutineSnapshot(undefined, { routineId: id, fingerprint: routineFingerprint(created) })).toBe('archived')
    expect((await db.routines.get(id))?.aiArchived).toBe(true)
  })
})
