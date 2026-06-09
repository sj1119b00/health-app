import { describe, it, expect } from 'vitest'
import { parseRoutineImport } from './routineImport'

describe('parseRoutineImport', () => {
  it('정상 JSON을 파싱하고 기본값을 채운다', () => {
    const json = JSON.stringify({
      routines: [
        { name: '가슴', exercises: [{ name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', weight: 60, reps: 12, sets: 4 }] },
      ],
    })
    const r = parseRoutineImport(json)
    expect(r).toHaveLength(1)
    expect(r[0].name).toBe('가슴')
    expect(r[0].exercises[0]).toEqual({ name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', weight: 60, reps: 12, sets: 4 })
  })

  it('알 수 없는 부위/장비는 기본값(가슴/freeweight)으로 보정', () => {
    const json = JSON.stringify({ routines: [{ name: 'A', exercises: [{ name: '운동', muscle: '복근', equipment: 'cable' }] }] })
    const r = parseRoutineImport(json)
    expect(r[0].exercises[0].muscle).toBe('가슴')
    expect(r[0].exercises[0].equipment).toBe('freeweight')
    expect(r[0].exercises[0]).toMatchObject({ weight: 0, reps: 10, sets: 3 }) // 숫자 기본값
  })

  it('routines 없으면 throw', () => {
    expect(() => parseRoutineImport(JSON.stringify({ foo: 1 }))).toThrow(/routines/)
  })

  it('루틴 이름 없으면 throw', () => {
    expect(() => parseRoutineImport(JSON.stringify({ routines: [{ exercises: [{ name: 'x' }] }] }))).toThrow()
  })

  it('운동 없으면 throw', () => {
    expect(() => parseRoutineImport(JSON.stringify({ routines: [{ name: 'A', exercises: [] }] }))).toThrow()
  })

  it('잘못된 JSON은 throw', () => {
    expect(() => parseRoutineImport('not json')).toThrow()
  })
})
