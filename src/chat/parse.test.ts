import { describe, expect, it } from 'vitest'
import { parseAnswer, parseBlockLine, parseMetaLine, parseRich, turnDigest } from './parse'
import { fixtureCtx } from './fixtures'
import type { RoutineDiffB, TextB, TrackerProposalB } from './types'

/* 테스트 데이터: 모델이 보낸 NDJSON 한 줄씩(한국어 문장은 모델 답 흉내) */
/* i18n-ok 파일 전체: 모델 응답 픽스처 */
const L = (o: unknown) => JSON.stringify(o)
const meta = (topic = 'fitness', extra: Record<string, unknown> = {}) => L({ t: 'meta', topic, title: '벤치가 안 느는 이유', summary: '벤치 {{f:ex:1:plateau}} 정체 · 가슴 세트 감소', memory: [], ...extra }) // i18n-ok
const text = (s: string) => L({ t: 'text', text: s })
const conclusion = text('벤치프레스가 **{{f:ex:1:plateau}} {{f:ex:1:last}}**에서 멈춰 있어요. 이유는 두 가지예요.') // i18n-ok
const line = L({ t: 'line', series: ['ex:1:weekly'], range: '8w', takeaway: '최근 몇 주 같은 무게예요' }) // i18n-ok
const table = L({ t: 'table', compare: '4w', rows: ['freq', 'part:chest:sets', 'ex:1:top', 'ex:1:reps'], takeaway: '가슴 세트가 줄었어요' }) // i18n-ok
const diff = L({ t: 'routineDiff', op: 'update', routineId: 1, name: '상체 A', reason: '가슴 세트를 늘리고 벤치는 무게를 조금 올려요', declineNote: '지금 루틴에서 벤치만 {{f:ex:1:last}}보다 한 칸 올려 봐도 좋아요', exercises: [ // i18n-ok
  { exerciseId: 1, targetWeight: 62.5, targetReps: 5, targetSets: 5, restSeconds: 120 },
  { exerciseId: 3, targetWeight: 20, targetReps: 10, targetSets: 3, restSeconds: 90 },
  { exerciseId: 5, targetWeight: 50, targetReps: 8, targetSets: 4, restSeconds: 90 },
] })
const chips = L({ t: 'chips', items: ['하체도 봐줘', '다른 방법'] }) // i18n-ok
const nd = (...ls: string[]) => ls.join('\n')

describe('NDJSON 답 파서 — 블록마다 따로 검사(스펙 7.5)', () => {
  it('reads a normal answer: conclusion, chart, table, routine diff and chips', () => {
    const out = parseAnswer(nd(meta(), conclusion, line, table, diff, chips), fixtureCtx())
    expect(out.meta.topic).toBe('fitness')
    expect(out.blocks.map((b) => b.t)).toEqual(['text', 'line', 'table', 'routineDiff', 'chips'])
    expect(out.dropped).toBe(0)
    expect((out.blocks[0] as TextB).text).toContainEqual({ f: 'ex:1:plateau' })
    const d = out.blocks[3] as RoutineDiffB
    expect(d.plan.exercises.map((e) => e.exerciseId)).toEqual([1, 3, 5])
    expect(d.baseline?.name).toBe('상체 A') // i18n-ok
  })
  it('keeps the good blocks when one is broken', () => {
    const out = parseAnswer(nd(meta(), conclusion, L({ t: 'line', series: ['ex:99:weekly'], range: '8w', takeaway: '없는 운동' }), table), fixtureCtx()) // i18n-ok
    expect(out.blocks.map((b) => b.t)).toEqual(['text', 'table'])
    expect(out.dropped).toBe(1)
  })
  it('throws INVALID_RESPONSE when nothing usable is left', () => {
    expect(() => parseAnswer(nd(meta(), L({ t: 'line', series: ['nope'] }), 'not json'), fixtureCtx())).toThrow('INVALID_RESPONSE')
    expect(() => parseAnswer('', fixtureCtx())).toThrow('INVALID_RESPONSE')
  })
  it('a number typed straight into prose drops that block (numbers come from tokens)', () => {
    const out = parseAnswer(nd(meta(), text('벤치가 60kg에서 멈췄어요'), conclusion), fixtureCtx()) // i18n-ok
    expect(out.blocks).toHaveLength(1)
    expect(out.dropped).toBe(1)
    expect(() => parseRich('주 3회가 좋아요', fixtureCtx(), 200)).toThrow() // i18n-ok
    expect(() => parseRich('{{f:ex:99:pr}} 정도', fixtureCtx(), 200)).toThrow() // i18n-ok
  })
  it('needs a conclusion: no text at all asks for a repair, unless blocks already showed while streaming', () => {
    expect(() => parseAnswer(nd(meta(), line, table), fixtureCtx())).toThrow('INVALID_RESPONSE')
    expect(parseAnswer(nd(meta(), line, table), fixtureCtx(), { streamed: 2 }).blocks).toHaveLength(2)
  })
  it('moves the conclusion to the front', () => {
    expect(parseAnswer(nd(meta(), line, conclusion, table), fixtureCtx()).blocks.map((b) => b.t)).toEqual(['text', 'line', 'table'])
  })
  it('off-topic keeps only the off-topic block (the copy itself is fixed app text)', () => {
    const out = parseAnswer(nd(meta('offTopic'), L({ t: 'offTopic', chips: ['단백질 얼마나 먹어야 해?', '운동이 안 느는 이유'] }), text('저녁은 파스타 어때요')), fixtureCtx()) // i18n-ok
    expect(out.blocks).toEqual([{ t: 'offTopic', chips: ['단백질 얼마나 먹어야 해?', '운동이 안 느는 이유'] }]) // i18n-ok
  })
  it('medical shows the fixed safety notice first', () => {
    const out = parseAnswer(nd(meta('medical'), text('통증이 있는 동작은 잠시 쉬고 가벼운 동작으로 바꿔 보세요')), fixtureCtx()) // i18n-ok
    expect(out.blocks.map((b) => b.t)).toEqual(['safety', 'text'])
  })
  it('limits: eight blocks, four visuals, two routine diffs', () => {
    const many = nd(meta(), conclusion, line, line, table, table, line, diff, diff, diff, text('정리하면 이래요'), chips) // i18n-ok
    const out = parseAnswer(many, fixtureCtx())
    expect(out.blocks.length).toBeLessThanOrEqual(8)
    expect(out.blocks.filter((b) => ['line', 'table'].includes(b.t))).toHaveLength(4)
    expect(out.blocks.filter((b) => b.t === 'routineDiff')).toHaveLength(2)
  })
  it('accepts a fenced answer or a JSON array of lines', () => {
    expect(parseAnswer('```json\n' + nd(meta(), conclusion) + '\n```', fixtureCtx()).blocks).toHaveLength(1)
    expect(parseAnswer(`[${meta()},${conclusion}]`, fixtureCtx()).blocks).toHaveLength(1)
  })
  it('memory candidates pass the same check (only what the user said)', () => {
    const out = parseAnswer(nd(meta('fitness', { memory: [{ kind: 'goal', text: '벤치 정체를 풀고 싶어 함' }, { kind: 'goal', text: '벤치 62.5kg 도전' }] }), conclusion), fixtureCtx()) // i18n-ok
    expect(out.meta.memory).toEqual([{ kind: 'goal', text: '벤치 정체를 풀고 싶어 함' }]) // i18n-ok
  })
})

describe('블록 종류별 검사', () => {
  it('a routine diff with no real change is dropped; deletes are never proposed', () => {
    const same = L({ t: 'routineDiff', op: 'update', routineId: 2, name: '하체 A', reason: '그대로', exercises: [{ exerciseId: 2, targetWeight: 115, targetReps: 5, targetSets: 3, restSeconds: 120 }] }) // i18n-ok
    expect(parseBlockLine(same, fixtureCtx())).toBeNull()
    expect(parseBlockLine(L({ t: 'routineDiff', op: 'delete', routineId: 2, reason: '지워요' }), fixtureCtx())).toBeNull() // i18n-ok
  })
  it('a routine name written as a {{rt:id}} token (real model output) becomes that routine name', () => {
    const b = parseBlockLine(diff.replace('"name":"상체 A"', '"name":"{{rt:1}}"'), fixtureCtx()) // i18n-ok
    expect(b?.t === 'routineDiff' && b.plan.name).toBe('상체 A') // i18n-ok
  })
  it('a tracker of a non-fitness kind is dropped', () => {
    expect(parseBlockLine(L({ t: 'trackerProposal', name: '가계부', icon: 'note', kind: 'budget', entryMode: 'multi', fields: [{ name: '금액', type: 'number', unit: '원' }] }), fixtureCtx())).toBeNull() // i18n-ok
  })
  it('a goal number the user never said is removed, the tracker itself stays', () => {
    const b = parseBlockLine(L({ t: 'trackerProposal', name: '단백질', icon: 'protein', kind: 'nutrition', entryMode: 'multi', fields: [{ name: '단백질', type: 'number', unit: 'g' }], goal: { field: 0, per: 'day', value: 75 } }), fixtureCtx()) as TrackerProposalB // i18n-ok
    expect(b.spec.goal).toBeUndefined()
    const said = parseBlockLine(L({ t: 'trackerProposal', name: '단백질', icon: 'protein', kind: 'nutrition', entryMode: 'multi', fields: [{ name: '단백질', type: 'number', unit: 'g' }], goal: { field: 0, per: 'day', calc: 'calc:protein.daily' } }), fixtureCtx()) as TrackerProposalB // i18n-ok
    expect(said.spec.goal).toMatchObject({ lo: 115, hi: 160, source: 'calc' })
  })
  it('a tracker proposal while ten trackers exist becomes the fixed "full" notice', () => {
    expect(parseBlockLine(L({ t: 'trackerProposal', name: '물', icon: 'water', kind: 'water', entryMode: 'multi', fields: [{ name: '물', type: 'number', unit: 'ml' }] }), fixtureCtx({ trackersFull: true }))).toEqual({ t: 'notice', kind: 'trackersFull' }) // i18n-ok
  })
  it('meta line: title and summary are checked rich text', () => {
    expect(parseMetaLine(meta(), fixtureCtx())?.title).toEqual([{ s: '벤치가 안 느는 이유' }]) // i18n-ok
    expect(parseMetaLine(L({ t: 'meta', topic: 'gossip', title: 'x', summary: 'y', memory: [] }), fixtureCtx())).toBeNull()
  })
  it('chips, knowledge, widget, week plan and body map validate their ids', () => {
    expect(parseBlockLine(L({ t: 'chips', items: ['주 3회는 어때'] }), fixtureCtx())).toBeNull() // i18n-ok: 숫자 든 칩
    expect(parseBlockLine(L({ t: 'knowledge', id: 'k:protein.gPerKg', calc: ['calc:protein.daily'] }), fixtureCtx())).toMatchObject({ t: 'knowledge' })
    expect(parseBlockLine(L({ t: 'knowledge', id: 'k:made.up', calc: [] }), fixtureCtx())).toBeNull()
    expect(parseBlockLine(L({ t: 'widget', type: 'goalRing', size: 'm' }), fixtureCtx())).toMatchObject({ t: 'widget', type: 'goalRing', size: 'm' })
    expect(parseBlockLine(L({ t: 'widget', type: 'pieChart' }), fixtureCtx())).toBeNull()
    expect(parseBlockLine(L({ t: 'weekPlan', days: [1, null, 2, null, 1, null, null], newDays: [4] }), fixtureCtx())).toMatchObject({ t: 'weekPlan' })
    expect(parseBlockLine(L({ t: 'weekPlan', days: [9, null, null, null, null, null, null], newDays: [] }), fixtureCtx())).toBeNull()
    expect(parseBlockLine(L({ t: 'bodyMap', mode: 'focus', parts: ['chest'] }), fixtureCtx())).toMatchObject({ parts: ['chest'] })
  })
})

describe('다음 턴용 압축 서술', () => {
  it('keeps the start of the conclusion and the block kinds, never raw JSON', () => {
    const out = parseAnswer(nd(meta(), conclusion, line, diff), fixtureCtx())
    const d = turnDigest('요즘 운동이 안 느는 것 같아', out, ['routineDiff:accepted']) // i18n-ok
    expect(d).toContain('요즘 운동이 안 느는 것 같아') // i18n-ok
    expect(d).toContain('line')
    expect(d).toContain('routineDiff')
    expect(d).toContain('accepted')
    expect(d).not.toContain('{"t"')
  })
})
