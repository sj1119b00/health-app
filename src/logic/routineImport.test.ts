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
    const json = JSON.stringify({ routines: [{ name: 'A', exercises: [{ name: '운동', muscle: '전완', equipment: 'cable' }] }] })
    const r = parseRoutineImport(json)
    expect(r[0].exercises[0].muscle).toBe('가슴')
    expect(r[0].exercises[0].equipment).toBe('freeweight')
    expect(r[0].exercises[0]).toMatchObject({ weight: 0, reps: 10, sets: 3 }) // 숫자 기본값
  })

  it('세트 수는 1~20 정수로 맞춘다(소수·0·아주 큰 수가 운동 화면을 멈추지 않게)', () => {
    const ex = (sets: unknown) => ({ name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', sets })
    const json = JSON.stringify({ routines: [{ name: 'A', exercises: [ex(3.5), ex(0), ex(100000), ex('4세트')] }] })
    expect(parseRoutineImport(json)[0].exercises.map((e) => e.sets)).toEqual([4, 1, 20, 4])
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

  it('```json 코드블록으로 감싸진 것도 파싱', () => {
    const fenced = '```json\n{ "routines": [ { "name": "A", "exercises": [ { "name": "벤치" } ] } ] }\n```'
    const r = parseRoutineImport(fenced)
    expect(r[0].name).toBe('A')
  })

  it('앞뒤 설명 문장이 붙어도 파싱', () => {
    const prose = '네, 루틴을 만들었어요:\n{ "routines": [ { "name": "B", "exercises": [ { "name": "스쿼트" } ] } ] }\n도움이 됐길 바라요!'
    const r = parseRoutineImport(prose)
    expect(r[0].name).toBe('B')
  })

  it('스마트 따옴표(" ")로 된 JSON도 교정해서 파싱', () => {
    const smart = '{“routines”:[{“name”:“상체”,“exercises”:[{“name”:“벤치프레스”,“muscle”:“가슴”,“equipment”:“freeweight”,“weight”:60,“reps”:5,“sets”:5}]}]}'
    const r = parseRoutineImport(smart)
    expect(r[0].name).toBe('상체')
    expect(r[0].exercises[0]).toMatchObject({ name: '벤치프레스', muscle: '가슴', weight: 60, reps: 5, sets: 5 })
  })

  it('최상위가 배열인 형태도 허용', () => {
    const arr = '[ { "name": "C", "exercises": [ { "name": "데드리프트", "weight": "100kg" } ] } ]'
    const r = parseRoutineImport(arr)
    expect(r[0].name).toBe('C')
    expect(r[0].exercises[0].weight).toBe(100) // "100kg" 문자열도 숫자로
  })
})
