import type { Exercise, Routine } from '../types'
import type { Tracker } from '../tracker/types'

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
  /** 프롬프트에 넣는 데이터(크기 목표 40,000자) */
  data: Record<string, unknown>
}
