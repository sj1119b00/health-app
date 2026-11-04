export type Equipment = 'freeweight' | 'machine' | 'bodyweight'
export type Muscle = '가슴' | '등' | '어깨' | '이두' | '삼두' | '하체' | '복근'

export type TrainingGoal = 'strength' | 'hypertrophy' | 'endurance'
export type Sex = 'male' | 'female'
/** 성별 미선택 시 보수적 중립 배수를 쓰기 위한 키. (신체정보 추정 전용) */
export type SexKey = 'male' | 'female' | 'neutral'

export const TRAINING_GOAL_LABELS: Record<TrainingGoal, { label: string; hint: string }> = {
  hypertrophy: { label: '근비대', hint: '보통 헬스 · 근육 키우기' },
  strength: { label: '근력', hint: '무거운 무게 · 힘 기르기' },
  endurance: { label: '근지구력', hint: '가벼운 무게 · 여러 번 반복' },
}

export const MUSCLES: Muscle[] = ['가슴', '등', '어깨', '이두', '삼두', '하체', '복근']

export const EQUIPMENTS: Equipment[] = ['freeweight', 'machine', 'bodyweight']

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  freeweight: '프리웨이트',
  machine: '머신',
  bodyweight: '맨몸',
}

/** 부위 기준 기본 무게 증가폭(kg). 하체는 큰 근육이라 5, 나머지 2.5. */
export function incrementForMuscle(muscle: Muscle): number {
  return muscle === '하체' ? 5 : 2.5
}

/**
 * 새 운동의 기본 증량폭 seed(kg). 고립<상체컴파운드<하체컴파운드.
 * 운동별 incrementKg가 최종 소스 — 이 값은 처음 만들 때의 기본값일 뿐이다.
 * (ACSM 2-10%: 소근육·고립은 낮게, 대근육 컴파운드는 높게)
 */
export function incrementFor(muscle: Muscle, isolation: boolean, equipment: Equipment): number {
  if (equipment === 'bodyweight') return 0
  if (isolation) return 1.25
  return muscle === '하체' ? 5 : 2.5
}

export interface Exercise {
  id?: number
  name: string
  equipment: Equipment
  muscle: Muscle
  incrementKg: number
  isolation?: boolean // 고립운동(레이즈·컬·익스텐션 등) 여부. 컴파운드와 구분용 메타데이터.
}

export interface SetTarget {
  weight: number
  reps: number
  /** 이 세트를 드롭세트로 정한 경우의 드롭 단계(무게·횟수). 있으면 운동 시작 시 그대로 미리채움. */
  drops?: { weight: number; reps: number }[]
}

export interface RoutineExercise {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
  /** 있으면 세트별 목표가 우선. 저장 시 targetSets=length, targetWeight/Reps=setTargets[0]로 동기화. */
  setTargets?: SetTarget[]
}

export interface Routine {
  id?: number
  name: string
  order: number
  exercises: RoutineExercise[]
  /** AI removal hides the routine without breaking historical references. */
  aiArchived?: boolean
  aiArchivedAt?: string
}

export type SetStatus = 'done' | 'modified' | 'skipped'

export interface SetRecord {
  status: SetStatus
  weight: number
  reps: number
  /**
   * 드롭세트: 한 세트에서 무게를 낮춰가며 이어한 묶음(예: 100×2 → 80×2 → 60×2).
   * 있으면 weight/reps는 첫(가장 무거운) 드롭과 같게 유지한다 → 무게 기준 코드(1RM·지난기록)는 그대로 동작.
   * 볼륨은 모든 드롭의 합으로 센다(setVolume).
   */
  drops?: { weight: number; reps: number }[]
}

/** 세트 볼륨(무게×횟수). 드롭세트면 모든 드롭의 합. */
export function setVolume(s: SetRecord): number {
  if (s.drops && s.drops.length > 0) return s.drops.reduce((a, d) => a + d.weight * d.reps, 0)
  return s.weight * s.reps
}

export interface SessionEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  sets: SetRecord[]
  /** 운동별 메모(선택). 진행 중 입력 즉시 저장돼 기록에도 남는다. */
  note?: string
}

/** 루틴 없이 자유롭게 기록한 운동 세션의 routineId. (루틴 id는 1부터 시작하므로 0은 안전한 빈 값) */
export const FREE_ROUTINE_ID = 0

/** 세션 생성 출처. 'workout' = 이 앱에서 "운동 시작"으로 만들어 완료한 세션(그릿 적립 대상). 없으면 과거·import·백필 세션으로 그릿 미적립. */
export type SessionOrigin = 'workout'

export interface Session {
  id?: number
  routineId: number // FREE_ROUTINE_ID(0)이면 루틴 없이 자유 기록한 운동
  date: string // ISO
  entries: SessionEntry[]
  note: string
  /** 총 운동 시간(초). 운동 시작~종료. 옛 기록엔 없어 선택. */
  durationSec?: number
  /** 그릿 적립 대상 여부. "운동 시작→완료"로 생긴 세션만 'workout'. 옛/import 세션엔 없어 미적립. */
  origin?: SessionOrigin
}

/** 체성분 추이 기록(생각날 때 수동 입력). 저장 시점마다 한 줄씩 쌓여 변화를 본다. */
export interface BodyMetric {
  id?: number
  date: string // ISO, 기록 시점
  weightKg?: number
  skeletalMuscleKg?: number
  bodyFatPct?: number
}

/** 운동 시작 시 입력받는 체성분 항목 키. */
export type BodyField = 'weight' | 'muscle' | 'fat'

export interface Settings {
  id?: number // singleton, always 1
  defaultRestSeconds: number
  goal: TrainingGoal // 훈련 목표
  sex?: Sex // 이하 신체정보는 모두 선택(없어도 앱은 완전히 동작)
  heightCm?: number
  bodyWeightKg?: number
  skeletalMuscleKg?: number
  ageYears?: number
  /** 무게 추천 받기. 미정의/true=받음, false=시작 제안 끔(지난번 무게 미리채움·참고표시는 유지). */
  suggestWeight?: boolean
  /** 운동 시작 시 체성분 입력 받기. 미정의/false=안 받음. */
  bodyLogEnabled?: boolean
  /** 입력 받을 체성분 항목. 미정의면 셋 다. */
  bodyLogFields?: BodyField[]
  /** 무게 추천을 안 쓴(원래 무게로 시작) 연속 횟수. 적용하면 0으로 리셋. */
  recDeclineStreak?: number
  /** 끄기 제안 팝업을 영구히 안 띄움(팝업에서 '계속 받을게요' 선택 시 true). 끄려면 설정에서. */
  recNeverAskDisable?: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  defaultRestSeconds: 90,
  goal: 'hypertrophy',
}
