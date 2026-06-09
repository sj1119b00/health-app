import { db } from './db'
import { DEFAULT_SETTINGS, type Exercise, type Routine, type Session, type Settings } from './types'
import { DEFAULT_EXERCISES } from './data/defaultExercises'
import { serializeBackup, parseBackup, type BackupData } from './logic/backup'

export async function ensureSettings(): Promise<void> {
  const existing = await db.settings.get(1)
  if (!existing) await db.settings.put({ ...DEFAULT_SETTINGS, id: 1 })
}

/** 첫 실행 시(운동 테이블이 비어 있으면) 기본 운동 카탈로그를 시드한다. */
export async function ensureDefaultExercises(): Promise<void> {
  const count = await db.exercises.count()
  if (count === 0) await db.exercises.bulkAdd(DEFAULT_EXERCISES as Exercise[])
}

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { ...DEFAULT_SETTINGS, id: 1 }
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put({ ...s, id: 1 })
}

export async function addExercise(ex: Omit<Exercise, 'id'>): Promise<number> {
  return db.exercises.add(ex as Exercise)
}

export function listExercises(): Promise<Exercise[]> {
  return db.exercises.toArray()
}

export async function saveRoutine(r: Routine): Promise<number> {
  return db.routines.put(r)
}

export function getRoutine(id: number): Promise<Routine | undefined> {
  return db.routines.get(id)
}

export function listRoutines(): Promise<Routine[]> {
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

export async function addSession(s: Session): Promise<number> {
  return db.sessions.add(s)
}

export async function exportAll(): Promise<BackupData> {
  return {
    version: 1,
    exercises: await db.exercises.toArray(),
    routines: await db.routines.toArray(),
    sessions: await db.sessions.toArray(),
    settings: await db.settings.toArray(),
  }
}

export function exportAllJson(): Promise<string> {
  return exportAll().then(serializeBackup)
}

export async function importAll(data: BackupData): Promise<void> {
  await db.transaction('rw', db.exercises, db.routines, db.sessions, db.settings, async () => {
    await Promise.all([
      db.exercises.clear(), db.routines.clear(), db.sessions.clear(), db.settings.clear(),
    ])
    await db.exercises.bulkAdd(data.exercises)
    await db.routines.bulkAdd(data.routines)
    await db.sessions.bulkAdd(data.sessions)
    await db.settings.bulkAdd(data.settings)
  })
}

export async function importJson(json: string): Promise<void> {
  await importAll(parseBackup(json))
}
