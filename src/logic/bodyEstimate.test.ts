import { describe, it, expect } from 'vitest'
import { estimateOneRmFromBody } from './bodyEstimate'
import type { Settings } from '../types'

const base = (over: Partial<Settings>): Settings => ({ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy', ...over })

describe('estimateOneRmFromBody', () => {
  it('체중 없으면 null', () => {
    expect(estimateOneRmFromBody('가슴', base({ sex: 'male' }))).toBeNull()
  })

  it('남성 80kg 가슴 ≈ 80×0.75', () => {
    const r = estimateOneRmFromBody('가슴', base({ sex: 'male', bodyWeightKg: 80 }))
    expect(r!.value).toBeCloseTo(60, 1)
  })

  it('성별 미지정이면 neutral 배수(남성보다 보수적)', () => {
    const male = estimateOneRmFromBody('가슴', base({ sex: 'male', bodyWeightKg: 80 }))!.value
    const neutral = estimateOneRmFromBody('가슴', base({ bodyWeightKg: 80 }))!.value
    expect(neutral).toBeLessThan(male)
  })

  it('골격근량이 많으면 상향 보정(최대 +10%)', () => {
    const plain = estimateOneRmFromBody('하체', base({ sex: 'male', bodyWeightKg: 80 }))!.value
    const muscly = estimateOneRmFromBody('하체', base({ sex: 'male', bodyWeightKg: 80, skeletalMuscleKg: 45 }))!.value
    expect(muscly).toBeGreaterThan(plain)
    expect(muscly).toBeLessThanOrEqual(plain * 1.1 + 0.001)
  })
})
