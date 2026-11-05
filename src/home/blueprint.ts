/**
 * 홈 카드 "설계도". 홈은 위젯 25종을 늘 모두 보여 준다(사용자가 숨긴 카드만 빠진다).
 * AI는 (1) 25종 전부의 중요도 순서와 (2) 위젯별 채움(어느 운동을 보일지·흐름도 노드·상세보기 "AI 분석" 문장)만 고른다.
 * AI는 카드를 빼지 못하고 숫자도 만들지 못한다 — 숫자·그래프는 앱이 기록에서 그린다(homeData).
 * AI가 없으면(연결 안 됨·웹·실패·첫 구성 전) 캔버스 순서(DEFAULT_ORDER)와 앱이 고른 기본값으로 그린다.
 */

import { parseAIJson } from '../lib/aiJson'

export type WidgetSize = 's' | 'm' | 'l'
/** 위젯 카탈로그와 위젯마다 그릴 수 있는 크기(상세 화면은 가장 큰 크기로 그린다) */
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

/** 홈 기본 순서와 홈 카드 크기(캔버스 App.dc.html homeWidgets) */
const HOME_WIDGETS: readonly (readonly [WidgetType, WidgetSize])[] = [
  ['numberGroup', 'm'], ['goalRing', 's'], ['weekDots', 's'], ['lineEx', 'm'], ['bigNumber', 's'], ['prBadge', 's'],
  ['tableRecent', 'm'], ['weightChange', 'm'], ['flow', 'm'], ['sparkline', 'm'], ['donutParts', 's'], ['bodyTrend', 's'],
  ['weeklyVolume', 'm'], ['partSets', 's'], ['miniCalendar', 's'], ['lineMulti', 'm'], ['heatGrass', 'm'], ['radarParts', 's'],
  ['beforeAfter', 's'], ['bodyMap', 'm'], ['stackedParts', 'm'], ['dayHourHeat', 'm'], ['tablePR', 'm'], ['tableWeekCompare', 'm'], ['rankBars', 'm'],
]
export const DEFAULT_ORDER: readonly WidgetType[] = HOME_WIDGETS.map(([type]) => type)
export const HOME_SIZE = Object.fromEntries(HOME_WIDGETS) as Record<WidgetType, WidgetSize>

/** 운동 하나를 골라 그리는 위젯 — AI(또는 앱 기본값)가 exerciseId를 채운다 */
export const EXERCISE_WIDGETS = ['lineEx', 'beforeAfter'] as const
export type ExerciseWidget = typeof EXERCISE_WIDGETS[number]
const isExerciseWidget = (t: WidgetType): t is ExerciseWidget => (EXERCISE_WIDGETS as readonly string[]).includes(t)

export const isWidget = (v: unknown): v is WidgetType => typeof v === 'string' && Object.prototype.hasOwnProperty.call(WIDGETS, v)

export interface FlowSpec { nodes: string[]; cycle: boolean }
/** AI가 채우는 위젯별 선택(모두 선택 사항) */
export interface WidgetFill {
  /** 운동 하나를 다루는 위젯(lineEx·beforeAfter)의 대상 */
  exerciseId?: number
  /** 상세보기 "AI 분석" 문장(숫자 금지 — 숫자는 앱이 사실에서 그린다) */
  analysis?: string
  /** flow 위젯: 2~5개 노드, 순환 여부 */
  flow?: FlowSpec
}
export type Fills = Partial<Record<WidgetType, WidgetFill>>
/** 사용자가 카드 상세에서 직접 고른 것 — AI가 다시 짜도 덮어쓰지 않는다(지우면 다시 자동). flow 'routine' = AI 흐름 대신 내 루틴 순서 */
export interface UserPick { exerciseId?: number; flow?: 'routine' }
export type UserPicks = Partial<Record<WidgetType, UserPick>>
/** AI 응답 = 25종 전부의 순서 + 채움 */
export interface Blueprint { order: WidgetType[]; fills: Fills }
/** 홈에 그리는 카드 한 장 */
export interface BlueprintItem extends WidgetFill { type: WidgetType; size: WidgetSize }

/** 카드 키 = 위젯 종류(종류마다 한 장) */
export const itemKey = (i: Pick<BlueprintItem, 'type'>): string => i.type
/** 카드 키에서 위젯 종류 — 예전 키·주소("type:exerciseId")도 받는다 */
export function typeOfKey(key: string): WidgetType | null {
  const type = key.split(':')[0]
  return isWidget(type) ? type : null
}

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

/** 이 위젯이 이 운동을 그릴 수 있나(AI 응답 검증용) */
export type ExerciseCheck = (type: ExerciseWidget, exerciseId: number) => boolean

function parseFill(type: WidgetType, value: unknown, canUse: ExerciseCheck): WidgetFill {
  const f = obj(value)
  onlyKeys(f, ['exerciseId', 'analysis', 'flow'], [])
  const out: WidgetFill = {}
  if (f.exerciseId !== undefined) {
    if (!isExerciseWidget(type) || typeof f.exerciseId !== 'number' || !Number.isInteger(f.exerciseId) || !canUse(type, f.exerciseId)) return invalid()
    out.exerciseId = f.exerciseId
  }
  if (f.analysis !== undefined) out.analysis = modelCopy(f.analysis, 240)
  if (f.flow !== undefined) {
    if (type !== 'flow') return invalid()
    const fl = obj(f.flow)
    onlyKeys(fl, ['nodes', 'cycle'], ['nodes', 'cycle'])
    if (!Array.isArray(fl.nodes) || fl.nodes.length < 2 || fl.nodes.length > 5 || typeof fl.cycle !== 'boolean') return invalid()
    out.flow = { nodes: fl.nodes.map((n) => modelCopy(n, 16)), cycle: fl.cycle }
  }
  return out
}

/**
 * 설계도 JSON 검증. order는 카탈로그 25종 전부를 한 번씩(빠짐·중복·모르는 키 = 거부).
 * fills는 카탈로그 키만, 위젯에 맞는 항목만, 고를 수 없는 운동·숫자 들어간 문장은 거부. 하나라도 틀리면 응답 전체를 거부한다.
 */
export function parseBlueprint(raw: string, canUse: ExerciseCheck): Blueprint {
  try {
    if (raw.length > 20000) return invalid()
    const v = obj(parseAIJson(raw))
    onlyKeys(v, ['kind', 'order', 'fills'], ['kind', 'order'])
    if (v.kind !== 'home' || !Array.isArray(v.order) || v.order.length !== DEFAULT_ORDER.length) return invalid()
    const order = new Set<WidgetType>()
    for (const k of v.order) { if (!isWidget(k) || order.has(k)) return invalid(); order.add(k) }
    const fills: Fills = {}
    if (v.fills !== undefined) for (const [k, f] of Object.entries(obj(v.fills))) {
      if (!isWidget(k)) return invalid()
      fills[k] = parseFill(k, f, canUse)
    }
    return { order: [...order], fills }
  } catch { return invalid() }
}

// ── 저장된 배치(숨기기·고정·AI 순서) ────────────────────────────────
export const LAYOUT_VERSION = 2
export interface HomeLayout {
  v: typeof LAYOUT_VERSION
  /** 25종 전부의 순서(숨긴 카드 포함 — 다시 보이면 그 자리로) */
  order: WidgetType[]
  fills: Fills
  /** AI가 마지막으로 짠 시각 — 아직 AI가 짠 적 없으면 null(숨기기·고정만 한 배치) */
  composedAt: string | null
  hidden: WidgetType[]
  pinned: WidgetType[]
  /** 사용자가 고른 대상(운동·흐름) — AI 채움보다 먼저 */
  user?: UserPicks
}

/** 알맞은 종류만 한 번씩, 빠진 종류는 기본 순서대로 뒤에 붙인다(새 위젯이 생겨도 늘 25종) */
function normalizeOrder(list: unknown[]): WidgetType[] {
  const out = new Set<WidgetType>()
  for (const k of list) if (isWidget(k)) out.add(k)
  for (const k of DEFAULT_ORDER) out.add(k)
  return [...out]
}
const keyList = (v: unknown): WidgetType[] =>
  [...new Set(Array.isArray(v) ? v.flatMap((k) => { const t = typeof k === 'string' ? typeOfKey(k) : null; return t ? [t] : [] }) : [])]
/** 저장된 채움은 다시 검사한다(운동 id는 그때 고를 수 있던 것이라 형식만). 틀린 건 그 위젯 채움만 버린다. */
function safeFill(type: WidgetType, v: unknown): WidgetFill | null {
  try {
    const o = obj(v), f: Obj = {}
    for (const k of ['exerciseId', 'analysis', 'flow']) if (o[k] !== undefined) f[k] = o[k]
    const out = parseFill(type, f, (_, id) => id > 0)
    return Object.keys(out).length ? out : null
  } catch { return null }
}
/** 저장된 사용자 선택: 운동 하나를 다루는 위젯의 양의 정수 id, flow의 'routine'만 남긴다 */
function readUser(v: unknown): UserPicks {
  const out: UserPicks = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [k, p] of Object.entries(v as Obj)) {
    if (!isWidget(k) || !p || typeof p !== 'object') continue
    const { exerciseId, flow } = p as Obj
    if (isExerciseWidget(k) && typeof exerciseId === 'number' && Number.isInteger(exerciseId) && exerciseId > 0) out[k] = { exerciseId }
    else if (k === 'flow' && flow === 'routine') out[k] = { flow }
  }
  return out
}

/**
 * 저장된 배치를 읽는다 — 어떤 옛 데이터에도 죽지 않는다.
 * v1(AI가 3~10장을 고르던 때 {items, composedAt, hidden, pinned}): AI가 고른 카드를 그 순서로 앞에, 나머지는 기본 순서로 뒤에.
 * 숨김·고정 키("type:exerciseId")는 종류로 바꿔 지킨다. 25종 순위는 아직 없으므로 composedAt = null(AI가 있으면 한 번 다시 짠다).
 */
export function readLayout(raw: unknown): HomeLayout | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Obj
  const hidden = keyList(o.hidden), pinned = keyList(o.pinned).filter((k) => !hidden.includes(k))
  if (o.v === LAYOUT_VERSION) {
    const fills: Fills = {}
    if (o.fills && typeof o.fills === 'object') for (const [k, f] of Object.entries(o.fills as Obj)) {
      if (!isWidget(k)) continue
      const fill = safeFill(k, f)
      if (fill) fills[k] = fill
    }
    const composedAt = typeof o.composedAt === 'string' && !Number.isNaN(Date.parse(o.composedAt)) ? o.composedAt : null
    const user = readUser(o.user)
    return { v: LAYOUT_VERSION, order: normalizeOrder(Array.isArray(o.order) ? o.order : []), fills, composedAt, hidden, pinned, ...(Object.keys(user).length ? { user } : {}) }
  }
  if (Array.isArray(o.items)) {
    const items = o.items.filter((it): it is Obj => !!it && typeof it === 'object' && !Array.isArray(it))
    const fills: Fills = {}
    for (const it of items) if (isWidget(it.type) && !fills[it.type]) { const fill = safeFill(it.type, it); if (fill) fills[it.type] = fill }
    return { v: LAYOUT_VERSION, order: normalizeOrder(items.map((it) => it.type)), fills, composedAt: null, hidden, pinned }
  }
  return null
}

/** 숨기기·고정을 처음 할 때(AI가 짠 적 없음): 기본 순서 그대로 */
export function emptyLayout(): HomeLayout {
  return { v: LAYOUT_VERSION, order: [...DEFAULT_ORDER], fills: {}, composedAt: null, hidden: [], pinned: [] }
}
/** 설정 › 홈 배치 초기화: 고정·숨김을 풀고 기본 순서로. 다음 AI 구성은 주 1회 주기 그대로(곧바로 다시 짜지 않는다). */
export function defaultLayout(now: Date): HomeLayout {
  return { ...emptyLayout(), composedAt: now.toISOString() }
}

/** 홈에 그릴 카드: 순서대로, 숨긴 카드만 빼고, 크기는 캔버스 크기 — 반 칸(S) 옆자리가 비지 않게 맞춘다(packHalves) */
export function homeItems(layout: HomeLayout | null): BlueprintItem[] {
  const l = layout ?? emptyLayout()
  return packHalves(l.order.filter((t) => !l.hidden.includes(t)).map((type) => ({ ...fillOf(l, type), type, size: HOME_SIZE[type] })), l.pinned)
}

/**
 * 카드에 쓰는 채움 = AI 채움 위에 사용자 선택. 사용자가 AI와 다른 운동(또는 내 루틴 순서)을 골랐으면
 * AI 분석 문장은 다른 대상에 대한 글이라 뺀다.
 */
export function fillOf(layout: HomeLayout | null, type: WidgetType): WidgetFill {
  const f: WidgetFill = { ...layout?.fills[type] }, u = layout?.user?.[type]
  if (u?.exerciseId !== undefined && u.exerciseId !== f.exerciseId) { f.exerciseId = u.exerciseId; delete f.analysis }
  if (u?.flow === 'routine') { delete f.flow; delete f.analysis }
  return f
}
/** 사용자 선택을 바꾼다(undefined = 자동으로 되돌리기) */
export function setUserPick(layout: HomeLayout, type: WidgetType, pick: UserPick | undefined): HomeLayout {
  const user = { ...layout.user }
  if (pick) user[type] = pick
  else delete user[type]
  return { ...layout, user }
}

/**
 * 사용자가 카드를 홈에서 한 칸 앞(-1)·뒤(+1)로 옮긴다 — 보이는 순서 기준. 옮긴 카드는 그 자리에 고정해
 * AI가 다시 짜도 덮어쓰지 않는다(고정과 같은 원리). 숨긴 카드는 원래 자리 근처에 그대로 둔다.
 */
export function moveCard(layout: HomeLayout, type: WidgetType, dir: -1 | 1): HomeLayout {
  const shown = homeItems(layout).map((i) => i.type), i = shown.indexOf(type), j = i + dir
  if (i < 0 || j < 0 || j >= shown.length) return layout
  ;[shown[i], shown[j]] = [shown[j], shown[i]]
  for (const h of layout.order.filter((t) => layout.hidden.includes(t))) shown.splice(Math.min(layout.order.indexOf(h), shown.length), 0, h)
  return { ...layout, order: shown, pinned: layout.pinned.includes(type) ? layout.pinned : [...layout.pinned, type] }
}

/**
 * 2열 격자에서 반 칸(S) 카드 옆자리가 비지 않게 한다. 순서(중요도)는 최대한 지키고 고정 카드는 자리를 옮기지 않는다.
 * 줄 첫 칸의 S 바로 뒤가 S가 아니면: (1) 다음 S를 끌어와 짝을 짓고, 안 되면 (2) 이 S를 다음 S 바로 앞으로 내리고,
 * 둘 다 고정 카드를 옮겨야 하거나 남은 S가 없으면 (3) 이 S를 한 줄(M)로 넓힌다. 모든 S 위젯은 M으로도 그릴 수 있다.
 * DOM 순서 = 보이는 순서(grid dense를 쓰지 않음 — 화면 읽기 순서가 어긋나지 않게).
 */
export function packHalves(items: BlueprintItem[], pinned: readonly string[] = []): BlueprintItem[] {
  const rest = [...items], out: BlueprintItem[] = []
  const free = (list: BlueprintItem[]) => list.every((x) => !pinned.includes(x.type))
  while (rest.length) {
    const it = rest.shift()!
    if (it.size !== 's') { out.push(it); continue }
    const j = rest.findIndex((x) => x.size === 's')
    const between = j < 0 ? [] : rest.slice(0, j), mate = rest[j]
    if (j === 0 || (j > 0 && free([...between, mate]))) { rest.splice(j, 1); out.push(it, mate) }
    else if (j > 0 && free([...between, it])) { rest.splice(0, j + 1); out.push(...between, it, mate) }
    else out.push({ ...it, size: 'm' })
  }
  return out
}
/** 숨긴 카드(맨 아래 "숨긴 카드 N개" 줄) — 숨긴 순서대로 */
export function hiddenItems(layout: HomeLayout | null): BlueprintItem[] {
  return (layout?.hidden ?? []).map((type) => ({ ...fillOf(layout, type), type, size: HOME_SIZE[type] }))
}

/**
 * 새 AI 순서를 적용한다. 고정 카드는 홈에 보이는 자리(숨긴 카드를 뺀 순서) 그대로, 보이는 것(채움)도 그대로.
 * 나머지 보이는 카드는 AI 순서로 빈자리를 채우고, 숨긴 카드는 AI 순위 자리 근처에 넣어 둔다(다시 보이면 그 자리).
 */
export function mergeLayout(prev: HomeLayout | null, next: Blueprint, now: Date): HomeLayout {
  const p = prev ?? emptyLayout()
  const hidden = p.hidden, pinned = p.pinned.filter((k) => !hidden.includes(k))
  const visiblePrev = p.order.filter((t) => !hidden.includes(t))
  const fixed = new Map<number, WidgetType>()
  visiblePrev.forEach((t, i) => { if (pinned.includes(t)) fixed.set(i, t) })
  const nextOrder = normalizeOrder(next.order)
  const queue = nextOrder.filter((t) => !hidden.includes(t) && !pinned.includes(t))
  const total = visiblePrev.length
  const order: WidgetType[] = []
  for (let i = 0; i < total; i++) {
    const f = fixed.get(i)
    if (f) order.push(f)
    else if (queue.length) order.push(queue.shift()!)
  }
  order.push(...queue)
  for (const h of nextOrder.filter((t) => hidden.includes(t))) order.splice(Math.min(nextOrder.indexOf(h), order.length), 0, h)
  const fills: Fills = { ...next.fills }
  for (const t of pinned) { const kept = p.fills[t] ?? next.fills[t]; if (kept) fills[t] = kept }
  return { v: LAYOUT_VERSION, order, fills, composedAt: now.toISOString(), hidden, pinned, user: p.user }
}

/** 처음(AI가 짠 적 없음)이거나, 지난 구성 후 7일이 지났고 그 뒤에 운동을 끝냈을 때만 다시 짠다(쉬는 주엔 아무 일도 없음). */
export function shouldRecompose(layout: HomeLayout | null, lastWorkoutAt: string | undefined, now: Date): boolean {
  if (!layout?.composedAt) return true
  const composed = new Date(layout.composedAt)
  if (now.getTime() - composed.getTime() < 7 * 86400000) return false
  return !!lastWorkoutAt && new Date(lastWorkoutAt) > composed
}

export function toggleKey<T extends string>(list: T[], key: T): T[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key]
}

/** AI 홈 요청에 넘기는 앱 쪽 사실(모델은 이것만 보고 순서·채움을 고른다) */
export interface ComposeInput {
  /** 지금 기록으로 그림이 나오는 위젯(나머지는 카드 안 빈 상태로 보인다) */
  ready: WidgetType[]
  /** 운동 하나를 고르는 위젯이 고를 수 있는 운동(지금 그릴 수 있는 것만) */
  exercises: Partial<Record<ExerciseWidget, number[]>>
  pinned: WidgetType[]
  hidden: WidgetType[]
  /** 사용자가 직접 고른 운동 — 앱은 늘 이걸 보여 주므로 AI도 그 카드엔 이 운동을 쓴다 */
  chosen?: Partial<Record<ExerciseWidget, number>>
}
