import { describe, expect, it } from 'vitest'
import { parsePlan, localPlan, parseQuestion, interviewSignals, scopeOf, turnsKey, makeQuestionPrompt, MIN_QUESTIONS, MAX_QUESTIONS, diffRoutine, revertRow, reconcileSetTargets, toAction, addExerciseTo, swapExerciseIn, type Question, type Scope, type Turn } from './plan'
import type { Exercise, Session } from '../types'
import type { AgentContext } from '../agent/types'
import { t } from '../i18n'

const ex = (exerciseId: number, targetWeight = 50) => ({ exerciseId, targetWeight, targetReps: 8, targetSets: 3, restSeconds: 90 })
const ctx = {
  date: '2026-11-04', facts: [], sessions: [], consultation: [],
  catalog: [1, 2, 3, 4].map((id) => ({ id, name: `e${id}`, muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 })), // i18n-ok: 테스트 데이터
  routines: [{ id: 10, name: 'A', order: 0, exercises: [ex(1), ex(2)] }, { id: 11, name: 'B', order: 1, exercises: [ex(3)] }],
} as unknown as AgentContext
const all: Scope = {}
const json = (proposals: unknown[]) => JSON.stringify({ kind: 'plan', proposals })

describe('parsePlan', () => {
  it('rejects first-set targets that disagree with headers before reaching the executor', () => {
    for (const first of [{ weight: 55, reps: 8 }, { weight: 50, reps: 9 }]) {
      const proposal = { operation: 'update', routineId: 10, name: 'A', exercises: [{ ...ex(1), targetSets: 1, setTargets: [first] }], reason: 'Adjust the routine' }
      expect(() => parsePlan(json([proposal]), ctx, all)).toThrow('INVALID_RESPONSE')
    }
    const proposal = { operation: 'update', routineId: 10, name: 'A', exercises: [{ ...ex(1), targetSets: 1, setTargets: [{ weight: 50, reps: 8 }] }], reason: 'Adjust the routine' }
    expect(parsePlan(json([proposal]), ctx, all)[0].exercises).toEqual(proposal.exercises)
  })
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
  it('rejects touching routines the user did not pick (new routines are still fine)', () => {
    expect(() => parsePlan(json([{ operation: 'delete', routineId: 11, reason: '지워요' }]), ctx, { routineIds: [10] })).toThrow() // i18n-ok: 테스트 데이터
    // 유지(keep)는 보여 주지 않는다 — 실제로 바뀌는 새 루틴만 남는다
    expect(parsePlan(json([{ operation: 'keep', routineId: 11, reason: '유지' }, { operation: 'create', name: 'C', exercises: [ex(3)], reason: '추가' }]), ctx, { routineIds: [10] }).map((p) => p.operation)).toEqual(['create']) // i18n-ok: 테스트 데이터
  })
  it('never answers "nothing to change": keep-only or identical updates are NO_CHANGE, not a plan', () => {
    expect(() => parsePlan(json([{ operation: 'keep', routineId: 10, reason: '유지' }, { operation: 'keep', routineId: 11, reason: '유지' }]), ctx, all)).toThrow('NO_CHANGE') // i18n-ok: 테스트 데이터
    expect(() => parsePlan(json([{ operation: 'update', routineId: 10, name: 'A', exercises: [ex(1), ex(2)], reason: '그대로' }]), ctx, all)).toThrow('NO_CHANGE') // i18n-ok: 테스트 데이터
    // 이름만 바꿔도 변경이다
    expect(parsePlan(json([{ operation: 'update', routineId: 10, name: 'A2', exercises: [ex(1), ex(2)], reason: '이름' }]), ctx, all)).toHaveLength(1) // i18n-ok: 테스트 데이터
    // 같은 루틴 그대로 + 다른 변경 하나 → 변경만
    expect(parsePlan(json([{ operation: 'update', routineId: 10, name: 'A', exercises: [ex(1), ex(2)], reason: '그대로' }, { operation: 'delete', routineId: 11, reason: '지워요' }]), ctx, all).map((p) => p.operation)).toEqual(['delete']) // i18n-ok: 테스트 데이터
  })
  it('tells the model the user came to change something (at least one real change)', () => {
    const { instruction } = JSON.parse(makePlanPrompt(ctx, [], all, 'en'))
    expect(instruction).toContain('at least one proposal MUST be a real change')
    expect(instruction).not.toContain('Prefer keep')
  })
})

// ── AI가 끝내 바꿀 곳을 내지 못하면 기록 규칙으로 — 결과는 늘 실제 변경 하나 이상 ──
describe('localPlan', () => {
  const changed = (out: ReturnType<typeof localPlan>, c: AgentContext) => {
    expect(out.length).toBeGreaterThan(0)
    for (const p of out) {
      expect(p.local).toBe(true)
      if (p.operation === 'update') expect(diffRoutine(c.routines.find((r) => r.id === p.routineId)!.exercises, p.exercises).some((r) => r.kind !== 'same')).toBe(true)
    }
  }
  const day = (d: string, w: number, reps: number) => ({ id: Number(d.replace(/-/g, '')), date: `${d}T10:00:00`, routineId: 10, note: '', entries: [{ exerciseId: 1, targetWeight: w, targetReps: 8, targetSets: 3, sets: [0, 1, 2].map(() => ({ status: 'done', weight: w, reps })) }] })
  it('raises weights the v2 recommendation engine says are due', () => {
    const c = { ...ctx, sessions: [day('2026-11-03', 50, 12), day('2026-11-01', 50, 12)] } as unknown as AgentContext
    const out = localPlan(c, all, Date.parse('2026-11-04T10:00:00'))
    changed(out, c)
    expect(out[0]).toMatchObject({ operation: 'update', routineId: 10 })
    expect(out[0].exercises![0].targetWeight).toBeGreaterThan(50)
  })
  it('otherwise swaps one exercise for a same-muscle variation, only inside the chosen routines', () => {
    const out = localPlan(ctx, { routineIds: [11] }, Date.parse('2026-11-04'))
    changed(out, ctx)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ operation: 'update', routineId: 11, name: 'B' })
    expect(out[0].exercises!.map((e) => e.exerciseId)).toEqual([1])
  })
  // 리뷰: 루틴 목표가 기록보다 이미 높으면 "올렸어요"라며 무게를 내리던 문제
  it('never lowers a weight it calls a raise (routine target already above the logged lift)', () => {
    const c = { ...ctx, routines: [{ id: 10, name: 'A', order: 0, exercises: [ex(1, 60), ex(2)] }], sessions: [day('2026-11-03', 50, 12), day('2026-11-01', 50, 12)] } as unknown as AgentContext
    const out = localPlan(c, all, Date.parse('2026-11-04T10:00:00'))
    changed(out, c)
    expect(out[0].reason).not.toBe(t('rc.fb.raise'))
    expect(out[0].exercises!.find((e) => e.exerciseId === 1)?.targetWeight ?? 60).toBe(60)
  })
  it('adds a set when no variation exists', () => {
    const c = { ...ctx, catalog: ctx.catalog.map((e, i) => ({ ...e, muscle: `m${i}` })) } as unknown as AgentContext
    const out = localPlan(c, { routineIds: [10] }, Date.parse('2026-11-04'))
    changed(out, c)
    expect(out[0].exercises![0].targetSets).toBe(4)
  })
  // 리뷰: 세트별 목표가 있는 운동에 세트만 늘리면 적용 검증(setTargets 수 = targetSets)에서 막혔다
  it('keeps per-set targets in step when it adds a set', () => {
    const st = [{ weight: 50, reps: 8 }, { weight: 45, reps: 10 }, { weight: 40, reps: 12 }]
    const c = { ...ctx, catalog: ctx.catalog.map((e, i) => ({ ...e, muscle: `m${i}` })), routines: [{ id: 10, name: 'A', order: 0, exercises: [{ ...ex(1), setTargets: st }, ex(2)] }] } as unknown as AgentContext
    const first = localPlan(c, { routineIds: [10] }, Date.parse('2026-11-04'))[0].exercises![0]
    expect(first.targetSets).toBe(4)
    expect(first.setTargets).toEqual([...st, st[2]])
  })
  it('creates a new routine when only a new routine was asked for or none exist', () => {
    for (const [c, scope] of [[ctx, { newOnly: true }], [{ ...ctx, routines: [] }, all]] as [AgentContext, Scope][]) {
      const out = localPlan(c, scope, Date.parse('2026-11-04'))
      expect(out).toHaveLength(1)
      expect(out[0]).toMatchObject({ operation: 'create', local: true })
      expect(out[0].exercises!.length).toBeGreaterThan(0)
      expect(toAction(out[0])).toMatchObject({ kind: 'action', operation: 'create' })
    }
  })
  it('new-routine mode only creates', () => {
    expect(() => parsePlan(json([{ operation: 'delete', routineId: 10, reason: '지워요' }]), ctx, { newOnly: true })).toThrow() // i18n-ok: 테스트 데이터
  })
})

// ── 인터뷰: 고정 질문 대신 GPT가 앞 답을 보고 하나씩 묻는다 ──
const q = (choices: Question['choices'], multi = false): Question => ({ text: 'Q', multi, choices })
const turn = (question: Question, picked: number[], extra: Partial<Turn> = {}): Turn => ({ q: question, picked, note: '', skipped: false, ...extra })
const scopeQ = q([{ label: 'All' }, { label: 'A', routineId: 10 }, { label: 'B', routineId: 11 }, { label: 'New', newRoutine: true }], true)

describe('parseQuestion', () => {
  const raw = (v: unknown) => JSON.stringify(v)
  const good = { kind: 'question', text: '어떤 루틴을 바꿀까요?', sub: '고른 루틴만 살펴봐요', multi: true, choices: [{ label: 'A', routineId: 10 }, { label: '새 루틴 추가', newRoutine: true }, { label: '주 3회', sub: '지금처럼' }] } // i18n-ok: 테스트 데이터
  it('accepts a declared question: text, buttons (routine / new routine / plain), multi-select', () => {
    expect(parseQuestion(raw(good), ctx, 1)).toEqual({ kind: 'question', question: { text: good.text, sub: good.sub, multi: true, choices: good.choices } })
    // multi는 생략하면 한 개 고르기
    expect(parseQuestion(raw({ kind: 'question', text: '얼마나 바꿀까요?', choices: [{ label: '조금' }, { label: '많이' }] }), ctx, 1)).toMatchObject({ kind: 'question', question: { multi: false } }) // i18n-ok: 테스트 데이터
  })
  it.each([
    ['digits in the question text', { ...good, text: '주 3회 할까요?' }], // i18n-ok: 테스트 데이터
    ['an unknown routine', { ...good, choices: [{ label: 'X', routineId: 99 }, { label: 'Y' }] }],
    ['routineId and newRoutine together', { ...good, choices: [{ label: 'X', routineId: 10, newRoutine: true }, { label: 'Y' }] }],
    ['newRoutine other than true/false', { ...good, choices: [{ label: 'X', newRoutine: 'yes' }, { label: 'Y' }] }],
    ['one choice', { ...good, choices: [{ label: 'X' }] }],
    ['seven choices', { ...good, choices: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ label: `c${n}` })) }],
    ['more routine buttons than routines', { ...good, choices: [{ label: 'A', routineId: 10 }, { label: 'A again', routineId: 10 }, { label: 'B', routineId: 11 }, { label: 'Z' }] }],
    ['duplicate buttons', { ...good, choices: [{ label: 'X' }, { label: 'X' }] }],
    ['extra keys', { ...good, onClick: 'x' }],
    ['code in a button', { ...good, choices: [{ label: '<b>X</b>' }, { label: 'Y' }] }],
    ['multi that is not a boolean', { ...good, multi: 'yes' }],
  ])('rejects %s', (_, v) => expect(() => parseQuestion(raw(v), ctx, 1)).toThrow('INVALID_RESPONSE'))
  // 회귀(리뷰 2026-11-05): 루틴이 5개 이상이면 "루틴마다 버튼 + 전체 + 새 루틴"이 7개를 넘어 첫 질문부터 막혔다
  it('lets the routine-picking question list every routine plus "all" and "new"', () => {
    const many = { ...ctx, routines: Array.from({ length: 8 }, (_, i) => ({ id: 20 + i, name: `R${i}`, order: i, exercises: [] })) }
    const choices = [{ label: 'All' }, ...many.routines.map((r) => ({ label: r.name, routineId: r.id })), { label: 'New', newRoutine: true }]
    expect(parseQuestion(raw({ ...good, choices }), many, 1)).toMatchObject({ kind: 'question', question: { choices } })
    expect(() => parseQuestion(raw({ ...good, choices: [...choices, ...[1, 2, 3, 4, 5].map((n) => ({ label: `c${n}` }))] }), many, 1)).toThrow('INVALID_RESPONSE') // 루틴 아닌 버튼은 6개까지
  })
  it('treats harmless empties (null, "", false) as absent instead of stopping the interview', () => {
    const v = { kind: 'question', text: 'Q', sub: '', multi: null, choices: [{ label: 'X', sub: null, routineId: null, newRoutine: false }, { label: 'Y', sub: ' ' }] }
    expect(parseQuestion(raw(v), ctx, 0)).toEqual({ kind: 'question', question: { text: 'Q', multi: false, choices: [{ label: 'X' }, { label: 'Y' }] } })
  })
  // 첫 질문은 "바꾸고 싶은 이유" — 루틴 고르기(루틴·새 루틴 버튼)가 먼저 오면 거부해 다시 묻는다
  it('rejects routine or new-routine buttons on the first question (it must be the reason)', () => {
    expect(() => parseQuestion(raw(good), ctx, 0)).toThrow('INVALID_RESPONSE')
    expect(() => parseQuestion(raw({ ...good, choices: [{ label: 'New', newRoutine: true }, { label: 'Y' }] }), ctx, 0)).toThrow('INVALID_RESPONSE')
    const why = { kind: 'question', text: '루틴을 왜 바꾸고 싶어요?', multi: true, choices: [{ label: '벤치프레스가 정체된 느낌' }, { label: '시간이 부족해요' }] } // i18n-ok: 테스트 데이터
    expect(parseQuestion(raw(why), ctx, 0)).toMatchObject({ kind: 'question', question: { multi: true, choices: why.choices } })
  })
  it(`"ready" only after ${MIN_QUESTIONS} answers, and no question past ${MAX_QUESTIONS}`, () => {
    expect(() => parseQuestion(raw({ kind: 'ready' }), ctx, MIN_QUESTIONS - 1)).toThrow('INVALID_RESPONSE')
    expect(parseQuestion(raw({ kind: 'ready' }), ctx, MIN_QUESTIONS)).toEqual({ kind: 'ready' })
    expect(() => parseQuestion(raw(good), ctx, MAX_QUESTIONS)).toThrow('INVALID_RESPONSE')
  })
})

describe('scopeOf', () => {
  it('routine buttons limit the change to those routines; a new-routine button alone means create only', () => {
    expect(scopeOf([turn(scopeQ, [1])])).toEqual({ routineIds: [10] })
    expect(scopeOf([turn(scopeQ, [1, 3])])).toEqual({ routineIds: [10] })
    expect(scopeOf([turn(scopeQ, [3])])).toEqual({ newOnly: true })
  })
  it('"all", skipped or free-text answers do not limit; the latest scope answer wins', () => {
    expect(scopeOf([turn(scopeQ, [0])])).toEqual({})
    expect(scopeOf([turn(scopeQ, [1], { skipped: true })])).toEqual({})
    expect(scopeOf([turn(scopeQ, [1], { note: 'B도 조금' })])).toEqual({}) // i18n-ok: 테스트 데이터
    expect(scopeOf([turn(scopeQ, [1]), turn(q([{ label: 'x' }, { label: 'y' }]), [0]), turn(scopeQ, [2])])).toEqual({ routineIds: [11] })
  })
})

describe('turnsKey', () => {
  it('same answers → same key (reuse the next question); a changed answer → a new key (ask again)', () => {
    const a = [turn(scopeQ, [1, 2])]
    expect(turnsKey([turn(scopeQ, [2, 1])])).toBe(turnsKey(a))
    expect(turnsKey([turn(scopeQ, [1])])).not.toBe(turnsKey(a))
    expect(turnsKey([turn(scopeQ, [1, 2], { note: 'x' })])).not.toBe(turnsKey(a))
    expect(turnsKey([turn(scopeQ, [], { skipped: true })])).toBe(turnsKey([turn(scopeQ, [1], { skipped: true, note: 'x' })]))
  })
})

describe('makeQuestionPrompt', () => {
  it('sends the interview so far and only allows "ready" after enough answers', () => {
    const turns = [turn(scopeQ, [1]), turn(q([{ label: 'light' }, { label: 'big' }]), [], { note: 'knee' }), turn(q([{ label: 'x' }, { label: 'y' }]), [], { skipped: true })]
    const p = JSON.parse(makeQuestionPrompt(ctx, turns, 'en'))
    expect(p.data.interview).toEqual([
      { question: 'Q', choices: [{ label: 'All' }, { label: 'A', routineId: 10 }, { label: 'B', routineId: 11 }, { label: 'New', newRoutine: true }], answer: ['A'] },
      { question: 'Q', choices: [{ label: 'light' }, { label: 'big' }], answer: [], note: 'knee' },
      { question: 'Q', choices: [{ label: 'x' }, { label: 'y' }], skipped: true },
    ])
    expect(p.instruction).toContain('3 answered so far')
    expect(p.instruction).toContain('English')
    expect(p.instruction).not.toContain('"kind":"ready"')
    expect(JSON.parse(makeQuestionPrompt(ctx, [...turns, turn(scopeQ, [0])], 'ko')).instruction).toContain('"kind":"ready"')
    expect(p.data.routines.map((r: { id: number }) => r.id)).toEqual([10, 11])
  })
  it('asks the reason first with personal choices, then scope, then follow-ups on the reason', () => {
    const { instruction, data } = JSON.parse(makeQuestionPrompt(ctx, [], 'en'))
    expect(instruction).toContain('The FIRST question (none answered yet) MUST ask why the user wants to change their routine (multi=true)')
    expect(instruction).toContain('personal from data.signals')
    expect(instruction.indexOf('MUST ask why')).toBeLessThan(instruction.indexOf('ask what to change'))
    expect(instruction).toContain('Then dig into the chosen reasons')
    expect(instruction).toContain('STRICT: no digits')
    expect(instruction).toContain('name that contains digits may appear only in labels')
    expect(data.signals).toEqual([{ type: 'fewRecords', sessions: 0 }])
  })
})

describe('interviewSignals', () => {
  const s = (id: number, date: string, routineId: number, lifts: [number, number][]): Session => ({ id, routineId, date: `${date}T10:00:00Z`, note: '', entries: lifts.map(([exerciseId, w]) => ({ exerciseId, targetWeight: w, targetReps: 8, targetSets: 1, sets: [{ status: w < 0 ? 'skipped' : 'done', weight: Math.abs(w), reps: 8 }] })) })
  const base = { ...ctx, date: '2026-11-04', routines: [{ id: 10, name: 'A', order: 0, exercises: [ex(1), ex(2)] }, { id: 11, name: 'B', order: 1, exercises: [ex(3)] }] }
  it('only fewRecords when there are under three sessions', () => {
    expect(interviewSignals({ ...base, sessions: [s(1, '2026-11-01', 10, [[1, 50]])] } as unknown as AgentContext)).toEqual([{ type: 'fewRecords', sessions: 1 }])
  })
  it('finds stalled, progressing, often skipped, fewer workouts and long-running routines from real records', () => {
    const sessions = [
      // 루틴 A: e1은 같은 무게로 정체, e2는 거의 안 함(건너뜀 포함). 첫 기록이 여섯 주 넘게 전
      s(1, '2026-09-10', 10, [[1, 60], [2, 30]]),
      s(2, '2026-10-08', 10, [[1, 60]]),
      s(3, '2026-10-12', 10, [[1, 60], [2, -30]]),
      s(4, '2026-10-16', 10, [[1, 60]]),
      // 루틴 B: e3 상승. 최근 두 주(10-22~11-04)는 그 전 두 주보다 적게
      s(5, '2026-10-10', 11, [[3, 40]]),
      s(6, '2026-10-14', 11, [[3, 42.5]]),
      s(7, '2026-10-30', 11, [[3, 45]]),
    ]
    const out = interviewSignals({ ...base, sessions } as unknown as AgentContext)
    expect(out).toContainEqual({ type: 'stalled', exerciseId: 1, name: 'e1', weightKg: 60, sessions: 4, weeks: 5 })
    expect(out).toContainEqual({ type: 'progressing', exerciseId: 3, name: 'e3', fromKg: 40, toKg: 45 })
    expect(out).toContainEqual({ type: 'oftenSkipped', routineId: 10, routineName: 'A', exerciseId: 2, name: 'e2', missed: 3, of: 4 })
    expect(out).toContainEqual({ type: 'sameRoutineLong', routineId: 10, name: 'A', weeks: 7, sessions: 4 })
    expect(out).toContainEqual({ type: 'fewerWorkouts', last14Days: 1, prior14Days: 5 })
    expect(out.some((x) => x.type === 'oftenSkipped' && x.exerciseId === 1)).toBe(false)
    expect(out.some((x) => x.type === 'sameRoutineLong' && x.routineId === 11)).toBe(false)
  })
  it('does not call a lift stalled within two weeks or at bodyweight zero', () => {
    const sessions = [s(1, '2026-10-25', 10, [[1, 60], [2, 0]]), s(2, '2026-10-28', 10, [[1, 60], [2, 0]]), s(3, '2026-10-31', 10, [[1, 60], [2, 0]])]
    expect(interviewSignals({ ...base, sessions } as unknown as AgentContext).filter((x) => x.type === 'stalled')).toEqual([])
  })
  it('does not call same-weight rising reps stalled, nor a newly added exercise often skipped', () => {
    // e1 60kg 고정·횟수만 다름. 마지막 기록에서 e2를 루틴에 새로 넣었다
    const at = (id: number, date: string, reps: number, more: [number, number][] = []): Session => {
      const x = s(id, date, 10, [[1, 60], ...more]); x.entries[0].sets[0].reps = reps; return x
    }
    const rising = interviewSignals({ ...base, sessions: [at(1, '2026-10-01', 8), at(2, '2026-10-08', 9), at(3, '2026-10-15', 10), at(4, '2026-10-22', 11, [[2, 20]])] } as unknown as AgentContext)
    expect(rising.some((x) => x.type === 'stalled' || x.type === 'oftenSkipped')).toBe(false)
    // 횟수도 멈추면 정체
    const flat = interviewSignals({ ...base, sessions: [at(1, '2026-10-01', 8), at(2, '2026-10-08', 10), at(3, '2026-10-15', 10), at(4, '2026-10-22', 10)] } as unknown as AgentContext)
    expect(flat).toContainEqual(expect.objectContaining({ type: 'stalled', exerciseId: 1, sessions: 4 }))
  })
  it('puts fewer workouts first so many per-exercise signals cannot crowd it out', () => {
    const catalog = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `e${i + 1}`, muscle: 'chest', equipment: 'freeweight', incrementKg: 2.5 }))
    const lifts = (w: number) => catalog.map((e) => [e.id, w] as [number, number])
    const sessions = [s(1, '2026-10-08', 0, lifts(40)), s(2, '2026-10-10', 0, lifts(42.5)), s(3, '2026-10-12', 0, lifts(45)), s(4, '2026-11-01', 0, lifts(47.5))]
    const out = interviewSignals({ ...base, catalog, sessions } as unknown as AgentContext)
    expect(out).toHaveLength(20)
    expect(out[0]).toEqual({ type: 'fewerWorkouts', last14Days: 1, prior14Days: 3 })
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

describe('세트별 목표·드롭 보존(스펙 7.6)', () => {
  // 세트별 목표 + 첫 세트 드롭이 있는 운동(저장 규칙: targetWeight/Reps = 첫 세트, targetSets = 세트 수)
  const perSet = { exerciseId: 1, targetWeight: 60, targetReps: 8, targetSets: 2, restSeconds: 90, setTargets: [{ weight: 60, reps: 8, drops: [{ weight: 45, reps: 8 }] }, { weight: 57.5, reps: 8 }] }
  const flat = (w: number, r = 8) => ({ exerciseId: 1, targetWeight: w, targetReps: r, targetSets: 2, restSeconds: 90 })
  it('reconcile keeps per-set targets of untouched exercises', () => {
    const after = reconcileSetTargets([perSet], [flat(60)])
    expect(after[0].setTargets).toEqual(perSet.setTargets)
    expect(diffRoutine([perSet], after)[0].kind).toBe('same')
  })
  it('reconcile drops per-set targets when the AI changes that exercise, and the diff says so', () => {
    const after = reconcileSetTargets([perSet], [flat(62.5, 5)])
    expect(after[0].setTargets).toBeUndefined()
    expect(diffRoutine([perSet], after)[0]).toMatchObject({ kind: 'chg', perSet: true })
    // 그 줄만 되돌리면 세트별 목표·드롭까지 원래대로
    expect(revertRow(after, diffRoutine([perSet], after)[0])[0]).toEqual(perSet)
  })
  it('diff counts a setTargets-only change as chg', () => {
    const same = { ...perSet, setTargets: [{ weight: 60, reps: 8 }, { weight: 57.5, reps: 8 }] }
    expect(diffRoutine([perSet], [same])[0]).toMatchObject({ kind: 'chg', perSet: true })
  })
  it('parsePlan keeps per-set targets the model did not touch', () => {
    const c = { ...ctx, routines: [{ id: 10, name: 'A', order: 0, exercises: [perSet, ex(2)] }] } as unknown as AgentContext
    const out = parsePlan(json([{ operation: 'update', routineId: 10, name: 'A', exercises: [flat(60), ex(2, 55)], reason: '바꿔요' }]), c, all) // i18n-ok: 테스트 데이터
    expect(out[0].exercises![0].setTargets).toEqual(perSet.setTargets)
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

// 회귀(통합 QA 2026-11-04, 실제 GPT): 프롬프트에 추이 숫자·실제 세트가 빠져 GPT가 "최근 수행 중량 기록이 없다"고 답하던 문제
import { makePlanPrompt } from './plan'
import { makeBlueprintPrompt } from '../home/composePrompt'
import { buildAgentFacts } from '../agent/facts'
describe('prompts carry real numbers', () => {
  it('plan prompt states exact cardinality, text and per-set consistency constraints', () => {
    const { instruction } = JSON.parse(makePlanPrompt(ctx, []))
    expect(instruction).toContain('1..12 proposals')
    expect(instruction).toContain('1..20 exercises')
    expect(instruction).toContain('name: 1..80 characters')
    expect(instruction).toContain('reason: 1..240 characters')
    expect(instruction).toContain('first weight/reps must equal targetWeight/targetReps')
    expect(instruction).toContain('No other keys, never null')
  })
  const catalog = [{ id: 1, name: 'Bench', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }] as Exercise[] // i18n-ok: 데이터 키
  const ses = (id: number, date: string, w: number): Session => ({ id, routineId: 1, date, note: '', entries: [{ exerciseId: 1, targetWeight: w, targetReps: 8, targetSets: 2, sets: [{ status: 'done', weight: w, reps: 8 }, { status: 'skipped', weight: w, reps: 0 }] }] })
  const sessions = [ses(2, '2026-11-03T10:00:00Z', 72.5), ses(1, '2026-10-28T10:00:00Z', 70)]
  const routines = [{ id: 1, name: 'A', order: 0, exercises: [{ exerciseId: 1, targetWeight: 70, targetReps: 8, targetSets: 2, restSeconds: 90 }] }]
  const context = { date: '2026-11-04', catalog, routines, sessions, facts: buildAgentFacts(catalog, routines, sessions, new Date('2026-11-04T00:00:00Z')), consultation: [] } as AgentContext
  it('routine plan prompt carries the interview and the scope it implies', () => {
    const turns = [turn({ text: 'Which?', multi: true, choices: [{ label: 'A', routineId: 1 }, { label: 'New', newRoutine: true }] }, [0])]
    const data = JSON.parse(makePlanPrompt(context, turns)).data
    expect(data.scope).toEqual({ routineIds: [1] })
    expect(data.interview[0]).toMatchObject({ question: 'Which?', answer: ['A'] })
    expect(data.signals).toEqual([{ type: 'fewRecords', sessions: 2 }])
  })
  it('routine plan prompt makes the first answer (the reason) the primary basis of the change', () => {
    const { instruction } = JSON.parse(makePlanPrompt(context, [], {}, 'en'))
    expect(instruction).toContain('The first answer is why the user wants a change: make it the primary basis')
  })
  it('routine plan prompt includes recent working sets and trend points', () => {
    const data = JSON.parse(makePlanPrompt(context, [])).data
    expect(data.recentSessions[0]).toEqual({ date: '2026-11-03', routineId: 1, entries: [{ exerciseId: 1, sets: [[72.5, 8]] }] }) // 건너뛴 세트 제외
    expect(data.facts.find((f: { id: string }) => f.id === 'volume-1').points.map((p: { value: number }) => p.value)).toEqual([560, 580])
  })
  it('home blueprint prompt includes trend points', () => {
    const data = JSON.parse(makeBlueprintPrompt(context, [{ id: 1, name: 'Bench' }])).data
    expect(data.facts.find((f: { id: string }) => f.id === 'volume-1').points).toHaveLength(2)
  })
})

it('diff counts a rest-time-only change (it was invisible before)', () => {
  const b = { exerciseId: 1, targetWeight: 50, targetReps: 8, targetSets: 3, restSeconds: 90 }
  expect(diffRoutine([b], [{ ...b, restSeconds: 120 }])[0].kind).toBe('chg')
})
