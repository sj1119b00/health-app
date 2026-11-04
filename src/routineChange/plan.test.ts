import { describe, expect, it } from 'vitest'
import { parsePlan, diffRoutine, revertRow, toAction, type Answers } from './plan'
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
