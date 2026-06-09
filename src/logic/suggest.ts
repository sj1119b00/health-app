import type { Exercise, Routine, Session, SetRecord } from '../types'

export interface Suggestion {
  exerciseId: number
  suggestedWeight: number
  raised: boolean
  lastSets?: SetRecord[]
  lastTargetWeight?: number
}

export function suggestNextTargets(
  routine: Routine,
  lastSession: Session | null,
  exercisesById: Record<number, Exercise>,
): Suggestion[] {
  return routine.exercises.map((re) => {
    const ex = exercisesById[re.exerciseId]
    let suggestedWeight = re.targetWeight
    let raised = false
    let lastSets: SetRecord[] | undefined
    let lastTargetWeight: number | undefined

    const lastEntry = lastSession?.entries.find((e) => e.exerciseId === re.exerciseId)
    if (lastEntry) {
      lastSets = lastEntry.sets
      lastTargetWeight = lastEntry.targetWeight
    }
    if (ex && ex.equipment !== 'bodyweight' && lastEntry) {
      const allDone =
        lastEntry.sets.length === lastEntry.targetSets &&
        lastEntry.sets.every((s) => s.status === 'done')
      if (allDone) {
        suggestedWeight = lastEntry.targetWeight + ex.incrementKg
        raised = true
      } else {
        suggestedWeight = lastEntry.targetWeight
      }
    }

    return { exerciseId: re.exerciseId, suggestedWeight, raised, lastSets, lastTargetWeight }
  })
}
