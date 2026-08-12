import Dexie, { type Table } from 'dexie'
import type { Exercise, Routine, Session, Settings, BodyMetric } from './types'

export class HealthDB extends Dexie {
  exercises!: Table<Exercise, number>
  routines!: Table<Routine, number>
  sessions!: Table<Session, number>
  settings!: Table<Settings, number>
  bodyMetrics!: Table<BodyMetric, number>

  constructor() {
    super('health-routine-db')
    this.version(1).stores({
      exercises: '++id, name',
      routines: '++id, order',
      sessions: '++id, routineId, date',
      settings: 'id',
    })
    // v2: 운동에 equipment/muscle 분류 추가. v1의 kind/bodyPart 레코드를 매핑.
    this.version(2)
      .stores({
        exercises: '++id, name, muscle, equipment',
        routines: '++id, order',
        sessions: '++id, routineId, date',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        await tx
          .table('exercises')
          .toCollection()
          .modify((ex: Record<string, unknown>) => {
            if (ex.equipment === undefined) {
              ex.equipment = ex.kind === 'bodyweight' ? 'bodyweight' : 'freeweight'
            }
            if (ex.muscle === undefined) {
              ex.muscle = ex.bodyPart === 'lower' ? '하체' : '가슴' // i18n-ok — DB 마이그레이션 canonical 값
            }
            delete ex.kind
            delete ex.bodyPart
          })
        await tx
          .table('settings')
          .toCollection()
          .modify((s: Record<string, unknown>) => {
            delete s.defaultIncrementUpper
            delete s.defaultIncrementLower
          })
      })
    // v3: 체성분 추이 기록 테이블 추가(기존 테이블은 그대로).
    this.version(3).stores({
      exercises: '++id, name, muscle, equipment',
      routines: '++id, order',
      sessions: '++id, routineId, date',
      settings: 'id',
      bodyMetrics: '++id, date',
    })
  }
}

export const db = new HealthDB()
