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

export const itemKey = (i: Pick<BlueprintItem, 'type' | 'exerciseId'>) => `${i.type}:${i.exerciseId ?? ''}`

// ── AI 응답 검증 ────────────────────────────────────────────────
type Obj = Record<string, unknown>
const invalid = (): never => { throw new Error('INVALID_RESPONSE') }
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : invalid())
function onlyKeys(v: Obj, allowed: string[], required: string[]) {
  if (Object.keys(v).some((k) => !allowed.includes(k)) || required.some((k) => !(k in v))) invalid()
}
/** 모델 문장: 길이·제어문자·코드/URL·숫자 금지(Hermes 에이전트 홈과 같은 규칙) */
export function modelCopy(v: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  if (typeof v !== 'string' || !v.trim() || v.length > max || /[<>\u0000-\u001f]|https?:|javascript:|data:|www\.|\b(?:eval|function)\s*\(|=>|\{[^}]*:[^}]*\}/i.test(v)) return invalid()
  if (/[\p{N}%％]/u.test(v)) return invalid()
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

// ── 사용자 편집(숨기기·고정)과 주 1회 재구성 ────────────────────────
export interface HomeLayout { items: BlueprintItem[]; composedAt: string; hidden: string[]; pinned: string[] }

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
  return { items, composedAt: now.toISOString(), hidden, pinned: pinned.filter((k) => items.some((it) => itemKey(it) === k)) }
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
