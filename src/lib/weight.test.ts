import { beforeEach, describe, expect, it } from 'vitest'
import { getUnit, saveUnit, kgToDisplay, displayToKg, fmtWeight, stepInDisplay } from './weight'

describe('무게 단위 헬퍼', () => {
  beforeEach(() => localStorage.clear())

  it('기본 단위는 kg, 저장하면 lb', () => {
    expect(getUnit()).toBe('kg')
    saveUnit('lb')
    expect(getUnit()).toBe('lb')
  })

  it('kg 모드: 표시·입력 무변환(소수 2자리 정리만)', () => {
    expect(kgToDisplay(62.5)).toBe(62.5)
    expect(kgToDisplay(61.234972)).toBe(61.23)
    expect(displayToKg(62.5)).toBe(62.5)
    expect(fmtWeight(60)).toBe('60kg')
  })

  it('lb 모드: 변환·왕복 안정(135lb → kg 저장 → 다시 135lb)', () => {
    saveUnit('lb')
    const kg = displayToKg(135)           // 61.23497...kg — 반올림 없이 저장
    expect(kg).toBeCloseTo(61.23497, 4)
    expect(kgToDisplay(kg)).toBe(135)     // 소수 1자리 반올림으로 왕복 안정
    expect(fmtWeight(60)).toBe('132.3lb') // 60kg = 132.277...lb
  })

  it('lb 스텝 매핑: 1.25→2.5, 2.5→5, 5→10, 그 외 2.5 배수(최소 2.5)', () => {
    saveUnit('lb')
    expect(stepInDisplay(1.25)).toBe(2.5)
    expect(stepInDisplay(2.5)).toBe(5)
    expect(stepInDisplay(5)).toBe(10)
    expect(stepInDisplay(2)).toBe(5)      // 2kg=4.41lb → 5lb
    expect(stepInDisplay(0.5)).toBe(2.5)  // 최소 2.5lb
  })

  it('kg 모드 스텝은 그대로', () => {
    expect(stepInDisplay(1.25)).toBe(1.25)
  })
})
