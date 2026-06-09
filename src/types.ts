export type ExerciseKind = 'weighted' | 'bodyweight'
export type BodyPart = 'upper' | 'lower'

export interface Exercise {
  id?: number
  name: string
  kind: ExerciseKind
  bodyPart: BodyPart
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
  defaultIncrementUpper: number
  defaultIncrementLower: number
  defaultRestSeconds: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  defaultIncrementUpper: 2.5,
  defaultIncrementLower: 5,
  defaultRestSeconds: 90,
}
