import { describe, expect, it } from 'vitest'
import { clampProposal, extraMinutes } from './clamp'
import { FIX_EXERCISES, FIX_NOW, FIX_ROUTINES, FIX_SESSIONS } from './fixtures'

const ctx = { routines: FIX_ROUTINES, sessions: FIX_SESSIONS, exercises: FIX_EXERCISES, settings: { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' as const }, now: FIX_NOW.getTime() }
const row = (exerciseId: number, targetWeight: number, targetReps = 8, targetSets = 3, restSeconds = 90) => ({ exerciseId, targetWeight, targetReps, targetSets, restSeconds })

describe('루틴 비교 무게는 앱 기준(스펙 7.6)', () => {
  it('keeps a weight inside the record range (recent top × 0.8 … v2 suggestion + one step)', () => {
    const p = clampProposal({ op: 'update', routineId: 1, name: '상체 A', exercises: [row(1, 62.5, 5, 5), row(4, 15, 12, 3, 60), row(5, 50, 8, 4)] }, ctx) // i18n-ok: 테스트 데이터
    expect(p.exercises[0].targetWeight).toBe(62.5)
    expect(p.adjusted).toEqual([])
  })
  it('clamps an inflated or crashed weight to the v2 suggestion and says so', () => {
    const up = clampProposal({ op: 'update', routineId: 1, name: '상체 A', exercises: [row(1, 90, 5, 5), row(5, 30, 8, 4)] }, ctx) // i18n-ok: 테스트 데이터
    expect(up.exercises[0].targetWeight).toBeLessThanOrEqual(62.5)
    expect(up.exercises[0].targetWeight).toBeGreaterThanOrEqual(48)
    expect(up.exercises[1].targetWeight).toBeGreaterThanOrEqual(40) // 최근 50 × 0.8
    expect(up.adjusted).toEqual([1, 5])
  })
  it('a never-done exercise starts from the app seed weight', () => {
    const p = clampProposal({ op: 'create', name: '새 루틴', exercises: [row(3, 35, 10, 3)] }, ctx) // i18n-ok: 테스트 데이터
    expect(p.exercises[0].targetWeight).toBe(20)
    expect(p.adjusted).toEqual([3])
  })
  it('untouched per-set targets survive; a changed lift drops them (and is not silently kept)', () => {
    const perSet = { ...row(1, 60, 8, 2), setTargets: [{ weight: 60, reps: 8, drops: [{ weight: 45, reps: 8 }] }, { weight: 57.5, reps: 8 }] }
    const routines = [{ ...FIX_ROUTINES[0], exercises: [perSet, FIX_ROUTINES[0].exercises[2]] }, FIX_ROUTINES[1]]
    const kept = clampProposal({ op: 'update', routineId: 1, name: '상체 A', exercises: [row(1, 60, 8, 2), row(5, 52.5, 8, 4)] }, { ...ctx, routines }) // i18n-ok: 테스트 데이터
    expect(kept.exercises[0].setTargets).toEqual(perSet.setTargets)
    const changed = clampProposal({ op: 'update', routineId: 1, name: '상체 A', exercises: [row(1, 62.5, 5, 2), row(5, 50, 8, 4)] }, { ...ctx, routines }) // i18n-ok: 테스트 데이터
    expect(changed.exercises[0].setTargets).toBeUndefined()
  })
  it('extra minutes = changed sets × (rest + 40 s)', () => {
    expect(extraMinutes([row(1, 60, 8, 3, 90)], [row(1, 60, 8, 5, 90)])).toBe(4)
    expect(extraMinutes([row(1, 60, 8, 3, 90), row(4, 15, 12, 3, 60)], [row(1, 60, 8, 3, 90)])).toBe(-5)
    expect(extraMinutes(undefined, [row(3, 20, 10, 3, 90)])).toBe(7)
  })
})
