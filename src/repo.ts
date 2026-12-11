import type { Table } from 'dexie'
import { db } from './db'
import {
  DEFAULT_SETTINGS, incrementFor, FREE_ROUTINE_ID,
  type Exercise, type Routine, type RoutineExercise, type Session, type Settings, type BodyMetric,
} from './types'
import { DEFAULT_EXERCISES } from './data/defaultExercises'
import { serializeBackup, parseBackup, type BackupData } from './logic/backup'
import { parseRoutineImport, type ImportRoutine } from './logic/routineImport'
import { loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, type ActiveWorkout } from './lib/activeWorkout'
import { savePreImportSnapshot, saveMergeSnapshot, loadPreImportSnapshot, clearPreImportSnapshot, type MergedIds } from './lib/importSnapshot'

export async function ensureSettings(): Promise<void> {
  const existing = await db.settings.get(1)
  if (!existing) await db.settings.put({ ...DEFAULT_SETTINGS, id: 1 })
}

/**
 * 기본 운동 카탈로그를 보장한다.
 * 비어 있으면 전체 시드, 이미 있으면 이름 기준으로 빠진 운동만 추가한다.
 * (기존 사용자도 카탈로그가 늘어날 때 새 운동을 받는다. 사용자가 만든 운동·수정값은 보존.)
 */
export async function ensureDefaultExercises(): Promise<void> {
  const existing = await db.exercises.toArray()
  const byName = new Map(existing.map((e) => [e.name, e]))
  const missing = DEFAULT_EXERCISES.filter((d) => !byName.has(d.name))
  if (missing.length) await db.exercises.bulkAdd(missing as Exercise[])
  // 기본운동과 이름이 같은데 isolation 태그가 없던 기존 데이터만 보강(증량폭 등 다른 값은 건드리지 않음)
  for (const d of DEFAULT_EXERCISES) {
    const ex = byName.get(d.name)
    if (ex && ex.isolation === undefined && d.isolation !== undefined) {
      await db.exercises.update(ex.id!, { isolation: d.isolation })
    }
  }
}

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { ...DEFAULT_SETTINGS, id: 1 }
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put({ ...s, id: 1 })
}

/** 바뀐 필드만 저장 — 화면이 들고 있는 값이 오래됐어도(불러오기 전 등) 다른 설정을 덮어쓰지 않는다 */
export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  await db.transaction('rw', db.settings, async () => { await saveSettings({ ...(await getSettings()), ...patch }) })
}

export async function addExercise(ex: Omit<Exercise, 'id'>): Promise<number> {
  return db.exercises.add(ex as Exercise)
}

export function listExercises(): Promise<Exercise[]> {
  return db.exercises.toArray()
}

export async function updateExercise(id: number, changes: Partial<Exercise>): Promise<void> {
  await db.exercises.update(id, changes)
}

export async function saveRoutine(r: Routine): Promise<number> {
  return db.routines.put(r)
}

export function getRoutine(id: number): Promise<Routine | undefined> {
  return db.routines.get(id)
}

export function listRoutines(): Promise<Routine[]> {
  return db.routines.orderBy('order').filter(r => !r.aiArchived).toArray()
}

/** Historical label lookup only; archived routines are not start suggestions. */
export function listRoutinesIncludingArchived(): Promise<Routine[]> {
  return db.routines.orderBy('order').toArray()
}

export async function deleteRoutine(id: number): Promise<void> {
  await db.routines.delete(id)
}

export async function getLatestSession(routineId: number): Promise<Session | undefined> {
  const sessions = await db.sessions.where('routineId').equals(routineId).toArray()
  if (sessions.length === 0) return undefined
  return sessions.sort((a, b) => b.date.localeCompare(a.date))[0]
}

export function listSessions(routineId: number): Promise<Session[]> {
  return db.sessions.where('routineId').equals(routineId).reverse().sortBy('date')
}

export function listAllSessions(): Promise<Session[]> {
  return db.sessions.toArray()
}

export async function addSession(s: Session): Promise<number> {
  return db.sessions.add(s)
}

export function countSessions(routineId: number): Promise<number> {
  return db.sessions.where('routineId').equals(routineId).count()
}

export async function deleteSessionsForRoutine(routineId: number): Promise<void> {
  await db.sessions.where('routineId').equals(routineId).delete()
}

/** 기록(세션) 1건 삭제. 기록 화면에서 잘못된·체험 기록을 지울 때 쓴다. */
export async function deleteSession(id: number): Promise<void> {
  await db.sessions.delete(id)
}

/** 기록(세션) 1건 수정. 잘못 입력한 무게·횟수·메모를 종료 후에 고칠 때 쓴다. */
export async function updateSession(id: number, changes: Partial<Session>): Promise<void> {
  await db.sessions.update(id, changes)
}

export async function exportAll(): Promise<BackupData> {
  // 진행 중인 운동도 함께 옮긴다(폰을 바꿔도 이어서 하도록). 없으면 필드 생략.
  const active = loadActiveWorkout()
  return {
    version: 1,
    exercises: await db.exercises.toArray(),
    routines: await db.routines.toArray(),
    sessions: await db.sessions.toArray(),
    settings: await db.settings.toArray(),
    bodyMetrics: await db.bodyMetrics.toArray(),
    aiChats: await db.aiChats.toArray(),
    aiMemory: await db.aiMemory.toArray(),
    trackers: await db.trackers.toArray(),
    trackerEntries: await db.trackerEntries.toArray(),
    meals: await db.meals.toArray(),
    ...(active ? { activeWorkout: active } : {}),
  }
}
/** 새 표(상담·기억·기록장): uid로 같은 것을 가리므로 백업 id는 버리고 새로 받는다 */
const noId = <T extends { id?: number }>(rows: T[]): Omit<T, 'id'>[] => rows.map(({ id: _id, ...rest }) => rest)

export function exportAllJson(): Promise<string> {
  return exportAll().then(serializeBackup)
}

export async function importAll(data: BackupData): Promise<void> {
  await db.transaction('rw', [db.exercises, db.routines, db.sessions, db.settings, db.bodyMetrics, db.aiChats, db.aiMemory, db.trackers, db.trackerEntries, db.meals], async () => {
    await Promise.all([
      db.exercises.clear(), db.routines.clear(), db.sessions.clear(), db.settings.clear(), db.bodyMetrics.clear(),
      db.aiChats.clear(), db.aiMemory.clear(), db.trackers.clear(), db.trackerEntries.clear(), db.meals.clear(),
    ])
    await db.exercises.bulkAdd(data.exercises)
    await db.routines.bulkAdd(data.routines)
    await db.sessions.bulkAdd(data.sessions)
    await db.settings.bulkAdd(data.settings)
    // 옛 백업엔 bodyMetrics·상담·기억·기록장이 없을 수 있다(전체 교체이므로 없으면 현재도 비워 일치).
    if (Array.isArray(data.bodyMetrics)) await db.bodyMetrics.bulkAdd(data.bodyMetrics)
    if (Array.isArray(data.aiChats)) await db.aiChats.bulkAdd(noId(data.aiChats))
    if (Array.isArray(data.aiMemory)) await db.aiMemory.bulkAdd(noId(data.aiMemory))
    if (Array.isArray(data.trackers)) await db.trackers.bulkAdd(noId(data.trackers))
    if (Array.isArray(data.trackerEntries)) await db.trackerEntries.bulkAdd(noId(data.trackerEntries))
    if (Array.isArray(data.meals)) await db.meals.bulkAdd(noId(data.meals))
  })
  // 전체 교체: 백업에 진행 중 운동이 있으면 복원, 없으면 현재 진행 중도 정리해 백업과 일치시킨다.
  // 손편집/손상된 백업의 깨진 값은 저장하지 않는다(형태 검증).
  const a = data.activeWorkout
  if (a && typeof a === 'object' && Array.isArray((a as ActiveWorkout).work)) saveActiveWorkout(a as ActiveWorkout)
  else clearActiveWorkout()
}

export async function importJson(json: string): Promise<void> {
  await importAll(parseBackup(json))
}

// ── 체성분 추이 기록 ──────────────────────────────────────
export async function addBodyMetric(m: Omit<BodyMetric, 'id'>): Promise<number> {
  return db.bodyMetrics.add(m as BodyMetric)
}

/** 지금 시각으로 기록 + 최신 몸무게·골격근량을 신체정보(Settings)에 미러링(자동 무게 추천이 최신 상태를 쓰게). */
export async function addBodyMetricSynced(m: Omit<BodyMetric, 'id' | 'date'>): Promise<void> {
  await addBodyMetric({ date: new Date().toISOString(), ...m })
  if (m.weightKg != null || m.skeletalMuscleKg != null) {
    const s = await getSettings()
    await saveSettings({
      ...s,
      ...(m.weightKg != null ? { bodyWeightKg: m.weightKg } : {}),
      ...(m.skeletalMuscleKg != null ? { skeletalMuscleKg: m.skeletalMuscleKg } : {}),
    })
  }
}

/** 최신순(날짜 내림차순) 전체. */
export async function listBodyMetrics(): Promise<BodyMetric[]> {
  return db.bodyMetrics.orderBy('date').reverse().toArray()
}

export async function deleteBodyMetric(id: number): Promise<void> {
  await db.bodyMetrics.delete(id)
}

/** 가장 최근 기록 1건(없으면 undefined). 자동무게 신선도 판단 등에 쓴다. */
export async function latestBodyMetric(): Promise<BodyMetric | undefined> {
  const all = await db.bodyMetrics.orderBy('date').reverse().limit(1).toArray()
  return all[0]
}

/**
 * 불러오기 전 현재 상태를 한 벌 떠두고(스냅샷) 교체한다.
 * 잘못된 백업으로 교체해도 undoLastImport로 직전 상태를 복구할 수 있다.
 */
export async function importAllSafely(data: BackupData): Promise<void> {
  const current = await exportAllJson() // 교체 전 현재 상태(진행 중 운동 포함)
  savePreImportSnapshot(current)
  await importAll(data)
}

export interface MergeResult { sessions: number; routines: number; exercises: number; bodyMetrics: number; aiChats: number; aiMemory: number; trackers: number; trackerEntries: number; meals: number }

/**
 * 백업을 지우지 않고 합친다: 폰에 이미 있는 것은 그대로 두고, 백업에만 있는 것만 추가.
 * - 운동·루틴은 이름, 세션·체성분은 기록 시각(date)이 같으면 같은 것으로 본다.
 * - 백업의 id는 폰과 다를 수 있어 버리고 새로 받되, 세션·루틴이 가리키는 운동 id는 이름 매칭으로 이어준다.
 * - 설정·진행 중 운동은 폰 것을 유지한다.
 * ids를 주면 추가한 행의 id를 표마다 적어 준다(되돌리기가 이것만 지운다).
 */
export async function mergeBackup(data: BackupData, ids?: MergedIds): Promise<MergeResult> {
  const added: MergeResult = { sessions: 0, routines: 0, exercises: 0, bodyMetrics: 0, aiChats: 0, aiMemory: 0, trackers: 0, trackerEntries: 0, meals: 0 }
  await db.transaction('rw', [db.exercises, db.routines, db.sessions, db.bodyMetrics, db.aiChats, db.aiMemory, db.trackers, db.trackerEntries, db.meals], async () => {
    // 운동: 백업 id → 폰 id 매핑(이름 기준). 없는 운동은 추가.
    const exByName = new Map((await db.exercises.toArray()).map((e) => [e.name, e.id!]))
    const exIdMap = new Map<number, number>()
    for (const ex of data.exercises) {
      let localId = exByName.get(ex.name)
      if (localId == null) {
        const { id: _id, ...rest } = ex
        localId = await db.exercises.add(rest as Exercise)
        ids?.exercises.push(localId)
        exByName.set(ex.name, localId)
        added.exercises++
      }
      if (ex.id != null) exIdMap.set(ex.id, localId)
    }
    const mapExId = (id: number) => exIdMap.get(id) ?? id

    // 루틴: 이름이 같으면 폰 것 유지, 없으면 추가(가리키는 운동 id 리매핑).
    const rByName = new Map((await db.routines.toArray()).map((r) => [r.name, r.id!]))
    const rIdMap = new Map<number, number>()
    for (const r of data.routines) {
      let localId = rByName.get(r.name)
      if (localId == null) {
        const { id: _id, ...rest } = r
        localId = await db.routines.add({
          ...rest,
          exercises: rest.exercises.map((e) => ({ ...e, exerciseId: mapExId(e.exerciseId) })),
        } as Routine)
        ids?.routines.push(localId)
        rByName.set(r.name, localId)
        added.routines++
      }
      if (r.id != null) rIdMap.set(r.id, localId)
    }

    // 세션: 시작 시각이 같으면 같은 기록(폰 것 유지 — 폰에서 수정했어도 보존).
    const localDates = new Set((await db.sessions.toArray()).map((s) => s.date))
    for (const s of data.sessions) {
      if (localDates.has(s.date)) continue
      const { id: _id, ...rest } = s
      const sid = await db.sessions.add({
        ...rest,
        // 백업 쪽 루틴이 안 넘어왔으면(지워진 루틴) 자유 기록으로 붙여 기록 자체는 살린다.
        routineId: s.routineId === FREE_ROUTINE_ID ? FREE_ROUTINE_ID : (rIdMap.get(s.routineId) ?? FREE_ROUTINE_ID),
        entries: rest.entries.map((en) => ({ ...en, exerciseId: mapExId(en.exerciseId) })),
      } as Session)
      ids?.sessions.push(sid)
      added.sessions++
    }

    // 체성분: 기록 시각 기준.
    if (Array.isArray(data.bodyMetrics)) {
      const localBm = new Set((await db.bodyMetrics.toArray()).map((b) => b.date))
      for (const b of data.bodyMetrics) {
        if (localBm.has(b.date)) continue
        const { id: _id, ...rest } = b
        const bid = await db.bodyMetrics.add(rest as BodyMetric)
        ids?.bodyMetrics.push(bid)
        added.bodyMetrics++
      }
    }

    // 상담 요약·기억·기록장·기록: uid가 폰에 없는 것만(폰 쪽 우선). 기록은 기록장 uid로 이어진다.
    const addNew = async <T extends { id?: number; uid: string }>(table: Table<T, number>, rows: T[] | undefined, key: keyof MergeResult) => {
      if (!Array.isArray(rows)) return
      const have = new Set((await table.toArray()).map((r) => r.uid))
      for (const r of rows) {
        if (!r || typeof r.uid !== 'string' || have.has(r.uid)) continue
        const { id: _id, ...rest } = r
        const rid = await table.add(rest as T)
        ids?.[key].push(rid)
        have.add(r.uid); added[key]++
      }
    }
    await addNew(db.aiChats, data.aiChats, 'aiChats')
    await addNew(db.aiMemory, data.aiMemory, 'aiMemory')
    await addNew(db.trackers, data.trackers, 'trackers')
    await addNew(db.trackerEntries, data.trackerEntries, 'trackerEntries')
    await addNew(db.meals, data.meals, 'meals')
  })
  return added
}

/** 합치기로 추가한 것을 적어 둔다 — 결과가 이상하면 undoLastImport로 그것만 지운다. */
export async function mergeBackupSafely(data: BackupData): Promise<MergeResult> {
  const ids: MergedIds = { exercises: [], routines: [], sessions: [], bodyMetrics: [], aiChats: [], aiMemory: [], trackers: [], trackerEntries: [], meals: [] }
  const r = await mergeBackup(data, ids)
  saveMergeSnapshot(ids)
  return r
}

/**
 * 마지막 불러오기를 되돌린다. 떠둔 스냅샷이 없으면 false.
 * 합치기는 그때 추가된 것만 지운다 — 그 뒤 새로 한 기록·설정은 그대로.
 * 단 불러온 루틴·운동·기록장을 새 기록이 쓰고 있으면 남긴다(지우면 새 기록이 이름을 잃는다).
 */
export async function undoLastImport(): Promise<boolean> {
  const snap = loadPreImportSnapshot()
  if (!snap) return false
  if (snap.kind === 'replace') await importAll(parseBackup(snap.json))
  else await removeMerged(snap.added)
  clearPreImportSnapshot()
  return true
}

async function removeMerged(added: MergedIds): Promise<void> {
  await db.transaction('rw', [db.exercises, db.routines, db.sessions, db.bodyMetrics, db.aiChats, db.aiMemory, db.trackers, db.trackerEntries, db.meals], async () => {
    await db.sessions.bulkDelete(added.sessions)
    await db.bodyMetrics.bulkDelete(added.bodyMetrics)
    await db.aiChats.bulkDelete(added.aiChats)
    await db.aiMemory.bulkDelete(added.aiMemory)
    await db.trackerEntries.bulkDelete(added.trackerEntries)
    await db.meals.bulkDelete(added.meals)

    const usedTrackers = new Set((await db.trackerEntries.toArray()).map((e) => e.trackerUid))
    const trackers = await db.trackers.bulkGet(added.trackers)
    await db.trackers.bulkDelete(trackers.flatMap((tr) => (tr && !usedTrackers.has(tr.uid) ? [tr.id!] : [])))

    const sessions = await db.sessions.toArray()
    const active = loadActiveWorkout()
    const usedRoutines = new Set(sessions.map((s) => s.routineId))
    if (active) usedRoutines.add(active.routineId)
    await db.routines.bulkDelete(added.routines.filter((id) => !usedRoutines.has(id)))

    const routines = await db.routines.toArray()
    const usedEx = new Set([
      ...sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)),
      ...routines.flatMap((r) => r.exercises.map((e) => e.exerciseId)),
      ...(active?.work.map((w) => w.exerciseId) ?? []),
    ])
    await db.exercises.bulkDelete(added.exercises.filter((id) => !usedEx.has(id)))
  })
}

/** 루틴 목록을 기존 데이터에 추가(교체 아님). 운동은 이름으로 매칭, 없으면 새로 생성. 생성된 루틴 id 목록 반환. */
export async function importRoutines(routines: ImportRoutine[]): Promise<number[]> {
  const rest = (await getSettings()).defaultRestSeconds
  const catalog = await db.exercises.toArray()
  const byName = new Map<string, number>()
  catalog.forEach((e) => { if (e.id != null) byName.set(e.name.trim().toLowerCase(), e.id) })
  const baseOrder = await db.routines.count()

  const ids: number[] = []
  for (let i = 0; i < routines.length; i++) {
    const r = routines[i]
    const exercises: RoutineExercise[] = []
    for (const ie of r.exercises) {
      const key = ie.name.trim().toLowerCase()
      let exerciseId = byName.get(key)
      if (exerciseId == null) {
        exerciseId = await addExercise({
          name: ie.name,
          muscle: ie.muscle,
          equipment: ie.equipment,
          incrementKg: incrementFor(ie.muscle, false, ie.equipment),
        })
        byName.set(key, exerciseId)
      }
      exercises.push({ exerciseId, targetWeight: ie.weight, targetReps: ie.reps, targetSets: ie.sets, restSeconds: rest })
    }
    ids.push(await saveRoutine({ name: r.name, order: baseOrder + i, exercises }))
  }
  return ids
}

export async function importRoutinesJson(json: string): Promise<number> {
  return (await importRoutines(parseRoutineImport(json))).length
}
