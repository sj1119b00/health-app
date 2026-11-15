import type { Exercise, Routine, RoutineExercise, Session, Settings } from '../types'
import type { Tracker, TrackerSpec } from '../tracker/types'
import type { Part } from '../home/homeData'
import type { WidgetType } from '../home/blueprint'

// ── 기억·지난 상담(스펙 9장) ────────────────────────────────────
export type MemoryKind = 'goal' | 'preference' | 'condition' | 'dislike'
export const MEMORY_KINDS: readonly MemoryKind[] = ['goal', 'preference', 'condition', 'dislike']
/** 모델이 낸 기억 후보 — 앱이 검사한 뒤에만 저장한다(사용자가 직접 말한 것만) */
export interface MemoryCandidate { kind: MemoryKind; text: string }
export interface AIMemoryItem { id?: number; uid: string; kind: MemoryKind; text: string; createdAt: string; updatedAt: string; sourceChatUid: string }
export interface AIChatApplied { routineId: number; name: string; kind: 'update' | 'create'; undone?: true }
export interface AIChatTracker { uid: string; name: string; kind: 'create' | 'change'; undone?: true }
/** 지난 상담 요약 한 건(대화 원문은 저장하지 않는다). 매 턴 partial로 덮어쓰고, 끝나면 complete로만 바꾼다. */
export interface AIChatRecord {
  id?: number
  uid: string
  startedAt: string
  endedAt?: string
  lang: 'ko' | 'en'
  title: string
  /** 요약 줄(최대 3) — 숫자는 앱이 저장 시점의 사실 값으로 바꿔 둔 글 */
  lines: string[]
  turns: number
  applied: AIChatApplied[]
  trackers: AIChatTracker[]
  /** [그대로 둘게요]를 누른 제안 수 */
  declined: number
  status: 'partial' | 'complete'
}

// ── Fact Pack(스펙 7장) ─────────────────────────────────────────
/** 사실 종류 = 표시 형식(단위·꼬리)을 앱이 정하는 기준 */
export type FactKind = 'times' | 'perWeek' | 'kg' | 'reps' | 'sets' | 'setsPerWeek' | 'weeksRun' | 'days' | 'date' | 'grit' | 'signed' | 'pct' | 'gRange' | 'range' | 'tracker'
export interface Fact {
  id: string
  kind: FactKind
  /** date는 epoch ms */
  value: number
  hi?: number
  /** range(기준표)·tracker(칸 단위) */
  unit?: string
  /** warn = 정체·감소처럼 눈여겨볼 값(호박색), up = 좋아진 값 */
  tone?: 'warn' | 'up'
  /** 짧은 이름(모델이 고를 때와 표의 줄 이름) */
  label: string
}
export interface SeriesPoint { at: string; v: number }
export interface Series {
  id: string
  label: string
  unit: 'kg' | 'times' | 'sets' | 'tracker'
  trackerUnit?: string
  points: SeriesPoint[]
  /** 끝에서 같은 값이 이어진 구간의 시작 인덱스(그래프의 호박색 띠) — 두 점 이상일 때만 */
  flatFrom?: number
}
export interface FactPack {
  facts: Record<string, Fact>
  series: Record<string, Series>
  /** 대기 카드 1단계·빈 대화 화면의 실제 개수 */
  counts: { sessions: number; routines: number; body: boolean; memory: number; summaries: number; trackers: number }
  /** 지금 루틴 전부(세트별 목표 포함) — 루틴 비교의 기준 스냅샷 */
  routines: Routine[]
  exercises: Exercise[]
  trackers: Tracker[]
  /** 체험 루틴을 뺀 기록(무게 보정 v2 엔진 입력)과 설정 */
  sessions: Session[]
  settings: Settings
  /** 프롬프트에 넣는 데이터(크기 목표 40,000자) */
  data: Record<string, unknown>
}

// ── 답 블록(스펙 7.4) ──────────────────────────────────────────
/** 모델 글 조각: 글(굵게 선택) · 사실 토큰 {{f:id}} · 운동 이름 {{ex:id}} · 루틴 이름 {{rt:id}} — 숫자는 토큰으로만 */
export type Seg = { s: string; b?: true } | { f: string } | { ex: number } | { rt: number }
export type Rich = Seg[]
export type Topic = 'fitness' | 'offTopic' | 'medical'
/** NDJSON 첫 줄: 주제·대화 제목·이번 턴 요약(지난 상담에 남음)·기억 후보(검사 통과한 것만) */
export interface Meta { topic: Topic; title: Rich; summary: Rich; memory: MemoryCandidate[] }
export type SeriesRange = '8w' | '3m' | '6m' | 'all'
/** 루틴 비교 제안(앱이 무게를 기록과 맞춘 뒤). adjusted = "기록 기준으로 맞췄어요" 표시할 운동 */
export interface DiffPlan { op: 'update' | 'create'; routineId?: number; name: string; exercises: RoutineExercise[]; adjusted: number[]; reason: Rich; declineNote?: Rich }
/** 기록장 바꾸기 비교 줄 */
export interface ChangeRow { kind: 'tracker' | 'rename' | 'add' | 'remove' | 'unit' | 'goal'; key?: string; from?: string; to?: string }
export type TextB = { t: 'text'; text: Rich }
export type StatB = { t: 'stat'; ids: string[]; label?: Rich }
export type LineB = { t: 'line'; series: string[]; range: SeriesRange; title?: Rich; takeaway: Rich }
export type BarsMetric = 'partSets' | 'exerciseSets' | 'weeklyCount' | 'tracker'
export type BarsB = { t: 'bars'; metric: BarsMetric; range: '4w' | 'prev4w' | '8w' | '7d' | '28d'; highlight: string[]; series?: string; title?: Rich; takeaway: Rich }
export type TableB = { t: 'table'; rows: string[]; title?: Rich; takeaway: Rich }
export type FlowB = { t: 'flow'; shape: 'line' | 'merge'; nodes: { kind: 'cause' | 'effect' | 'step'; text: Rich }[]; title?: Rich; takeaway: Rich }
export type RoutineDiffB = { t: 'routineDiff'; plan: DiffPlan; baseline?: Routine }
export type RoutineCardB = { t: 'routineCard'; routineId: number; start: boolean }
export type BodyMapB = { t: 'bodyMap'; mode: 'week' | 'focus'; parts: Part[]; title?: Rich; takeaway?: Rich }
export type WeekPlanB = { t: 'weekPlan'; days: (number | null)[]; newDays: number[]; title?: Rich; takeaway?: Rich }
export type ChipsB = { t: 'chips'; items: string[] }
export type WidgetB = { t: 'widget'; type: WidgetType; size: 'm' | 'l'; exerciseId?: number }
export type OffTopicB = { t: 'offTopic'; chips: string[] }
export type KnowledgeB = { t: 'knowledge'; id: string; calc: string[]; takeaway?: Rich }
export type SafetyB = { t: 'safety' }
/** 앱 고정 안내(기록장 10개가 다 참 등) */
export type NoticeB = { t: 'notice'; kind: 'trackersFull' }
export type TrackerProposalB = { t: 'trackerProposal'; spec: TrackerSpec }
export type TrackerChangeB = { t: 'trackerChange'; trackerUid: string; next: TrackerSpec; rows: ChangeRow[] }
/** 기록장 삭제 제안 — 앱이 확인을 받은 뒤에만 지운다 */
export type TrackerDeleteB = { t: 'trackerDelete'; trackerUid: string }
export type ChatBlock = TextB | StatB | LineB | BarsB | TableB | FlowB | RoutineDiffB | RoutineCardB | BodyMapB | WeekPlanB | ChipsB | WidgetB | OffTopicB | KnowledgeB | SafetyB | NoticeB | TrackerProposalB | TrackerChangeB | TrackerDeleteB
export interface Answer { meta: Meta; blocks: ChatBlock[]; dropped: number }
