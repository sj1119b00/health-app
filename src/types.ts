export type Equipment = 'freeweight' | 'machine' | 'bodyweight'
export type Muscle = '가슴' | '등' | '어깨' | '이두' | '삼두' | '하체'

export const MUSCLES: Muscle[] = ['가슴', '등', '어깨', '이두', '삼두', '하체']

export const EQUIPMENTS: Equipment[] = ['freeweight', 'machine', 'bodyweight']

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  freeweight: '프리웨이트',
  machine: '머신',
  bodyweight: '맨몸',
}

/** 부위 기준 기본 무게 증가폭(kg). 하체는 큰 근육이라 5, 나머지 2.5. */
export function incrementForMuscle(muscle: Muscle): number {
  return muscle === '하체' ? 5 : 2.5
}

export interface Exercise {
  id?: number
  name: string
  equipment: Equipment
  muscle: Muscle
  incrementKg: number
}

export interface RoutineExercise {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
}

export interface Routine {
  id?: number
  name: string
  order: number
  exercises: RoutineExercise[]
}

export type SetStatus = 'done' | 'modified' | 'skipped'

export interface SetRecord {
  status: SetStatus
  weight: number
  reps: number
}

export interface SessionEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  sets: SetRecord[]
}

export interface Session {
  id?: number
  routineId: number
  date: string // ISO
  entries: SessionEntry[]
  note: string
}

export interface Settings {
  id?: number // singleton, always 1
  defaultRestSeconds: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  defaultRestSeconds: 90,
}
