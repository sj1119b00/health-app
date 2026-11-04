import { describe, expect, it } from 'vitest'
import { parsePlan, diffRoutine, revertRow, toAction, addExerciseTo, swapExerciseIn, type Answers } from './plan'
import type { Exercise, Session } from '../types'
import type { AgentContext } from '../agent/types'

const ex = (exerciseId: number, targetWeight = 50) => ({ exerciseId, targetWeight, targetReps: 8, targetSets: 3, restSeconds: 90 })
const ctx = {
  date: '2026-11-04', facts: [], sessions: [], consultation: [],
  catalog: [1, 2, 3, 4].map((id) => ({ id, name: `e${id}`, muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 })), // i18n-ok: 테스트 데이터
  routines: [{ id: 10, name: 'A', order: 0, exercises: [ex(1), ex(2)] }, { id: 11, name: 'B', order: 1, exercises: [ex(3)] }],
} as unknown as AgentContext
const all: Answers = { target: 'all', picked: [], notes: [] }
const json = (proposals: unknown[]) => JSON.stringify({ kind: 'plan', proposals })

describe('parsePlan', () => {
  it('accepts keep/update/delete/create proposals validated by the agent action schema', () => {
    const out = parsePlan(json([
      { operation: 'update', routineId: 10, name: 'A', exercises: [ex(1, 52.5), ex(4)], reason: '케이블 대신 딥스로 바꿔요' }, // i18n-ok: 테스트 데이터
      { operation: 'delete', routineId: 11, reason: '새 루틴 두 개로 나눠요' }, // i18n-ok: 테스트 데이터
      { operation: 'create', name: 'C1', exercises: [ex(3)], reason: '하체만 따로 해요' }, // i18n-ok: 테스트 데이터
    ]), ctx, all)
    expect(out.map((p) => p.operation)).toEqual(['update', 'delete', 'create'])
    expect(toAction(out[1])).toEqual({ kind: 'action', operation: 'delete', routineId: 11 })
  })
  it.each([
    ['numbers in reason', [{ operation: 'keep', routineId: 10, reason: '주 3회가 좋아요' }]], // i18n-ok: 테스트 데이터
    ['unknown exercise', [{ operation: 'update', routineId: 10, name: 'A', exercises: [ex(99)], reason: '바꿔요' }]], // i18n-ok: 테스트 데이터
    ['unknown routine', [{ operation: 'delete', routineId: 99, reason: '지워요' }]], // i18n-ok: 테스트 데이터
    ['two proposals for one routine', [{ operation: 'keep', routineId: 10, reason: '유지' }, { operation: 'delete', routineId: 10, reason: '삭제' }]], // i18n-ok: 테스트 데이터
    ['extra keys', [{ operation: 'keep', routineId: 10, reason: '유지', run: 'x' }]], // i18n-ok: 테스트 데이터
  ])('rejects %s', (_, proposals) => expect(() => parsePlan(json(proposals), ctx, all)).toThrow('INVALID_RESPONSE'))
  it('rejects touching routines the user did not pick', () => {
    expect(() => parsePlan(json([{ operation: 'delete', routineId: 11, reason: '지워요' }]), ctx, { target: 'pick', picked: [10], notes: [] })).toThrow() // i18n-ok: 테스트 데이터
  })
  it('new-routine mode only creates', () => {
    expect(() => parsePlan(json([{ operation: 'delete', routineId: 10, reason: '지워요' }]), ctx, { target: 'new', picked: [], notes: [] })).toThrow() // i18n-ok: 테스트 데이터
  })
})

describe('diff', () => {
  it('marks out / in / changed / same and can revert one change', () => {
    const rows = diffRoutine([ex(1), ex(2), ex(3)], [ex(1), ex(2, 55), ex(4)])
    expect(rows.map((r) => `${r.kind}:${r.exerciseId}`)).toEqual(['same:1', 'chg:2', 'out:3', 'in:4'])
    const after = [ex(1), ex(2, 55), ex(4)]
    expect(revertRow(after, rows[3]).map((e) => e.exerciseId)).toEqual([1, 2])
    expect(revertRow(after, rows[1]).find((e) => e.exerciseId === 2)?.targetWeight).toBe(50)
    expect(revertRow(after, rows[2]).map((e) => e.exerciseId)).toEqual([1, 2, 4, 3])
  })
})

describe('사용자 편집(운동 바꿔 넣기·추가)', () => {
  const bar = { id: 5, name: 'Row', muscle: '등', equipment: 'freeweight', incrementKg: 2.5 } as Exercise // i18n-ok: 부위 키
  const dip = { id: 6, name: 'Dip', muscle: '삼두', equipment: 'bodyweight', incrementKg: 0 } as Exercise // i18n-ok
  const sessions = [
    { id: 1, routineId: 1, date: '2026-10-01T10:00:00.000Z', note: '', entries: [{ exerciseId: 5, targetWeight: 0, targetReps: 0, targetSets: 0, sets: [{ status: 'done', weight: 50, reps: 10 }] }] },
    { id: 2, routineId: 1, date: '2026-10-20T10:00:00.000Z', note: '', entries: [{ exerciseId: 5, targetWeight: 0, targetReps: 0, targetSets: 0, sets: [{ status: 'done', weight: 60, reps: 8 }, { status: 'done', weight: 55, reps: 10 }, { status: 'skipped', weight: 90, reps: 1 }] }] },
  ] as Session[]
  const after = [{ exerciseId: 1, targetWeight: 40, targetReps: 12, targetSets: 4, restSeconds: 75 }]
  it('추가: 최근 기록의 가장 무거운 세트로 시작, 3세트, 같은 루틴의 휴식', () => {
    expect(addExerciseTo(after, bar, sessions)).toEqual([...after, { exerciseId: 5, targetWeight: 60, targetReps: 8, targetSets: 3, restSeconds: 75 }])
  })
  it('기록 없는 운동: 맨몸 0kg · 기구 20kg, 10회', () => {
    expect(addExerciseTo([], dip, sessions)[0]).toMatchObject({ exerciseId: 6, targetWeight: 0, targetReps: 10, restSeconds: 90 })
    expect(addExerciseTo([], { ...bar, id: 8 }, sessions)[0]).toMatchObject({ targetWeight: 20, targetReps: 10 })
  })
  it('바꿔 넣기: 같은 자리·세트·휴식 유지, 무게는 새 운동 기준(기록 없으면 횟수는 원래 값)', () => {
    const two = [...after, { exerciseId: 2, targetWeight: 30, targetReps: 10, targetSets: 3, restSeconds: 60 }]
    expect(swapExerciseIn(two, 1, dip, sessions)).toEqual([{ exerciseId: 6, targetWeight: 0, targetReps: 12, targetSets: 4, restSeconds: 75 }, two[1]])
    expect(diffRoutine(two, swapExerciseIn(two, 1, bar, sessions)).map((r) => r.kind)).toEqual(['out', 'same', 'in'])
  })
})
