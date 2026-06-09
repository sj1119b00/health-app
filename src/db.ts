import Dexie, { type Table } from 'dexie'
import type { Exercise, Routine, Session, Settings } from './types'

export class HealthDB extends Dexie {
  exercises!: Table<Exercise, number>
  routines!: Table<Routine, number>
  sessions!: Table<Session, number>
  settings!: Table<Settings, number>

  constructor() {
    super('health-routine-db')
    this.version(1).stores({
      exercises: '++id, name',
      routines: '++id, order',
      sessions: '++id, routineId, date',
      settings: 'id',
    })
  }
}

export const db = new HealthDB()
