import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './db'
import {
  ensureSettings, getSettings, addExercise, listExercises, ensureDefaultExercises,
  saveRoutine, getRoutine, getLatestSession, addSession, exportAll, importAll,
  importRoutines, listRoutines,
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

  it('ensureDefaultExercises는 이미 있으면 빠진 운동만 추가하고 사용자 운동·기존 데이터를 보존', async () => {
    // 구버전 사용자 흉내: 기본운동 일부(isolation 태그 없음) + 사용자 커스텀 운동
    await addExercise({ name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 })
    await addExercise({ name: '내 커스텀 운동', equipment: 'machine', muscle: '가슴', incrementKg: 2.5 })

    await ensureDefaultExercises()
    const all = await listExercises()

    // 벤치프레스는 이미 있으니 중복 추가 안 됨 → 전체 = 기본 카탈로그 + 커스텀 1개
    expect(all.length).toBe(DEFAULT_EXERCISES.length + 1)
    expect(all.filter((e) => e.name === '벤치프레스')).toHaveLength(1)
    // 사용자 커스텀 운동 보존
    expect(all.some((e) => e.name === '내 커스텀 운동')).toBe(true)
    // 기존 벤치프레스에 isolation 태그가 보강됨
    expect(all.find((e) => e.name === '벤치프레스')?.isolation).toBe(false)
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

  it('importRoutines: 기존 운동은 이름 매칭, 없는 운동은 생성하고 루틴 추가', async () => {
    await ensureSettings()
    const benchId = await addExercise({ name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 })
    const before = await db.exercises.count()

    const created = await importRoutines([
      {
        name: '가슴',
        exercises: [
          { name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', weight: 60, reps: 12, sets: 4 }, // 기존
          { name: '내 커스텀 운동', muscle: '가슴', equipment: 'machine', weight: 40, reps: 10, sets: 3 }, // 신규
        ],
      },
    ])

    expect(created).toHaveLength(1)
    expect(await db.exercises.count()).toBe(before + 1) // 신규 1개만 생성
    const routines = await listRoutines()
    expect(routines).toHaveLength(1)
    expect(routines[0].id).toBe(created[0]) // 반환된 id로 바로 편집 화면 이동 가능
    expect(routines[0].name).toBe('가슴')
    expect(routines[0].exercises).toHaveLength(2)
    expect(routines[0].exercises[0]).toMatchObject({ exerciseId: benchId, targetWeight: 60, targetReps: 12, targetSets: 4 })
  })
})
