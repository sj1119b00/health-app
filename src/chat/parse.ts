import { PARTS, type Part } from '../home/homeData'
import { EXERCISE_WIDGETS, WIDGETS, type WidgetType } from '../home/blueprint'
import { parseAgentReply } from '../agent/model'
import { diffRoutine } from '../routineChange/plan'
import { parseTrackerChange, parseTrackerSpec } from '../tracker/schema'
import { KNOWLEDGE } from './knowledge'
import { checkCandidate } from './memory'
import { clampProposal } from './clamp'
import type { AgentAction, AgentContext } from '../agent/types'
import type { RoutineExercise } from '../types'
import type { Answer, BarsB, ChatBlock, FactPack, LineB, Meta, Rich, Seg, Topic } from './types'
import { BARS_RANGES, FLOW_NODE_TEXT, LINE_RANGES, MAX_BLOCKS, MAX_DIFFS, MAX_VISUAL, VISUAL_BLOCKS, blockKeys, textMax, type SpecType } from './blockSpec'

/**
 * 모델 답 검사(스펙 7.5). 형식 = NDJSON(한 줄에 블록 하나, 첫 줄 meta). 블록마다 따로 검사하고 틀린 블록은 조용히 뺀다.
 * 글 속 숫자는 {{f:id}} 토큰만 — 토큰 밖 숫자·%·URL·마크업·코드가 있으면 그 블록을 버린다. 없는 id면 버린다.
 * 남은 블록이 없거나 결론 글이 하나도 없으면(스트리밍으로 이미 보인 블록이 없을 때) INVALID_RESPONSE → 서비스가 형식 수리를 한 번 요청한다.
 */
export interface ParseCtx { pack: FactPack; userTexts: string[]; trackersFull: boolean; now: number }
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const invalid = (): never => { throw new Error('INVALID_RESPONSE') }
// eslint-disable-next-line no-control-regex
const UNSAFE = /[<>{}\u0000-\u001f`|#]|https?:|javascript:|data:|www\.|\b(?:eval|function)\s*\(|=>|\[[^\]]*\]\(|__|~~/i
const TOKEN = /\{\{(f|ex|rt):([^{}]+)\}\}/g
const keysOk = (v: Obj, allowed: string[]) => Object.keys(v).every((k) => k === 't' || allowed.includes(k))
/** 블록 정의(blockSpec)에 있는 키만 받는다 */
const specKeysOk = (v: Obj, t: SpecType) => keysOk(v, blockKeys(t))

/** 모델 글 → 조각(굵게 **…**만 허용). 토큰 밖 숫자 금지. */
export function parseRich(v: unknown, ctx: ParseCtx, max: number): Rich {
  if (typeof v !== 'string') return invalid()
  const s = v.trim()
  if (!s || s.length > max) return invalid()
  const plain = s.replace(TOKEN, '')
  if (UNSAFE.test(plain) || /[\p{N}%％]/u.test(plain)) return invalid()
  const out: Seg[] = []
  let bold = false
  const pushText = (txt: string) => txt.split('**').forEach((p, i) => { if (i > 0) bold = !bold; if (p) out.push(bold ? { s: p, b: true } : { s: p }) })
  let last = 0
  for (const m of s.matchAll(TOKEN)) {
    pushText(s.slice(last, m.index))
    const [whole, kind, id] = m
    if (kind === 'f') { if (!ctx.pack.facts[id]) return invalid(); out.push({ f: id }) }
    else {
      const n = Number(id)
      const ok = Number.isInteger(n) && (kind === 'ex' ? ctx.pack.exercises.some((e) => e.id === n) : ctx.pack.routines.some((r) => r.id === n))
      if (!ok) return invalid()
      out.push(kind === 'ex' ? { ex: n } : { rt: n })
    }
    last = m.index! + whole.length
  }
  pushText(s.slice(last))
  if (bold) return invalid() // 굵게 짝이 안 맞음
  return out
}
const optRich = (v: unknown, ctx: ParseCtx, max: number): Rich | undefined => { if (v === undefined || v === null || v === '') return undefined; try { return parseRich(v, ctx, max) } catch { return undefined } }
/** 칩·버튼 말: 짧고 숫자 없는 헬스 질문 */
function chip(v: unknown): string {
  if (typeof v !== 'string') return invalid()
  const s = v.trim()
  if (!s || s.length > 20 || UNSAFE.test(s) || /[\p{N}%％]/u.test(s)) return invalid()
  return s
}

export function parseMetaLine(line: string | unknown, ctx: ParseCtx): Meta | null {
  try {
    const v = typeof line === 'string' ? JSON.parse(line) : line
    if (!isObj(v) || v.t !== 'meta' || !keysOk(v, ['topic', 'title', 'summary', 'memory'])) return null
    if (!['fitness', 'offTopic', 'medical'].includes(v.topic as string)) return null
    const memory = Array.isArray(v.memory) ? v.memory.slice(0, 3).flatMap((c) => { const ok = checkCandidate(c, ctx.userTexts); return ok ? [ok] : [] }) : []
    // 제목·요약이 틀려도 답 전체를 버리지 않는다 — 앱이 질문·결론 글로 대신한다
    return { topic: v.topic as Topic, title: optRich(v.title, ctx, 40) ?? [], summary: optRich(v.summary, ctx, 160) ?? [], memory }
  } catch { return null }
}

const TABLE_ROW = (base: string): [string, string] | null => {
  if (base === 'freq') return ['freq:4w', 'freq:prev4w']
  const m = /^(part:[a-z]+:sets|ex:\d+:(?:top|reps))$/.exec(base)
  if (!m) return null
  return base.startsWith('part:') ? [`${base}4w`, `${base}Prev4w`] : [`${base}4w`, `${base}Prev4w`]
}
/** 표의 한 줄 기준 id → [최근 4주 사실 id, 그 전 4주 사실 id] */
export const tableRowFacts = TABLE_ROW

function block(v: unknown, ctx: ParseCtx): ChatBlock | null {
  if (!isObj(v) || typeof v.t !== 'string') return null
  const { pack } = ctx
  try {
    switch (v.t) {
      case 'text':
        if (!specKeysOk(v, 'text')) return null
        return { t: 'text', text: parseRich(v.text, ctx, textMax('text', 'text')) }
      case 'stat': {
        if (!specKeysOk(v, 'stat') || !Array.isArray(v.ids) || !v.ids.length || v.ids.length > 2) return null
        if (!v.ids.every((id) => typeof id === 'string' && pack.facts[id])) return null
        const label = optRich(v.label, ctx, textMax('stat', 'label'))
        return { t: 'stat', ids: v.ids as string[], ...(label ? { label } : {}) }
      }
      case 'line': {
        if (!specKeysOk(v, 'line') || !Array.isArray(v.series) || !v.series.length || v.series.length > 3) return null
        const series = v.series as string[]
        if (!series.every((id) => typeof id === 'string' && pack.series[id]) || new Set(series.map((id) => pack.series[id].unit)).size !== 1) return null
        const range = LINE_RANGES.includes(v.range as LineB['range']) ? (v.range as LineB['range']) : '8w'
        const title = optRich(v.title, ctx, textMax('line', 'title'))
        return { t: 'line', series, range, ...(title ? { title } : {}), takeaway: parseRich(v.takeaway, ctx, textMax('line', 'takeaway')) }
      }
      case 'bars': {
        if (!specKeysOk(v, 'bars')) return null
        const metric = v.metric as BarsB['metric']
        if (!Object.prototype.hasOwnProperty.call(BARS_RANGES, metric)) return null
        const highlight = Array.isArray(v.highlight) ? v.highlight.filter((h): h is string => typeof h === 'string').slice(0, 3) : []
        if (metric === 'partSets' && !highlight.every((h) => (PARTS as string[]).includes(h))) return null
        if (metric === 'tracker' && (typeof v.series !== 'string' || pack.series[v.series]?.unit !== 'tracker')) return null
        const range = BARS_RANGES[metric].includes(v.range as BarsB['range']) ? (v.range as BarsB['range']) : BARS_RANGES[metric][0]
        const title = optRich(v.title, ctx, textMax('bars', 'title'))
        return { t: 'bars', metric, range, highlight, ...(metric === 'tracker' ? { series: v.series as string } : {}), ...(title ? { title } : {}), takeaway: parseRich(v.takeaway, ctx, textMax('bars', 'takeaway')) }
      }
      case 'table': {
        if (!specKeysOk(v, 'table') || !Array.isArray(v.rows) || v.rows.length < 1 || v.rows.length > 6) return null
        const rows = v.rows as string[]
        if (!rows.every((r) => { const f = typeof r === 'string' ? TABLE_ROW(r) : null; return f && pack.facts[f[0]] }) || new Set(rows).size !== rows.length) return null
        const title = optRich(v.title, ctx, textMax('table', 'title'))
        return { t: 'table', rows, ...(title ? { title } : {}), takeaway: parseRich(v.takeaway, ctx, textMax('table', 'takeaway')) }
      }
      case 'flow': {
        if (!specKeysOk(v, 'flow') || !Array.isArray(v.nodes) || v.nodes.length < 2 || v.nodes.length > 6) return null
        const nodes = v.nodes.map((n) => {
          if (!isObj(n) || !['cause', 'effect', 'step'].includes(n.kind as string)) return invalid()
          return { kind: n.kind as 'cause' | 'effect' | 'step', text: parseRich(n.text, ctx, FLOW_NODE_TEXT) }
        })
        const title = optRich(v.title, ctx, textMax('flow', 'title'))
        return { t: 'flow', shape: v.shape === 'merge' ? 'merge' : 'line', nodes, ...(title ? { title } : {}), takeaway: parseRich(v.takeaway, ctx, textMax('flow', 'takeaway')) }
      }
      case 'routineDiff': return routineDiff(v, ctx)
      case 'routineCard':
        if (!specKeysOk(v, 'routineCard') || !pack.routines.some((r) => r.id === v.routineId)) return null
        return { t: 'routineCard', routineId: v.routineId as number, start: v.start === true }
      case 'bodyMap': {
        if (!specKeysOk(v, 'bodyMap') || !Array.isArray(v.parts) || !v.parts.length || v.parts.length > 6) return null
        if (!v.parts.every((p) => (PARTS as string[]).includes(p as string))) return null
        const title = optRich(v.title, ctx, textMax('bodyMap', 'title')), takeaway = optRich(v.takeaway, ctx, textMax('bodyMap', 'takeaway'))
        return { t: 'bodyMap', mode: v.mode === 'focus' ? 'focus' : 'week', parts: [...new Set(v.parts as Part[])], ...(title ? { title } : {}), ...(takeaway ? { takeaway } : {}) }
      }
      case 'weekPlan': {
        if (!specKeysOk(v, 'weekPlan') || !Array.isArray(v.days) || v.days.length !== 7) return null
        const days = v.days.map((d) => (d === null ? null : pack.routines.some((r) => r.id === d) ? (d as number) : invalid()))
        if (!days.some((d) => d !== null)) return null
        const newDays = Array.isArray(v.newDays) ? v.newDays.filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) < 7) : []
        const title = optRich(v.title, ctx, textMax('weekPlan', 'title')), takeaway = optRich(v.takeaway, ctx, textMax('weekPlan', 'takeaway'))
        return { t: 'weekPlan', days, newDays, ...(title ? { title } : {}), ...(takeaway ? { takeaway } : {}) }
      }
      case 'chips':
        if (!specKeysOk(v, 'chips') || !Array.isArray(v.items) || !v.items.length) return null
        return { t: 'chips', items: [...new Set(v.items.slice(0, 3).map(chip))] }
      case 'widget': {
        if (!specKeysOk(v, 'widget') || typeof v.type !== 'string' || !Object.prototype.hasOwnProperty.call(WIDGETS, v.type)) return null
        const type = v.type as WidgetType, sizes = WIDGETS[type] as readonly string[]
        const size = v.size === 'l' && sizes.includes('l') ? 'l' : 'm'
        if (v.exerciseId !== undefined && (!(EXERCISE_WIDGETS as readonly string[]).includes(type) || !pack.facts[`ex:${v.exerciseId}:sessions`])) return null
        return { t: 'widget', type, size, ...(v.exerciseId !== undefined ? { exerciseId: v.exerciseId as number } : {}) }
      }
      case 'offTopic':
        if (!specKeysOk(v, 'offTopic')) return null
        return { t: 'offTopic', chips: Array.isArray(v.chips) ? [...new Set(v.chips.slice(0, 2).map(chip))] : [] }
      case 'knowledge': {
        if (!specKeysOk(v, 'knowledge') || typeof v.id !== 'string' || !KNOWLEDGE[v.id]) return null
        const calc = Array.isArray(v.calc) ? v.calc.filter((c): c is string => typeof c === 'string' && c.startsWith('calc:') && !!pack.facts[c]).slice(0, 3) : []
        const takeaway = optRich(v.takeaway, ctx, textMax('knowledge', 'takeaway'))
        return { t: 'knowledge', id: v.id, calc, ...(takeaway ? { takeaway } : {}) }
      }
      case 'safety': return { t: 'safety' }
      case 'trackerProposal': {
        if (ctx.trackersFull) return { t: 'notice', kind: 'trackersFull' }
        const spec = parseTrackerSpec(v, { userTexts: ctx.userTexts, facts: pack.facts })
        return spec ? { t: 'trackerProposal', spec } : null
      }
      case 'trackerChange': {
        const tr = pack.trackers.find((x) => x.uid === v.trackerUid)
        const out = tr ? parseTrackerChange(v, tr, { userTexts: ctx.userTexts, facts: pack.facts }) : null
        return out && tr ? { t: 'trackerChange', trackerUid: tr.uid, ...out } : null
      }
      case 'trackerDelete': {
        const tr = pack.trackers.find((x) => x.uid === v.trackerUid)
        return tr ? { t: 'trackerDelete', trackerUid: tr.uid } : null
      }
      default: return null
    }
  } catch { return null }
}

/** 루틴 비교: update/create만(삭제는 제안하지 않는다). 행동 스키마로 검사 → 앱이 무게를 기록과 맞춤 → 실제 변경이 있어야. 기준 스냅샷을 함께 둔다. */
function routineDiff(v: Obj, ctx: ParseCtx): ChatBlock | null {
  if (!specKeysOk(v, 'routineDiff') || (v.op !== 'update' && v.op !== 'create')) return null
  const { pack } = ctx
  // 실제 모델은 이름을 {{rt:id}} 토큰으로 쓰기도 한다 — 그 루틴의 이름으로 바꾼다.
  const tok = typeof v.name === 'string' ? /^\{\{rt:(\d+)\}\}$/.exec(v.name.trim()) : null
  const name = tok ? pack.routines.find((r) => r.id === Number(tok[1]))?.name : v.name
  const agentCtx = { date: '', facts: [], sessions: [], consultation: [], catalog: pack.exercises, routines: pack.routines } as unknown as AgentContext
  const action = parseAgentReply(JSON.stringify({ kind: 'action', operation: v.op, ...(v.op === 'update' ? { routineId: v.routineId } : {}), name, exercises: v.exercises }), agentCtx) as AgentAction
  if (action.kind !== 'action' || !action.exercises || !action.name) return null
  const baseline = action.routineId !== undefined ? pack.routines.find((r) => r.id === action.routineId) : undefined
  if (v.op === 'update' && !baseline) return null
  const clamped = clampProposal({ op: v.op, ...(action.routineId !== undefined ? { routineId: action.routineId } : {}), name: action.name, exercises: action.exercises as RoutineExercise[] }, { routines: pack.routines, sessions: pack.sessions, exercises: pack.exercises, settings: pack.settings, now: ctx.now })
  if (baseline && baseline.name === clamped.name && !diffRoutine(baseline.exercises, clamped.exercises).some((r) => r.kind !== 'same')) return null
  const declineNote = optRich(v.declineNote, ctx, textMax('routineDiff', 'declineNote'))
  return { t: 'routineDiff', plan: { ...clamped, reason: parseRich(v.reason, ctx, textMax('routineDiff', 'reason')), ...(declineNote ? { declineNote } : {}) }, ...(baseline ? { baseline: structuredClone(baseline) } : {}) }
}

export function parseBlockLine(line: string | unknown, ctx: ParseCtx): ChatBlock | null {
  try { return block(typeof line === 'string' ? JSON.parse(line) : line, ctx) } catch { return null }
}

/** 줄 목록(코드 울타리·빈 줄 무시, JSON 배열도 받음) */
function items(raw: string): unknown[] {
  const text = raw.split(/\r?\n/).filter((l) => !/^\s*```/.test(l)).join('\n').trim()
  if (text.startsWith('[')) { try { const arr = JSON.parse(text); if (Array.isArray(arr)) return arr } catch { /* NDJSON으로 */ } }
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } })
}

/** 받은 블록 정리: 주제 규칙 → 결론 맨 앞 → 개수 상한(전체 8·시각 4·루틴 비교 2·칩 1, 칩은 맨 뒤) */
export function finalize(meta: Meta, blocks: ChatBlock[], dropped: number, streamed = 0): Answer {
  if (meta.topic === 'offTopic') return { meta, blocks: [blocks.find((b) => b.t === 'offTopic') ?? { t: 'offTopic', chips: [] }], dropped }
  const list = blocks.filter((b) => b.t !== 'safety' && b.t !== 'offTopic')
  const ti = list.findIndex((b) => b.t === 'text')
  if (ti > 0) list.unshift(...list.splice(ti, 1))
  let visual = 0, diffs = 0
  const kept: ChatBlock[] = []
  let chipsB: ChatBlock | undefined
  for (const b of list) {
    if (b.t === 'chips') { if (chipsB) dropped++; else chipsB = b; continue }
    if (VISUAL_BLOCKS.has(b.t) && visual++ >= MAX_VISUAL) { dropped++; continue }
    if (b.t === 'routineDiff' && diffs++ >= MAX_DIFFS) { dropped++; continue }
    kept.push(b)
  }
  const room = MAX_BLOCKS - (meta.topic === 'medical' ? 1 : 0) - (chipsB ? 1 : 0)
  dropped += Math.max(0, kept.length - room)
  const out: ChatBlock[] = [...(meta.topic === 'medical' ? [{ t: 'safety' } as ChatBlock] : []), ...kept.slice(0, room), ...(chipsB ? [chipsB] : [])]
  if (!out.some((b) => b.t !== 'safety' && b.t !== 'chips')) return invalid()
  if (!out.some((b) => b.t === 'text') && !streamed) return invalid()
  return { meta, blocks: out, dropped }
}

export function parseAnswer(raw: string, ctx: ParseCtx, opts: { streamed?: number } = {}): Answer {
  if (typeof raw !== 'string' || raw.length > 60000) return invalid()
  const list = items(raw)
  const mi = list.findIndex((x) => isObj(x) && x.t === 'meta')
  const meta = mi < 0 ? null : parseMetaLine(list[mi], ctx)
  if (!meta) return invalid()
  let dropped = 0
  const blocks: ChatBlock[] = []
  list.forEach((x, i) => { if (i === mi) return; const b = parseBlockLine(x, ctx); if (b) blocks.push(b); else dropped++ })
  return finalize(meta, blocks, dropped, opts.streamed)
}

/** Rich를 평문으로(토큰은 그대로 {{…}} 표기 — 다음 턴 압축 서술용, 모델이 id를 안다) */
export function richRaw(r: Rich): string {
  return r.map((s) => ('s' in s ? s.s : 'f' in s ? `{{f:${s.f}}}` : 'ex' in s ? `{{ex:${s.ex}}}` : `{{rt:${s.rt}}}`)).join('')
}
/** 이전 턴을 원문 JSON 대신 압축 서술로(스펙 7.5): 질문 + 결론 앞 200자 + 블록 종류 + 사용자 결정 */
export function turnDigest(question: string, a: Pick<Answer, 'blocks'>, decisions: string[]): string {
  const first = a.blocks.find((b) => b.t === 'text')
  const kinds = a.blocks.map((b) => (b.t === 'routineDiff' ? `routineDiff(${b.plan.name})` : b.t === 'trackerProposal' ? `trackerProposal(${b.spec.name})` : b.t)).join(', ')
  return [`Q: ${question.slice(0, 300)}`, first && first.t === 'text' ? `A: ${richRaw(first.text).slice(0, 200)}` : '', `blocks: ${kinds}`, decisions.length ? `user: ${decisions.join(', ')}` : ''].filter(Boolean).join(' | ')
}
