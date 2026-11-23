import type { SetRecord } from '../types'
import { t } from '../i18n'

/** 세트별 현재 입력값(체크 전). drops가 있으면 드롭세트 편집 중이고 weight/reps는 첫 드롭과 같다. */
export interface SetDraft {
  weight: number
  reps: number
  drops?: { weight: number; reps: number }[]
}

// 진행 중인 운동을 기기에 저장 → 앱을 닫았다 열거나 화면을 나가도 이어서 한다.
// 홈 화면과 운동 화면이 같은 한 곳을 보도록 헬퍼를 여기 모은다. (데모 세션 키와는 별도)
export interface ActiveWorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  restSeconds: number
  /** 있으면 세트별 목표(루틴에서 세트마다 다르게 정한 경우). 시작 시 각 세트 기본값으로 쓴다. */
  setTargets?: { weight: number; reps: number }[]
  sets: (SetRecord | null)[]
  /** 세트별 현재 입력값(체크 전 포함). sets와 같은 길이. 입력 즉시 저장돼 나갔다 와도 유지된다. */
  drafts?: SetDraft[]
  /** 운동별 메모(선택). 입력 즉시 저장. */
  note?: string
}

export interface ActiveWorkout {
  routineId: number
  routineName: string
  work: ActiveWorkEntry[]
  restEndsAt: number | null
  /** 이번 운동 메모(선택). 진행 중에도 저장돼 나갔다 와도 유지된다. */
  note?: string
  /** 운동 시작(첫 운동 담긴) 시점 ms. 총 운동 시간 계산·복원용. */
  startedAt?: number
  /** 마지막으로 세트를 완료(✓)한 시점 ms. 며칠 뒤 이어서 끝내면 이 시각을 운동한 날로 저장한다. */
  lastDoneAt?: number
}

const KEY = 'health:freeWorkout'

export function loadActiveWorkout(): ActiveWorkout | null {
  try {
    const v = localStorage.getItem(KEY)
    if (!v) return null
    const parsed: unknown = JSON.parse(v)
    // 손상되거나 외부에서 불러온 깨진 값(work 배열 없음 등)은 안전하게 무시한다.
    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as ActiveWorkout).work)) return null
    return parsed as ActiveWorkout
  } catch {
    return null
  }
}

export function saveActiveWorkout(s: ActiveWorkout): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* 용량 초과 등 무시 */
  }
}

export function clearActiveWorkout(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 무시 */
  }
}

/** 홈 카드용 요약: 제목·완료세트·전체세트 */
export function activeWorkoutSummary(a: ActiveWorkout): { title: string; doneSets: number; totalSets: number } {
  let doneSets = 0
  let totalSets = 0
  for (const e of a.work) {
    totalSets += e.sets.length
    doneSets += e.sets.filter((s) => s != null).length
  }
  return { title: a.routineName || t('workout.freeTitle'), doneSets, totalSets }
}
