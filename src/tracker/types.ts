/**
 * 내 기록장(스펙 17장): AI는 칸 구성(설계도)만 만들고, 저장·화면·계산은 앱의 공용 틀이 한다(실행 코드 없음).
 * 칸 key는 앱이 만든다(f1…f8) — 칸 이름이 바뀌어도 기록이 이어진다.
 */
export const TRACKER_ICONS = ['protein', 'water', 'sleep', 'pill', 'mood', 'scale', 'meal', 'heart', 'steps', 'note'] as const
export type TrackerIcon = typeof TRACKER_ICONS[number]
/** 헬스 범위만(영양·수분·수면·보충제·컨디션·몸·기타 헬스). 가계부·일기 같은 건 받지 않는다. */
export const TRACKER_KINDS = ['nutrition', 'water', 'sleep', 'supplement', 'condition', 'body', 'other'] as const
export type TrackerKind = typeof TRACKER_KINDS[number]
export const FIELD_TYPES = ['number', 'text', 'choice', 'check', 'time', 'rating'] as const
export type FieldType = typeof FIELD_TYPES[number]
export const MAX_TRACKERS = 10
export const MAX_FIELDS = 8

export interface TrackerField {
  key: string
  name: string
  type: FieldType
  /** number: 단위(≤6자) */
  unit?: string
  min?: number
  max?: number
  decimals?: 0 | 1 | 2
  /** choice: 선택지 2~8개 */
  options?: string[]
  required: boolean
  /** 숫자 칸을 하루로 묶는 방법 — 합계·평균·마지막 값 */
  summary?: 'sum' | 'avg' | 'last'
  /** 칸을 뺀 변경: 지우지 않고 숨긴다(이전 기록 보존) */
  hidden?: true
}
/** 목표: 숫자 칸 하나, 하루 또는 한 주. 값은 사용자가 말한 숫자(user) 또는 앱 계산(calc)만 — 모델이 지어내지 않는다 */
export interface TrackerGoal { key: string; per: 'day' | 'week'; lo: number; hi?: number; source: 'user' | 'calc'; calcId?: string }
export interface TrackerSpec { name: string; icon: TrackerIcon; kind: TrackerKind; entryMode: 'multi' | 'daily'; fields: TrackerField[]; goal?: TrackerGoal }
export interface Tracker extends TrackerSpec {
  id?: number
  uid: string
  createdAt: string
  updatedAt: string
  /** 채팅에서 만들었으면 그 상담 uid */
  sourceChatUid?: string
  /** 보관(사용자가 지움) — 기록은 남고 보관함에서 되살릴 수 있다 */
  archived?: true
  archivedAt?: string
  /** 홈 카드 숨김 */
  homeHidden?: true
}
export type EntryValue = number | string | boolean
export interface TrackerEntry { id?: number; uid: string; trackerUid: string; /** YYYY-MM-DD(기기 시간) */ date: string; at: string; values: Record<string, EntryValue> }
