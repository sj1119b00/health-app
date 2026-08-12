import { beforeEach, describe, expect, it } from 'vitest'
import { muscleLabel, equipLabel, goalLabel, goalHint } from './labels'
import { MUSCLES, EQUIPMENTS } from '../types'
import { EXERCISE_INFO, EXERCISE_INFO_EN, exInfo } from '../data/exerciseInfo'

describe('부위·장비 라벨', () => {
  beforeEach(() => localStorage.clear())
  it('ko: 저장값 그대로', () => {
    expect(muscleLabel('가슴')).toBe('가슴')
    expect(equipLabel('freeweight')).toBe('프리웨이트')
  })
  it('en: 전 부위·전 장비 매핑 존재', () => {
    localStorage.setItem('health:lang', 'en')
    for (const m of MUSCLES) expect(muscleLabel(m)).toMatch(/^[A-Za-z ]+$/)
    for (const e of EQUIPMENTS) expect(equipLabel(e)).toMatch(/^[A-Za-z ]+$/)
    expect(muscleLabel('가슴')).toBe('Chest')
  })
})

describe('훈련 목표 라벨·힌트', () => {
  beforeEach(() => localStorage.clear())
  it('ko: TRAINING_GOAL_LABELS 그대로', () => {
    expect(goalLabel('hypertrophy')).toBe('근비대')
    expect(goalHint('hypertrophy')).toBe('보통 헬스 · 근육 키우기')
  })
  it('en: 전 목표 매핑 존재', () => {
    localStorage.setItem('health:lang', 'en')
    for (const g of ['strength', 'hypertrophy', 'endurance'] as const) {
      expect(goalLabel(g)).toMatch(/^[A-Za-z ]+$/)
      expect(goalHint(g)).toBeTruthy()
    }
    expect(goalLabel('strength')).toBe('Strength')
  })
})

describe('exInfo (운동 보조설명)', () => {
  beforeEach(() => localStorage.clear())
  it('ko: 원본 설명 그대로', () => {
    expect(exInfo('벤치프레스')).toBe(EXERCISE_INFO['벤치프레스'])
  })
  it('en: 번역된 설명, 없는 운동은 undefined', () => {
    localStorage.setItem('health:lang', 'en')
    expect(exInfo('벤치프레스')).toBe(EXERCISE_INFO_EN['벤치프레스'])
    expect(exInfo('없는운동zzz')).toBeUndefined()
  })
  it('EXERCISE_INFO 전 키가 EXERCISE_INFO_EN에 존재(완전성)', () => {
    for (const k of Object.keys(EXERCISE_INFO)) expect(EXERCISE_INFO_EN, `'${k}' EN 번역 누락`).toHaveProperty(k)
  })
})
