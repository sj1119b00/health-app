import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './db'
import {
  ensureSettings, getSettings, addExercise, listExercises, ensureDefaultExercises,
  saveRoutine, getRoutine, getLatestSession, addSession, exportAll, importAll,
} from './repo'
import { DEFAULT_EXERCISES } from './data/defaultExercises'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('repo', () => {
  it('ensureSettings는 기본 설정을 1회 생성', async () => {
    await ensureSettings()
    await ensureSettings()
    const s = await getSettings()
    expect(s.defaultRestSeconds).toBe(90)
    expect(await db.settings.count()).toBe(1)
  })

  it('ensureDefaultExercises는 비어 있을 때만 카탈로그를 시드', async () => {
    await ensureDefaultExercises()
    const first = await db.exercises.count()
    expect(first).toBe(DEFAULT_EXERCISES.length)
    await ensureDefaultExercises() // 두 번째 호출은 중복 시드 안 함
    expect(await db.exercises.count()).toBe(first)
  })

  it('운동 추가/조회', async () => {
    const id = await addExercise({ name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 })
    const all = await listExercises()
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe(id)
  })

  it('루틴 저장/조회', async () => {
    const id = await saveRoutine({ name: '상체', order: 0, exercises: [] })
    const r = await getRoutine(id)
    expect(r?.name).toBe('상체')
  })

  it('getLatestSession은 routine의 최신 세션 1개', async () => {
    await addSession({ routineId: 1, date: '2026-06-01T00:00:00Z', entries: [], note: '' })
    await addSession({ routineId: 1, date: '2026-06-08T00:00:00Z', entries: [], note: '' })
    const latest = await getLatestSession(1)
    expect(latest?.date).toBe('2026-06-08T00:00:00Z')
  })

  it('export → import 라운드트립(전체 교체)', async () => {
    await addExercise({ name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 })
    const backup = await exportAll()
    await addExercise({ name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 })
    expect(await db.exercises.count()).toBe(2)
    await importAll(backup)
    expect(await db.exercises.count()).toBe(1)
  })
})
