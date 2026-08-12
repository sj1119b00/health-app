import { beforeEach, describe, expect, it } from 'vitest'
import { EXERCISE_NAMES_EN, exName } from './exerciseNamesEn'
import { DEFAULT_EXERCISES } from './defaultExercises'

describe('운동 이름 영어 매핑', () => {
  beforeEach(() => localStorage.clear())

  it('시드 199개 전부 영어 이름이 있다', () => {
    for (const e of DEFAULT_EXERCISES) expect(EXERCISE_NAMES_EN[e.name], `'${e.name}' 매핑 누락`).toBeTruthy()
  })

  it('ko 모드: 원본 그대로', () => {
    expect(exName('벤치프레스')).toBe('벤치프레스')
  })

  it('en 모드: 매핑은 영어, 사용자 정의 운동은 그대로', () => {
    localStorage.setItem('health:lang', 'en')
    expect(exName('벤치프레스')).toBe('Bench Press')
    expect(exName('내가 만든 운동')).toBe('내가 만든 운동')
  })

  it('en 모드: 순수 "스쿼트"도 매핑된다(BodyInfo 미리보기 등에서 사용)', () => {
    localStorage.setItem('health:lang', 'en')
    expect(exName('스쿼트')).toBe('Squat')
  })
})
