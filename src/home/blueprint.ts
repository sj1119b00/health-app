/**
 * AI 구성 홈의 "설계도". AI는 위젯 카탈로그 안에서 종류·크기·순서·대상 운동과 상세보기용 분석 문장만 고른다.
 * 숫자·그래프는 앱이 기록에서 그린다(homeData). AI 문장은 카드 겉면에 나오지 않고 상세보기에만 나온다.
 * 스펙: docs/superpowers/specs/2026-11-04-ai-personalization-ux-design.md §4
 */

import { parseAIJson } from '../lib/aiJson'

export type WidgetSize = 's' | 'm' | 'l'
export const WIDGETS = {
  bigNumber: ['s', 'm'], numberGroup: ['m', 'l'], prBadge: ['s', 'm'],
  lineEx: ['s', 'm', 'l'], lineMulti: ['m', 'l'], sparkline: ['m', 'l'], bodyTrend: ['s', 'm', 'l'],
  weeklyVolume: ['s', 'm', 'l'], partSets: ['s', 'm', 'l'], stackedParts: ['m', 'l'], goalRing: ['s', 'm'],
  heatGrass: ['m', 'l'], weekDots: ['s', 'm'], miniCalendar: ['s', 'm'], dayHourHeat: ['m', 'l'],
  donutParts: ['s', 'm'], radarParts: ['s', 'm', 'l'], bodyMap: ['m', 'l'],
  tableRecent: ['m', 'l'], tablePR: ['m', 'l'], tableWeekCompare: ['m'], weightChange: ['m'],
  beforeAfter: ['s', 'm'], rankBars: ['m', 'l'], flow: ['m', 'l'],
} as const satisfies Record<string, readonly WidgetSize[]>
export type WidgetType = keyof typeof WIDGETS

export interface FlowSpec { nodes: string[]; cycle: boolean }
export interface BlueprintItem {
  type: WidgetType
  size: WidgetSize
  /** 운동 하나를 다루는 위젯(lineEx·beforeAfter)의 대상 */
  exerciseId?: number
  /** 상세보기 "AI 분석" 문장(숫자 금지 — 숫자는 앱이 사실에서 그린다) */
  analysis?: string
  /** flow 위젯: 2~5개 노드, 순환 여부 */
  flow?: FlowSpec
}

/** 기본 배치 = 지금 홈의 카드 그대로(신규 사용자·AI 사용 불가·구성 전) */
export const DEFAULT_BLUEPRINT: BlueprintItem[] = [
  { type: 'numberGroup', size: 'l' },
  { type: 'tableRecent', size: 'l' },
  { type: 'weightChange', size: 'm' },
]
/** 홈에 실제로 그려지는 카드가 이보다 적으면 기본 배치로 돌아간다(HomeGrid) — AI 배치 검증(checkComposition)도 같은 기준 */
export const MIN_HOME_CARDS = 3

export const itemKey = (i: Pick<BlueprintItem, 'type' | 'exerciseId'>) => `${i.type}:${i.exerciseId ?? ''}`

// ── AI 응답 검증 ────────────────────────────────────────────────
type Obj = Record<string, unknown>
const invalid = (): never => { throw new Error('INVALID_RESPONSE') }
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : invalid())
function onlyKeys(v: Obj, allowed: string[], required: string[]) {
  if (Object.keys(v).some((k) => !allowed.includes(k)) || required.some((k) => !(k in v))) invalid()
}
/**
 * 모델 문장: 길이·제어문자·코드/URL·숫자 금지(Hermes 에이전트 홈과 같은 규칙).
 * digits = 숫자 허용 — 측정값이 아니라 사용자가 고르는 답(예: 루틴 변경 질문의 "주 3회" 선택지)에만.
 */
export function modelCopy(v: unknown, max: number, digits = false): string {
  // eslint-disable-next-line no-control-regex
  if (typeof v !== 'string' || !v.trim() || v.length > max || /[<>\u0000-\u001f]|https?:|javascript:|data:|www\.|\b(?:eval|function)\s*\(|=>|\{[^}]*:[^}]*\}/i.test(v)) return invalid()
  if (!digits && /[\p{N}%％]/u.test(v)) return invalid()
  return v.trim()
}

/** 설계도 JSON 검증. 카탈로그 밖 위젯·지원하지 않는 크기·없는 운동·숫자 들어간 문장은 응답 전체를 거부한다. */
export function parseBlueprint(raw: string, exerciseIds: Set<number>): BlueprintItem[] {
  try {
    if (raw.length > 16000) return invalid()
    const v = obj(parseAIJson(raw))
    onlyKeys(v, ['kind', 'items'], ['kind', 'items'])
    if (v.kind !== 'home' || !Array.isArray(v.items) || v.items.length < 3 || v.items.length > 10) return invalid()
    const seen = new Set<string>()
    return v.items.map((value) => {
      const it = obj(value)
      onlyKeys(it, ['type', 'size', 'exerciseId', 'analysis', 'flow'], ['type', 'size'])
      const type = it.type as WidgetType
      if (!(type in WIDGETS)) return invalid()
      const sizes = WIDGETS[type] as readonly WidgetSize[]
      if (!sizes.includes(it.size as WidgetSize)) return invalid()
      const item: BlueprintItem = { type, size: it.size as WidgetSize }
      if (it.exerciseId !== undefined) {
        if (typeof it.exerciseId !== 'number' || !exerciseIds.has(it.exerciseId)) return invalid()
        item.exerciseId = it.exerciseId
      }
      if (it.analysis !== undefined) item.analysis = modelCopy(it.analysis, 240)
      if (type === 'flow') {
        const f = obj(it.flow)
        onlyKeys(f, ['nodes', 'cycle'], ['nodes', 'cycle'])
        if (!Array.isArray(f.nodes) || f.nodes.length < 2 || f.nodes.length > 5 || typeof f.cycle !== 'boolean') return invalid()
        item.flow = { nodes: f.nodes.map((n) => modelCopy(n, 16)), cycle: f.cycle }
      } else if (it.flow !== undefined) return invalid()
      const key = itemKey(item)
      if (type !== 'flow' && seen.has(key)) return invalid()
      seen.add(key)
      return item
    })
  } catch { return invalid() }
}

// ── AI가 짰다는 게 보이는 최소 조건 ────────────────────────────────
/**
 * AI 없이도 기본 홈에 늘 있는 카드(이번 주·최근 기록·지난주 대비 무게 변화 — 이번 주 도트는 이번 주 카드의 일부).
 * 이것만으로 홈을 채우면 사용자는 AI가 연동됐는지 알 수 없다.
 */
export const BASIC_TYPES: readonly WidgetType[] = ['numberGroup', 'tableRecent', 'weightChange', 'weekDots']
/** 고정 영역(그릿·운동 시작)·기본 카드·사용자가 고정한 카드 말고 AI가 반드시 새로 넣는 카드 수 */
export const MIN_NEW_CARDS = 2

/** 지금 기록으로 그릴 수 있는 위젯 — 운동 하나를 다루는 위젯(lineEx·beforeAfter)은 그릴 수 있는 운동 id까지 */
export interface DrawableWidget { type: WidgetType; exerciseIds?: number[] }
export interface ComposeRule {
  /** 프롬프트에 넘기는 "그릴 수 있는 위젯" 목록 */
  drawable: DrawableWidget[]
  /** 홈과 같은 기준의 실제 그리기 판정(widgets.renderable) */
  canDraw: (item: BlueprintItem) => boolean
  /** 지금 배치에서 사용자가 고정·숨긴 카드 키 */
  pinned: string[]
  hidden: string[]
}
const isNewCard = (it: Pick<BlueprintItem, 'type' | 'exerciseId'>, rule: Pick<ComposeRule, 'pinned' | 'hidden'>) =>
  !BASIC_TYPES.includes(it.type) && !rule.pinned.includes(itemKey(it)) && !rule.hidden.includes(itemKey(it))

/** 이번 구성에 요구할 새 카드 수 — 기록이 거의 없어 그릴 수 있는 새 카드가 모자라면 그만큼만 */
export function newCardTarget(rule: Pick<ComposeRule, 'drawable' | 'pinned' | 'hidden'>): number {
  const keys = new Set(rule.drawable
    .flatMap((w) => (w.exerciseIds ? w.exerciseIds.map((exerciseId) => ({ type: w.type, exerciseId })) : [{ type: w.type }]))
    .filter((it) => isNewCard(it, rule)).map(itemKey))
  return Math.min(MIN_NEW_CARDS, keys.size)
}

/**
 * AI 배치가 사용자 눈에 "연동됐다"로 보이는지 확인한다. 실제로 그려지는 카드가 MIN_HOME_CARDS장 이상이고(아니면 홈이 기본 배치로 돌아간다),
 * 그중 기본·고정·숨긴 카드가 아닌 새 카드가 newCardTarget장 이상이어야 한다. 못 미치면 TOO_FEW_NEW_CARDS.
 */
export function checkComposition(items: BlueprintItem[], rule: ComposeRule): BlueprintItem[] {
  const shown = items.filter((it) => !rule.hidden.includes(itemKey(it)) && rule.canDraw(it))
  const cards = new Set([...shown.map(itemKey), ...rule.pinned]) // 고정 카드는 다시 짜도 그 자리에 남는다
  const fresh = new Set(shown.filter((it) => isNewCard(it, rule)).map(itemKey))
  if (cards.size < MIN_HOME_CARDS || fresh.size < newCardTarget(rule)) throw new Error('TOO_FEW_NEW_CARDS')
  return items
}

/** 새 카드 규칙의 판 — 배치에 남겨 이 규칙 전에 짠 배치를 알아본다 */
export const HOME_RULE = 2

// ── 사용자 편집(숨기기·고정)과 주 1회 재구성 ────────────────────────
export interface HomeLayout { items: BlueprintItem[]; composedAt: string; hidden: string[]; pinned: string[]; /** 짤 때의 새 카드 규칙 판(없으면 규칙 전) */ rule?: number }

/** 새 설계도를 적용: 고정 카드는 그 자리·크기 그대로, 숨긴 카드는 다시 넣지 않는다. */
export function mergeLayout(prev: HomeLayout | null, next: BlueprintItem[], now: Date): HomeLayout {
  const hidden = prev?.hidden ?? [], pinned = prev?.pinned ?? []
  const keep = new Map<number, BlueprintItem>()
  prev?.items.forEach((it, i) => { if (pinned.includes(itemKey(it))) keep.set(i, it) })
  const keptKeys = new Set([...keep.values()].map(itemKey))
  const queue = next.filter((it) => !hidden.includes(itemKey(it)) && !keptKeys.has(itemKey(it)))
  const total = Math.max(keep.size + queue.length, ...[...keep.keys()].map((i) => i + 1))
  const items: BlueprintItem[] = []
  for (let i = 0; i < total; i++) {
    const fixed = keep.get(i)
    if (fixed) items.push(fixed)
    else if (queue.length) items.push(queue.shift()!)
  }
  return { items, composedAt: now.toISOString(), hidden, pinned: pinned.filter((k) => items.some((it) => itemKey(it) === k)), rule: HOME_RULE }
}

/**
 * 설정 › 홈 배치 초기화: 고정·숨김을 풀고 기본 카드로. 지금 규칙 판을 남긴다 — 사용자가 고른 기본 배치를
 * 새 카드 규칙(needsRuleUpgrade) 때문에 곧바로 다시 짜지 않게(다음 구성은 주 1회 그대로).
 */
export function defaultLayout(now: Date): HomeLayout {
  return { items: DEFAULT_BLUEPRINT, composedAt: now.toISOString(), hidden: [], pinned: [], rule: HOME_RULE }
}

/**
 * 새 카드 규칙 전에 짠 배치가 새 카드를 못 보이면(기본 카드뿐 등) 주 1회를 기다리지 않고 한 번 다시 짠다 — 업데이트 직후에도 연동이 보이게.
 * AI가 짠 카드 그대로 본다: 고정한 카드도 새 카드로 세고, 숨긴 카드도 그대로 센다 — 숨기기는 사용자의 선택이라 그 한 번에 홈 전체를 다시 짜지 않게.
 * 규칙 뒤에 짠 배치·설정에서 처음으로 돌린 배치(defaultLayout)는 주기 전엔 다시 짜지 않는다.
 * makeRule은 규칙 전 배치일 때만 부른다 — 그릴 수 있는 위젯 판정은 기록 전체를 훑어 비싸다.
 */
export function needsRuleUpgrade(layout: HomeLayout | null, makeRule: () => ComposeRule): boolean {
  if (!layout || layout.rule === HOME_RULE) return false
  const rule = makeRule()
  try { checkComposition(layout.items, { ...rule, pinned: [], hidden: [] }); return false } catch { return true }
}

/** 처음이거나, 지난 구성 후 7일이 지났고 그 뒤에 운동을 끝냈을 때만 다시 짠다(쉬는 주엔 아무 일도 없음). */
export function shouldRecompose(layout: HomeLayout | null, lastWorkoutAt: string | undefined, now: Date): boolean {
  if (!layout) return true
  const composed = new Date(layout.composedAt)
  if (now.getTime() - composed.getTime() < 7 * 86400000) return false
  return !!lastWorkoutAt && new Date(lastWorkoutAt) > composed
}

export function toggleKey(list: string[], key: string): string[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key]
}
