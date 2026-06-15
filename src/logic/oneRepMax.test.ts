import { describe, it, expect } from 'vitest'
import { epleyOneRm, resolveOneRm } from './oneRepMax'
import type { Exercise, Session, Settings, SetRecord } from '../types'

const ex = (over: Partial<Exercise> = {}): Exercise =>
  ({ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5, ...over })

const settings = (over: Partial<Settings> = {}): Settings =>
  ({ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy', ...over })

const set = (status: SetRecord['status'], weight: number, reps: number): SetRecord => ({ status, weight, reps })

function sess(date: string, sets: SetRecord[], exerciseId = 1): Session {
  return { id: 1, routineId: 1, date, note: '', entries: [{ exerciseId, targetWeight: 0, targetReps: 0, targetSets: sets.length, sets }] }
}

describe('epleyOneRm', () => {
  it('1회면 무게 그대로', () => expect(epleyOneRm(100, 1)).toBeCloseTo(100))
  it('70kg×8회 ≈ 88.6kg', () => expect(epleyOneRm(70, 8)).toBeCloseTo(88.65, 1))
})

describe('resolveOneRm', () => {
  it('수동 1RM이 있으면 그 값 우선(source=manual)', () => {
    const r = resolveOneRm(ex({ manualOneRm: 120 }), [sess('2026-06-01', [set('done', 70, 8)])], settings())
    expect(r).toMatchObject({ value: 120, source: 'manual', lowConfidence: false })
  })

  it('기록의 ≤10회 세트에서 Epley 최댓값 추정', () => {
    const r = resolveOneRm(ex(), [sess('2026-06-01', [set('done', 60, 10), set('done', 70, 5)])], settings())
    // max(60*(1+.333), 70*(1+.1665)) = max(79.98, 81.66) = 81.66
    expect(r!.source).toBe('epley')
    expect(r!.value).toBeCloseTo(81.66, 1)
  })

  it('스킵·0kg 세트는 1RM 추정에서 제외', () => {
    // 80kg×3 이 최고지만 skipped면 제외 → 60kg×8 기준으로 추정
    const r = resolveOneRm(ex(), [sess('2026-06-01', [set('done', 60, 8), set('skipped', 80, 3), set('modified', 0, 0)])], settings())
    expect(r!.value).toBeCloseTo(60 * (1 + 0.0333 * 8), 1)
  })

  it('데드리프트는 +10% 보정', () => {
    const r = resolveOneRm(ex({ name: '데드리프트', muscle: '등' }), [sess('2026-06-01', [set('done', 100, 5)])], settings())
    expect(r!.value).toBeCloseTo(100 * (1 + 0.0333 * 5) * 1.1, 2)
  })

  it('고립운동(이두)은 lowConfidence', () => {
    const r = resolveOneRm(ex({ name: '바벨컬', muscle: '이두' }), [sess('2026-06-01', [set('done', 30, 8)])], settings())
    expect(r!.lowConfidence).toBe(true)
  })

  it('>10회 세트만 있으면 추정하되 lowConfidence', () => {
    const r = resolveOneRm(ex(), [sess('2026-06-01', [set('done', 40, 20)])], settings())
    expect(r!.lowConfidence).toBe(true)
    expect(r!.source).toBe('epley')
  })

  it('기록·수동 모두 없고 신체정보도 없으면 null', () => {
    const r = resolveOneRm(ex(), [], settings())
    expect(r).toBeNull()
  })

  it('기록·수동 없지만 신체정보 있으면 body 추정(lowConfidence)', () => {
    const r = resolveOneRm(ex(), [], settings({ bodyWeightKg: 80, sex: 'male' }))
    expect(r!.source).toBe('body')
    expect(r!.lowConfidence).toBe(true)
    expect(r!.value).toBeGreaterThan(0)
  })
})
