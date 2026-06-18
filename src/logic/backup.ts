import type { Exercise, Routine, Session, Settings } from '../types'

export interface BackupData {
  version: number
  exercises: Exercise[]
  routines: Routine[]
  sessions: Session[]
  settings: Settings[]
  /** 진행 중인 운동(localStorage health:freeWorkout). 진행 중이 없으면 생략된다. */
  activeWorkout?: unknown
}

const ARRAY_KEYS: (keyof BackupData)[] = ['exercises', 'routines', 'sessions', 'settings']

export function serializeBackup(data: BackupData): string {
  return JSON.stringify(data, null, 2)
}

export function parseBackup(json: string): BackupData {
  const obj = JSON.parse(json) as Record<string, unknown>
  if (typeof obj !== 'object' || obj === null) throw new Error('백업 형식이 올바르지 않습니다')
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(obj[key])) throw new Error(`백업에 ${key} 배열이 없습니다`)
  }
  return obj as unknown as BackupData
}
