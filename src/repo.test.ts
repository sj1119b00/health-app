import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './db'
import {
  ensureSettings, getSettings, saveSettings, addExercise, listExercises, ensureDefaultExercises,
  saveRoutine, getRoutine, getLatestSession, addSession, exportAll, importAll,
  importRoutines, listRoutines, importAllSafely, undoLastImport,
  addBodyMetric, listBodyMetrics, deleteBodyMetric, latestBodyMetric,
} from './repo'
import { parseBackup, type BackupData } from './logic/backup'
import { DEFAULT_EXERCISES } from './data/defaultExercises'

beforeEach(async () => {
  localStorage.clear()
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

  it('export → import: 새 설정 필드·체성분도 그대로 보존된다(붙여넣기 왕복)', async () => {
    await ensureSettings()
    const s = await getSettings()
    await saveSettings({ ...s, suggestWeight: false, bodyLogEnabled: true, bodyLogFields: ['weight', 'fat'] })
    await addBodyMetric({ date: '2026-06-20T00:00:00Z', weightKg: 70, bodyFatPct: 15 })

    // 복사하기 → 붙여넣기 흐름(JSON 직렬화 → 파싱 → 전체 교체)
    const json = JSON.stringify(await exportAll())

    // 다른 폰(값 초기화) 흉내
    await saveSettings({ ...(await getSettings()), suggestWeight: true, bodyLogEnabled: false, bodyLogFields: undefined })
    await db.bodyMetrics.clear()

    await importAll(parseBackup(json))

    const restored = await getSettings()
    expect(restored.suggestWeight).toBe(false)
    expect(restored.bodyLogEnabled).toBe(true)
    expect(restored.bodyLogFields).toEqual(['weight', 'fat'])
    const metrics = await listBodyMetrics()
    expect(metrics).toHaveLength(1)
    expect(metrics[0].weightKg).toBe(70)
    expect(metrics[0].bodyFatPct).toBe(15)
  })

  it('export/import: 진행 중인 운동(health:freeWorkout)도 함께 옮긴다', async () => {
    const active = { routineId: 0, routineName: '자유 운동', restEndsAt: null, work: [] }
    localStorage.setItem('health:freeWorkout', JSON.stringify(active))

    const backup = await exportAll()
    expect(backup.activeWorkout).toMatchObject({ routineName: '자유 운동' })

    // 새 폰(진행 중 운동 없음)에서 불러오면 백업의 진행 중 운동이 복원된다
    localStorage.removeItem('health:freeWorkout')
    await importAll(backup)
    expect(JSON.parse(localStorage.getItem('health:freeWorkout')!)).toMatchObject({ routineName: '자유 운동' })
  })

  it('export/import: 진행 중 운동이 없으면 백업에 빠지고, 불러오면 현재 진행 중도 정리된다', async () => {
    const backup = await exportAll() // 진행 중 없음
    expect(backup.activeWorkout).toBeUndefined()

    // 전체 교체이므로, 현재 폰의 진행 중 운동은 백업(없음)과 일치하도록 지워진다
    localStorage.setItem('health:freeWorkout', JSON.stringify({ routineId: 0, routineName: 'x', restEndsAt: null, work: [] }))
    await importAll(backup)
    expect(localStorage.getItem('health:freeWorkout')).toBeNull()
  })

  it('export/import: 형태가 깨진 activeWorkout는 저장하지 않고 정리한다', async () => {
    const backup = await exportAll()
    // 손편집/손상된 백업: activeWorkout가 work 배열을 갖지 않는 깨진 값
    const broken = { ...backup, activeWorkout: 42 as unknown }
    localStorage.setItem('health:freeWorkout', JSON.stringify({ routineId: 0, routineName: 'x', restEndsAt: null, work: [] }))
    await importAll(broken as typeof backup)
    expect(localStorage.getItem('health:freeWorkout')).toBeNull()
  })

  it('importAllSafely 후 undoLastImport로 직전 상태 복구', async () => {
    await addExercise({ name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 })

    const incoming: BackupData = {
      version: 1,
      exercises: [{ id: 1, name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 }],
      routines: [],
      sessions: [],
      settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }],
    }
    await importAllSafely(incoming)
    expect((await listExercises()).map((e) => e.name)).toEqual(['스쿼트'])

    // 직전 상태(벤치)로 되돌리기
    expect(await undoLastImport()).toBe(true)
    expect((await listExercises()).map((e) => e.name)).toEqual(['벤치'])

    // 스냅샷 소진 → 두 번째 되돌리기는 false
    expect(await undoLastImport()).toBe(false)
  })

  it('체성분 기록: 추가·최신순 조회·최신 1건·삭제', async () => {
    const a = await addBodyMetric({ date: '2026-06-01T00:00:00Z', weightKg: 80 })
    await addBodyMetric({ date: '2026-06-10T00:00:00Z', weightKg: 79, skeletalMuscleKg: 36 })
    expect((await listBodyMetrics()).map((m) => m.date)).toEqual(['2026-06-10T00:00:00Z', '2026-06-01T00:00:00Z'])
    expect((await latestBodyMetric())?.weightKg).toBe(79)
    await deleteBodyMetric(a)
    expect(await listBodyMetrics()).toHaveLength(1)
  })

  it('export/import에 체성분 기록이 포함되고 전체 교체된다', async () => {
    await addBodyMetric({ date: '2026-06-01T00:00:00Z', weightKg: 80 })
    const backup = await exportAll()
    expect(backup.bodyMetrics).toHaveLength(1)
    await addBodyMetric({ date: '2026-06-02T00:00:00Z', weightKg: 81 })
    expect(await listBodyMetrics()).toHaveLength(2)
    await importAll(backup)
    expect((await listBodyMetrics()).map((m) => m.weightKg)).toEqual([80])
  })

  it('bodyMetrics 없는(옛) 백업을 불러오면 현재 체성분도 비워진다', async () => {
    await addBodyMetric({ date: '2026-06-01T00:00:00Z', weightKg: 80 })
    await importAll({ version: 1, exercises: [], routines: [], sessions: [], settings: [] })
    expect(await listBodyMetrics()).toHaveLength(0)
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
