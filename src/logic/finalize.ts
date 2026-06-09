import type { SetRecord } from '../types'

export function finalizeSets(sets: (SetRecord | null)[]): SetRecord[] {
  return sets.map((s) => s ?? { status: 'skipped', weight: 0, reps: 0 })
}
