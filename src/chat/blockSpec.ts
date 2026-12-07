import { WIDGETS } from '../home/blueprint'
import { PARTS } from '../home/homeData'
import { TRACKER_ICONS, TRACKER_KINDS } from '../tracker/types'
import type { BarsB, ChatBlock, LineB } from './types'

/**
 * 답 블록 정의 한 곳 — 모델에게 주는 형식 설명(prompt.ts)과 답 검사(parse.ts)가 둘 다 여기서 읽는다.
 * 키·글자 수 상한·선택지를 여기서만 바꾸면 설명과 검사가 어긋나지 않는다.
 * 글 필드(text)는 설명이 s≤N(선택이면 ?)으로 자동으로 만들어지고, 검사도 같은 N을 쓴다.
 * hidden = 설명에는 안 쓰지만 모델이 보내도 받아 주는 키.
 */
type Field = { key: string; doc?: string; text?: number; optional?: true; hidden?: true }
interface BlockDef { fields: Field[]; visual?: true; note?: string }

export const LINE_RANGES: readonly LineB['range'][] = ['8w', '3m', '6m', 'all']
export const BARS_RANGES: Record<BarsB['metric'], BarsB['range'][]> = { partSets: ['4w', 'prev4w'], exerciseSets: ['4w'], weeklyCount: ['8w'], tracker: ['7d', '28d'] }
export const FLOW_NODE_TEXT = 40
export const MAX_BLOCKS = 8, MAX_VISUAL = 4, MAX_DIFFS = 2

const q = (xs: readonly string[]) => xs.map((x) => `"${x}"`).join('|')
const title: Field = { key: 'title', text: 30, optional: true }
const takeaway: Field = { key: 'takeaway', text: 80 }
const optTakeaway: Field = { ...takeaway, optional: true }

/** 모델이 보낼 수 있는 블록(설명 순서 = 이 순서). safety·notice는 앱이 직접 넣는 블록이라 여기 없다. */
export const BLOCK_SPEC = {
  text: { fields: [{ key: 'text', text: 400 }] },
  stat: { visual: true, fields: [{ key: 'ids', doc: '[factId, optional second factId]' }, { key: 'label', text: 30, optional: true }] },
  line: { visual: true, fields: [{ key: 'series', doc: '[1-3 series ids from data with the same unit, e.g. "ex:12:weekly","body:weight","tr:<uid>:<key>:daily28"]' }, { key: 'range', doc: q(LINE_RANGES) }, title, takeaway] },
  bars: {
    visual: true,
    fields: [
      { key: 'metric', doc: q(Object.keys(BARS_RANGES)) },
      { key: 'range', doc: Object.entries(BARS_RANGES).map(([m, rs]) => `${q(rs)}(${m})`).join(' |') },
      { key: 'highlight', doc: `[part keys ${PARTS.join('|')} for partSets]` },
      { key: 'series', doc: '"tr:<uid>:<key>:daily7"(tracker only)' },
      title, takeaway,
    ],
  },
  table: {
    visual: true,
    fields: [{ key: 'compare', hidden: true }, { key: 'rows', doc: '[2-6 of "freq" | "part:<part>:sets" | "ex:<id>:top" | "ex:<id>:reps"]' }, title, takeaway],
    note: 'the app compares the previous four weeks with the last four weeks and colours the worse values.',
  },
  flow: {
    visual: true,
    fields: [{ key: 'shape', doc: '"line"|"merge"' }, { key: 'nodes', doc: `[{"kind":"cause"|"effect"|"step","text":s≤${FLOW_NODE_TEXT}}, two to six]` }, title, takeaway],
    note: 'merge = causes leading into the last node.',
  },
  routineDiff: {
    fields: [
      { key: 'op', doc: '"update"|"create"' },
      { key: 'routineId', doc: 'id (update only)' },
      { key: 'name', doc: 's' },
      { key: 'exercises', doc: '[{"exerciseId":id,"targetWeight":kg,"targetReps":int,"targetSets":int,"restSeconds":int}]' },
      { key: 'reason', text: 240 },
      { key: 'declineNote', text: 200, optional: true },
    ],
    note: 'declineNote = what to try instead if the user keeps the routine.',
  },
  routineCard: { fields: [{ key: 'routineId', doc: 'id' }, { key: 'start', doc: 'true|false' }] },
  bodyMap: { visual: true, fields: [{ key: 'mode', doc: '"week"|"focus"' }, { key: 'parts', doc: `[${PARTS.join('|')}]` }, { ...title, hidden: true }, optTakeaway] },
  weekPlan: {
    visual: true,
    fields: [{ key: 'days', doc: '[seven entries Monday..Sunday: routine id or null for rest]' }, { key: 'newDays', doc: '[day indexes you newly propose]' }, { ...title, hidden: true }, { ...optTakeaway, hidden: true }],
  },
  chips: { fields: [{ key: 'items', doc: '[two or three short follow-up questions, s≤20]' }] },
  widget: {
    visual: true,
    fields: [{ key: 'type', doc: Object.keys(WIDGETS).join('|') }, { key: 'size', doc: '"m"|"l"' }, { key: 'exerciseId', doc: 'id? (lineEx, beforeAfter only)' }],
    note: 'reuse a home card.',
  },
  knowledge: {
    visual: true,
    fields: [{ key: 'id', doc: '"k:…" from data.knowledge' }, { key: 'calc', doc: '["calc:…" ids from data.calc]?' }, optTakeaway],
    note: 'the app shows the general reference and its source.',
  },
  offTopic: { fields: [{ key: 'chips', doc: '[one or two fitness questions]' }] },
  // 기록장 블록 셋은 tracker/schema.ts가 키를 검사한다(여기는 설명만)
  trackerProposal: {
    fields: [
      { key: 'name', doc: 's≤20' },
      { key: 'icon', doc: TRACKER_ICONS.join('|') },
      { key: 'kind', doc: TRACKER_KINDS.join('|') },
      { key: 'entryMode', doc: '"multi"|"daily"' },
      { key: 'fields', doc: '[1-8 of {"name":s≤20,"type":"number"|"text"|"choice"|"check"|"time"|"rating","unit":s≤6?,"min":n?,"max":n?,"decimals":0|1|2?,"options":[2-8 strings]?,"required":bool?,"summary":"sum"|"avg"|"last"?}]' },
      { key: 'goal', doc: '{"field":index,"per":"day"|"week","value":number the user said | "calc":"calc:…"}?' },
    ],
  },
  trackerChange: {
    fields: [
      { key: 'trackerUid', doc: 'uid from data.trackers' },
      { key: 'name', doc: 's?' },
      { key: 'renameFields', doc: '[{"key","name"}]?' },
      { key: 'addFields', doc: '[field]?' },
      { key: 'removeFields', doc: '[key]?' },
      { key: 'unitFields', doc: '[{"key","unit"}]?' },
      { key: 'goal', doc: '{…}|null?' },
    ],
  },
  trackerDelete: { fields: [{ key: 'trackerUid', doc: 'uid from data.trackers' }], note: 'the app asks the user to confirm before deleting.' },
} satisfies Record<string, BlockDef>

export type SpecType = keyof typeof BLOCK_SPEC
const SPEC: Record<SpecType, BlockDef> = BLOCK_SPEC

/** 검사가 받아 주는 키(t 제외) */
export const blockKeys = (t: SpecType): string[] => SPEC[t].fields.map((f) => f.key)

/** 글 필드의 글자 수 상한 — 설명의 s≤N과 같은 값 */
export function textMax(t: SpecType, key: string): number {
  const f = SPEC[t].fields.find((x) => x.key === key)
  if (!f?.text) throw new Error(`no text field ${t}.${key}`)
  return f.text
}

export const VISUAL_BLOCKS: ReadonlySet<ChatBlock['t']> = new Set((Object.keys(SPEC) as SpecType[]).filter((t) => SPEC[t].visual))

const fieldDoc = (f: Field) => f.doc ?? `s≤${f.text}${f.optional ? '?' : ''}`

/** 블록 하나의 형식 설명 한 줄 */
export function blockLine(t: SpecType): string {
  const { fields, note } = SPEC[t]
  const body = [`"t":"${t}"`, ...fields.filter((f) => !f.hidden).map((f) => `"${f.key}":${fieldDoc(f)}`)].join(',')
  return `{${body}}${note ? ` — ${note}` : ''}`
}
export const blockLines = (): string[] => (Object.keys(SPEC) as SpecType[]).map(blockLine)
