# 운동과학 기반 무게 제안 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기록·경과일에 검증된 운동과학 공식(1RM·목표처방·디트레이닝·2-for-2)을 대입해, 사용자가 원할 때만 "무게 제안받기"로 다음 무게를 제안하는 부가기능을 만든다. 제안은 적용 전까지 아무것도 바꾸지 않는다.

**Architecture:** 순수 함수 로직(`src/logic/`)을 작게 분리(상수/1RM/신체추정/처방/점진증량/디트레이닝/조합)하고 각각 단위 테스트한다. UI는 별도 "무게 제안" 화면 + 설정(목표·신체정보) + 1RM 관리 화면을 추가하고, 기존 운동 시작 흐름의 자동 prefill을 제거한다. 모든 안내 문구를 새 동작에 맞춘다.

**Tech Stack:** React 19 + react-router 7, Dexie(IndexedDB), Vitest, 기존 CSS 클래스(card/field/row/title-lg/small-muted/badge/NumberField/CoachMarks).

**단일 출처:** 공식·데이터모델·엣지케이스·테스트는 `docs/superpowers/specs/2026-06-15-science-weight-suggestion-design.md`를 그대로 따른다. 신체정보 추정만 스펙 외 확장.

---

## 검토가 필요한 결정 (구현 착수 전 확인)

이 항목들은 스펙·검증 보고서에 없는 판단이라 계획에 기본값을 박아 두었다. 다르면 알려달라.

1. **신체정보 추정 배수(아래 Task 2의 `BODY_MULT` 표)** — 검증된 공식이 아닌 거친 휴리스틱. 부위×성별 체중 배수. 항상 `lowConfidence=true` + 안내 문구. 상수는 한 곳에 모아 조정 가능. 이 기본 숫자를 그대로 쓸지 확인.
2. **키(heightCm)는 v1 추정식에서 미사용**(수집만, 향후 보조). 신체 추정은 체중×배수×골격근량보정만 사용. 골격근량은 ±10% 보정 계수.
3. **부위 단위 배수**(운동 60여 종마다가 아니라 6개 부위 기준). 거친 추정이므로 부위 단위로 단순화.
4. **추정 1RM(Epley) 노출**: 기록이 있는 경로에서는 제안 무게에 직접 쓰지 않지만, 이유 문구에 "(추정 1RM ~Xkg)"를 정보로 덧붙여 Epley를 실제 활용한다.
5. **"제안받기" 버튼은 저장된 루틴 편집(`/routine/:id`)에서만 노출**. 새 루틴(`/routine/new`)은 기록·맥락이 없어 숨김. 적용 시 즉시 `saveRoutine`로 영구 반영.
6. **"제안받기" 코치마크 팝업은 넣지 않음**(사용자 지시). 버튼 아래 상시 한 줄 안내로 대체.

---

## 파일 구조

**신규 (로직, 순수 함수)**
- `src/logic/suggestionConstants.ts` — 모든 조정 가능 상수(처방표·디트레이닝·신체배수)
- `src/logic/oneRepMax.ts` — Epley 추정 + 수동값 + 데드 보정 + 신뢰도 + 1RM 해석
- `src/logic/bodyEstimate.ts` — 신체정보 기반 거친 1RM 추정
- `src/logic/prescription.ts` — 목표 → 무게·횟수 + 반올림
- `src/logic/progression.ts` — 2-for-2 판정 + 대표무게
- `src/logic/detraining.ts` — 경과일 → 감량 계수
- 위 각각의 `*.test.ts`

**신규 (화면)**
- `src/screens/Suggest.tsx` — 무게 제안 화면 (`/routine/:id/suggest`)
- `src/screens/OneRmManage.tsx` — 1RM 관리 화면 (`/one-rm`)

**수정**
- `src/types.ts` — `TrainingGoal`/`Sex`, Settings·Exercise 필드, DEFAULT_SETTINGS
- `src/repo.ts` — `getSettings` 기본값 보강(이미 spread로 처리되나 신규 필드 확인)
- `src/logic/suggest.ts` + `suggest.test.ts` — 새 시그니처로 재작성
- `src/screens/Settings.tsx` — 훈련목표 라디오 + 신체정보 카드 + 1RM 관리 진입
- `src/screens/RoutineEdit.tsx` — "무게 제안받기" 버튼 + 한 줄 안내
- `src/screens/Workout.tsx` — 시작 시 자동 prefill 제거
- `src/screens/Session.tsx` — prefill 제거, 데모 단순화
- `src/screens/Home.tsx` — HOME_TOUR/DEMO_END_TOUR 문구 수정
- `src/App.tsx` — 두 신규 라우트 추가

---

## Phase 1 — 데이터 모델 & 상수

### Task 1: 타입·기본 설정 확장

**Files:**
- Modify: `src/types.ts`

- [ ] **Step 1: 타입 추가**

`src/types.ts`에서 `Equipment`/`Muscle` 정의 아래에 추가:

```ts
export type TrainingGoal = 'strength' | 'hypertrophy' | 'endurance'
export type Sex = 'male' | 'female'

export const TRAINING_GOAL_LABELS: Record<TrainingGoal, { label: string; hint: string }> = {
  hypertrophy: { label: '근비대', hint: '보통 헬스 · 근육 키우기' },
  strength: { label: '근력', hint: '무거운 무게 · 힘 기르기' },
  endurance: { label: '근지구력', hint: '가벼운 무게 · 여러 번 반복' },
}
```

`Exercise`에 선택 필드 추가:

```ts
export interface Exercise {
  id?: number
  name: string
  equipment: Equipment
  muscle: Muscle
  incrementKg: number
  manualOneRm?: number // 선택. 한 번에 들 수 있는 최대 무게(kg). 있으면 자동추정보다 우선
}
```

`Settings`와 `DEFAULT_SETTINGS` 교체:

```ts
export interface Settings {
  id?: number // singleton, always 1
  defaultRestSeconds: number
  goal: TrainingGoal // 훈련 목표
  sex?: Sex // 이하 신체정보는 모두 선택(없어도 앱은 완전히 동작)
  heightCm?: number
  bodyWeightKg?: number
  skeletalMuscleKg?: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  defaultRestSeconds: 90,
  goal: 'hypertrophy',
}
```

- [ ] **Step 2: 타입체크로 검증**

Run: `npm run build`
Expected: PASS (타입 에러 없음). `getSettings`는 spread(`{ ...DEFAULT_SETTINGS, id: 1 }`)로 기존 사용자에 `goal` 기본값을 채워 반환하므로 추가 변경 불필요. Dexie는 비인덱스 필드라 스키마 버전 업 불필요.

- [ ] **Step 3: Commit**

```bash
git add src/types.ts
git commit -m "feat: 훈련목표·신체정보·수동1RM 타입 추가"
```

---

### Task 2: 조정 가능 상수 모듈

**Files:**
- Create: `src/logic/suggestionConstants.ts`

- [ ] **Step 1: 상수 작성**

```ts
import type { TrainingGoal, Muscle } from '../types'

// ── 1RM (검증됨: 보고서 A장) ──────────────────────────────
export const EPLEY_COEF = 0.0333 // 1RM = w × (1 + 0.0333 × r)
export const ONE_RM_MAX_REPS = 10 // 이 횟수 이하 세트만 1RM 추정에 사용
export const DEADLIFT_CORRECTION = 1.1 // 데드리프트 과소추정 +10% 보정
export const ISOLATION_MUSCLES: Muscle[] = ['이두', '삼두'] // 1RM 추정 신뢰도 낮음

// ── 목표별 처방 (검증됨: 보고서 B장) ──────────────────────
export const PRESCRIPTION: Record<TrainingGoal, { pct: number; reps: number }> = {
  strength: { pct: 0.85, reps: 5 },
  hypertrophy: { pct: 0.72, reps: 10 },
  endurance: { pct: 0.6, reps: 15 },
}

// ── 점진적 과부하 (검증됨: 보고서 C장, NSCA 2-for-2) ──────
export const PROGRESSION_CONSECUTIVE = 2 // 2세션 연속 목표 달성 시 증량

// ── 디트레이닝 (보수적 기본값: 보고서 D-2, 정확 %는 미검증) ──
export const DETRAIN_GRACE_DAYS = 21 // 이 일수 이하면 감량 없음(근력 ~3주 유지)
export const DETRAIN_PER_WEEK = 0.025 // 임계 후 주당 감량 비율
export const DETRAIN_MAX = 0.2 // 최대 감량 캡(−20%)

// ── 신체정보 기반 거친 추정 (스펙 외 확장, 미검증 휴리스틱) ──
// 부위별 1RM ≈ 체중 × 배수. 성별 구분, '선택안함'=neutral(보수적).
type SexKey = 'male' | 'female' | 'neutral'
export const BODY_MULT: Record<Muscle, Record<SexKey, number>> = {
  가슴: { male: 0.75, female: 0.45, neutral: 0.55 },
  등: { male: 0.7, female: 0.42, neutral: 0.52 },
  어깨: { male: 0.5, female: 0.3, neutral: 0.38 },
  이두: { male: 0.3, female: 0.18, neutral: 0.22 },
  삼두: { male: 0.35, female: 0.2, neutral: 0.26 },
  하체: { male: 1.1, female: 0.7, neutral: 0.85 },
}
// 골격근량 보정: (골격근/체중) 비율이 기준보다 높으면 약간 상향(±SMM_MAX_ADJ 캡)
export const SMM_REF_RATIO: Record<SexKey, number> = { male: 0.45, female: 0.36, neutral: 0.4 }
export const SMM_SENSITIVITY = 2.0
export const SMM_MAX_ADJ = 0.1 // ±10%
```

- [ ] **Step 2: 타입체크**

Run: `npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/logic/suggestionConstants.ts
git commit -m "feat: 무게 제안 조정 가능 상수 모듈"
```

---

## Phase 2 — 로직 모듈 (TDD)

### Task 3: 1RM 추정 (Epley + 수동 + 해석)

**Files:**
- Create: `src/logic/oneRepMax.ts`, `src/logic/oneRepMax.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, it, expect } from 'vitest'
import { epleyOneRm, resolveOneRm } from './oneRepMax'
import type { Exercise, Session, SetRecord } from '../types'

const ex = (over: Partial<Exercise> = {}): Exercise =>
  ({ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5, ...over })

const set = (status: SetRecord['status'], weight: number, reps: number): SetRecord => ({ status, weight, reps })

function sess(date: string, sets: SetRecord[], exerciseId = 1): Session {
  return { id: 1, routineId: 1, date, note: '', entries: [{ exerciseId, targetWeight: 0, targetReps: 0, targetSets: sets.length, sets }] }
}

describe('epleyOneRm', () => {
  it('1회면 무게 그대로', () => expect(epleyOneRm(100, 1)).toBeCloseTo(100))
  it('70kg×8회 ≈ 88.6kg', () => expect(epleyOneRm(70, 8)).toBeCloseTo(70 * (1 + 0.0333 * 8), 3))
})

describe('resolveOneRm', () => {
  it('수동 1RM이 있으면 그 값 우선(source=manual)', () => {
    const r = resolveOneRm(ex({ manualOneRm: 120 }), [sess('2026-06-01', [set('done', 70, 8)])], {} as any)
    expect(r).toMatchObject({ value: 120, source: 'manual', lowConfidence: false })
  })

  it('기록의 ≤10회 세트에서 Epley 최댓값 추정', () => {
    const r = resolveOneRm(ex(), [sess('2026-06-01', [set('done', 60, 10), set('done', 70, 5)])], {} as any)
    // max(60*(1+.333), 70*(1+.1665)) = max(79.98, 81.66) = 81.66
    expect(r!.source).toBe('epley')
    expect(r!.value).toBeCloseTo(70 * (1 + 0.0333 * 5), 2)
  })

  it('데드리프트는 +10% 보정', () => {
    const r = resolveOneRm(ex({ name: '데드리프트', muscle: '등' }), [sess('2026-06-01', [set('done', 100, 5)])], {} as any)
    expect(r!.value).toBeCloseTo(100 * (1 + 0.0333 * 5) * 1.1, 2)
  })

  it('고립운동(이두)은 lowConfidence', () => {
    const r = resolveOneRm(ex({ name: '바벨컬', muscle: '이두' }), [sess('2026-06-01', [set('done', 30, 8)])], {} as any)
    expect(r!.lowConfidence).toBe(true)
  })

  it('>10회 세트만 있으면 추정하되 lowConfidence', () => {
    const r = resolveOneRm(ex(), [sess('2026-06-01', [set('done', 40, 20)])], {} as any)
    expect(r!.lowConfidence).toBe(true)
    expect(r!.source).toBe('epley')
  })

  it('기록·수동 모두 없고 신체정보도 없으면 null', () => {
    const r = resolveOneRm(ex(), [], { goal: 'hypertrophy' } as any)
    expect(r).toBeNull()
  })

  it('기록·수동 없지만 신체정보 있으면 body 추정(lowConfidence)', () => {
    const r = resolveOneRm(ex(), [], { goal: 'hypertrophy', bodyWeightKg: 80, sex: 'male' } as any)
    expect(r!.source).toBe('body')
    expect(r!.lowConfidence).toBe(true)
    expect(r!.value).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npm test -- oneRepMax`
Expected: FAIL ("resolveOneRm is not a function" 등)

- [ ] **Step 3: 구현 작성**

```ts
import type { Exercise, Session, SetRecord, Settings } from '../types'
import { EPLEY_COEF, ONE_RM_MAX_REPS, DEADLIFT_CORRECTION, ISOLATION_MUSCLES } from './suggestionConstants'
import { estimateOneRmFromBody } from './bodyEstimate'

export type OneRmSource = 'manual' | 'epley' | 'body'
export interface OneRmResult { value: number; source: OneRmSource; lowConfidence: boolean }

export function epleyOneRm(weight: number, reps: number): number {
  return weight * (1 + EPLEY_COEF * reps)
}

/** 운동의 전체 이력(해당 운동 세트만)에서 수행한 세트를 모은다. */
function performedSets(exercise: Exercise, sessions: Session[]): SetRecord[] {
  const out: SetRecord[] = []
  for (const s of sessions) {
    for (const e of s.entries) {
      if (e.exerciseId !== exercise.id) continue
      for (const set of e.sets) if (set.status !== 'skipped' && set.weight > 0) out.push(set)
    }
  }
  return out
}

/**
 * 신호 우선순위: 수동 1RM > 기록(Epley) > 신체정보 추정 > 없음(null).
 */
export function resolveOneRm(exercise: Exercise, exerciseSessions: Session[], settings: Settings): OneRmResult | null {
  if (exercise.manualOneRm != null && exercise.manualOneRm > 0) {
    return { value: exercise.manualOneRm, source: 'manual', lowConfidence: false }
  }

  const isolation = ISOLATION_MUSCLES.includes(exercise.muscle)
  const isDeadlift = exercise.name.includes('데드리프트')
  const sets = performedSets(exercise, exerciseSessions)

  if (sets.length > 0) {
    const valid = sets.filter((s) => s.reps >= 1 && s.reps <= ONE_RM_MAX_REPS)
    const used = valid.length > 0 ? valid : sets // ≤10 없으면 부득이 전체 사용
    let value = Math.max(...used.map((s) => epleyOneRm(s.weight, s.reps)))
    if (isDeadlift) value *= DEADLIFT_CORRECTION
    const lowConfidence = isolation || valid.length === 0
    return { value, source: 'epley', lowConfidence }
  }

  const body = estimateOneRmFromBody(exercise.muscle, settings)
  if (body) return { value: body.value, source: 'body', lowConfidence: true }

  return null
}
```

- [ ] **Step 4: (Task 4 완료 후) 테스트 통과 확인**

Run: `npm test -- oneRepMax`
Expected: PASS (단, `bodyEstimate`가 먼저 존재해야 import 가능 → Task 4를 함께 진행)

- [ ] **Step 5: Commit** (Task 4와 묶어 커밋)

---

### Task 4: 신체정보 기반 추정

**Files:**
- Create: `src/logic/bodyEstimate.ts`, `src/logic/bodyEstimate.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, it, expect } from 'vitest'
import { estimateOneRmFromBody } from './bodyEstimate'
import type { Settings } from '../types'

const base = (over: Partial<Settings>): Settings => ({ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy', ...over })

describe('estimateOneRmFromBody', () => {
  it('체중 없으면 null', () => {
    expect(estimateOneRmFromBody('가슴', base({ sex: 'male' }))).toBeNull()
  })

  it('남성 80kg 가슴 ≈ 80×0.75', () => {
    const r = estimateOneRmFromBody('가슴', base({ sex: 'male', bodyWeightKg: 80 }))
    expect(r!.value).toBeCloseTo(60, 1)
  })

  it('성별 미지정이면 neutral 배수(남성보다 보수적)', () => {
    const male = estimateOneRmFromBody('가슴', base({ sex: 'male', bodyWeightKg: 80 }))!.value
    const neutral = estimateOneRmFromBody('가슴', base({ bodyWeightKg: 80 }))!.value
    expect(neutral).toBeLessThan(male)
  })

  it('골격근량이 많으면 상향 보정(최대 +10%)', () => {
    const plain = estimateOneRmFromBody('하체', base({ sex: 'male', bodyWeightKg: 80 }))!.value
    const muscly = estimateOneRmFromBody('하체', base({ sex: 'male', bodyWeightKg: 80, skeletalMuscleKg: 45 }))!.value
    expect(muscly).toBeGreaterThan(plain)
    expect(muscly).toBeLessThanOrEqual(plain * 1.1 + 0.001)
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npm test -- bodyEstimate`
Expected: FAIL

- [ ] **Step 3: 구현 작성**

```ts
import type { Muscle, Settings } from '../types'
import { BODY_MULT, SMM_REF_RATIO, SMM_SENSITIVITY, SMM_MAX_ADJ } from './suggestionConstants'

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x))
}

/**
 * 신체정보로 거친 시작 1RM 추정. 검증된 공식 아님 → 항상 보조·lowConfidence.
 * 체중 없으면 null. 키(heightCm)는 v1에서 사용하지 않음(수집만).
 */
export function estimateOneRmFromBody(muscle: Muscle, settings: Settings): { value: number } | null {
  const bw = settings.bodyWeightKg
  if (!bw || bw <= 0) return null
  const sexKey = settings.sex ?? 'neutral'
  let value = bw * BODY_MULT[muscle][sexKey]

  if (settings.skeletalMuscleKg && settings.skeletalMuscleKg > 0) {
    const ratio = settings.skeletalMuscleKg / bw
    const factor = clamp(1 + (ratio - SMM_REF_RATIO[sexKey]) * SMM_SENSITIVITY, 1 - SMM_MAX_ADJ, 1 + SMM_MAX_ADJ)
    value *= factor
  }
  return { value }
}
```

- [ ] **Step 4: 테스트 통과 확인 (oneRepMax + bodyEstimate)**

Run: `npm test -- oneRepMax bodyEstimate`
Expected: PASS (둘 다)

- [ ] **Step 5: Commit**

```bash
git add src/logic/oneRepMax.ts src/logic/oneRepMax.test.ts src/logic/bodyEstimate.ts src/logic/bodyEstimate.test.ts
git commit -m "feat: 1RM 추정(Epley+수동+신체정보) 로직"
```

---

### Task 5: 목표별 처방

**Files:**
- Create: `src/logic/prescription.ts`, `src/logic/prescription.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, it, expect } from 'vitest'
import { prescribe, roundToIncrement } from './prescription'

describe('roundToIncrement', () => {
  it('2.5 단위로 반올림', () => expect(roundToIncrement(63.7, 2.5)).toBe(62.5))
  it('increment 0이면 그대로', () => expect(roundToIncrement(63.7, 0)).toBe(63.7))
  it('최소 increment 보장(음수/0 방지)', () => expect(roundToIncrement(0.4, 2.5)).toBe(2.5))
})

describe('prescribe', () => {
  it('근비대: 1RM 100 → 72% × 10회, 2.5 단위', () => {
    expect(prescribe('hypertrophy', 100, 2.5)).toEqual({ weight: 72.5, reps: 10 })
  })
  it('근력: 1RM 100 → 85% × 5회', () => {
    expect(prescribe('strength', 100, 2.5)).toEqual({ weight: 85, reps: 5 })
  })
  it('근지구력: 1RM 100 → 60% × 15회', () => {
    expect(prescribe('endurance', 100, 2.5)).toEqual({ weight: 60, reps: 15 })
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npm test -- prescription`
Expected: FAIL

- [ ] **Step 3: 구현 작성**

```ts
import type { TrainingGoal } from '../types'
import { PRESCRIPTION } from './suggestionConstants'

/** inc 배수로 반올림. inc>0이면 최소 inc 보장(0/음수 방지). */
export function roundToIncrement(weight: number, inc: number): number {
  if (inc <= 0) return weight
  const rounded = Math.round(weight / inc) * inc
  const safe = Math.max(inc, rounded)
  // 부동소수 정리(예: 62.50000001 → 62.5)
  return Math.round(safe * 100) / 100
}

export function prescribe(goal: TrainingGoal, oneRm: number, incrementKg: number): { weight: number; reps: number } {
  const { pct, reps } = PRESCRIPTION[goal]
  return { weight: roundToIncrement(oneRm * pct, incrementKg), reps }
}
```

- [ ] **Step 4: 통과 확인**

Run: `npm test -- prescription`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/logic/prescription.ts src/logic/prescription.test.ts
git commit -m "feat: 목표별 무게·횟수 처방 로직"
```

---

### Task 6: 점진적 과부하 (2-for-2) + 대표무게

**Files:**
- Create: `src/logic/progression.ts`, `src/logic/progression.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, it, expect } from 'vitest'
import { representativeWeight, metTarget, shouldRaise } from './progression'
import type { SessionEntry, SetRecord } from '../types'

const set = (status: SetRecord['status'], weight: number, reps: number): SetRecord => ({ status, weight, reps })

const entry = (sets: SetRecord[], over: Partial<SessionEntry> = {}): SessionEntry =>
  ({ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets, ...over })

describe('representativeWeight', () => {
  it('가장 많이 든 무게(동률이면 높은 쪽)', () => {
    expect(representativeWeight([set('done', 60, 10), set('done', 50, 8), set('done', 60, 9)])).toBe(60)
  })
})

describe('metTarget', () => {
  it('모든 세트가 목표 무게·횟수 이상, 스킵 없음 → true', () => {
    expect(metTarget(entry([set('done', 60, 10), set('done', 60, 11)]))).toBe(true)
  })
  it('세트 수 부족 → false', () => {
    expect(metTarget(entry([set('done', 60, 10)], { targetSets: 3 }))).toBe(false)
  })
  it('스킵 있으면 false', () => {
    expect(metTarget(entry([set('done', 60, 10), set('skipped', 0, 0)]))).toBe(false)
  })
  it('횟수 미달이면 false', () => {
    expect(metTarget(entry([set('done', 60, 8), set('done', 60, 10)]))).toBe(false)
  })
})

describe('shouldRaise (2-for-2)', () => {
  const ok = entry([set('done', 60, 10), set('done', 60, 10)])
  const bad = entry([set('done', 60, 8), set('done', 60, 10)])
  it('최근 2회 연속 달성 → true', () => expect(shouldRaise([ok, ok])).toBe(true))
  it('1회뿐이면 false', () => expect(shouldRaise([ok])).toBe(false))
  it('직전이 미달이면 false', () => expect(shouldRaise([bad, ok])).toBe(false)) // [newest, prev]
})
```

- [ ] **Step 2: 실패 확인**

Run: `npm test -- progression`
Expected: FAIL

- [ ] **Step 3: 구현 작성**

```ts
import type { SessionEntry, SetRecord } from '../types'
import { PROGRESSION_CONSECUTIVE } from './suggestionConstants'

/** 실제로 가장 많이 든 무게(동률이면 높은 쪽). 수행 세트만 대상. */
export function representativeWeight(sets: SetRecord[]): number {
  const performed = sets.filter((s) => s.status !== 'skipped')
  const counts = new Map<number, number>()
  for (const s of performed) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1)
  let best = 0
  let bestCount = -1
  for (const [w, c] of counts) {
    if (c > bestCount || (c === bestCount && w > best)) { best = w; bestCount = c }
  }
  return best
}

/** 모든 세트를 목표 무게·횟수 이상으로, 스킵 없이, 목표 세트 수만큼 완수했는가. */
export function metTarget(entry: SessionEntry): boolean {
  return (
    entry.sets.length === entry.targetSets &&
    entry.sets.every((s) => s.status !== 'skipped' && s.weight >= entry.targetWeight && s.reps >= entry.targetReps)
  )
}

/** 최신순 엔트리 배열에서 최근 N회 연속 목표 달성이면 증량. */
export function shouldRaise(entriesNewestFirst: SessionEntry[]): boolean {
  if (entriesNewestFirst.length < PROGRESSION_CONSECUTIVE) return false
  return entriesNewestFirst.slice(0, PROGRESSION_CONSECUTIVE).every(metTarget)
}
```

- [ ] **Step 4: 통과 확인**

Run: `npm test -- progression`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/logic/progression.ts src/logic/progression.test.ts
git commit -m "feat: 2-for-2 점진적 과부하 판정 로직"
```

---

### Task 7: 디트레이닝

**Files:**
- Create: `src/logic/detraining.ts`, `src/logic/detraining.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, it, expect } from 'vitest'
import { elapsedDays, detrainFactor } from './detraining'

describe('elapsedDays', () => {
  it('ISO 날짜와 현재(ms) 차이를 일수로', () => {
    const now = Date.parse('2026-06-25T00:00:00Z')
    expect(elapsedDays('2026-06-01T00:00:00Z', now)).toBe(24)
  })
})

describe('detrainFactor', () => {
  it('21일 이하면 1(감량 없음)', () => {
    expect(detrainFactor(21)).toBe(1)
    expect(detrainFactor(10)).toBe(1)
  })
  it('22일(4주째) → 1 − 1×2.5% = 0.975', () => {
    expect(detrainFactor(22)).toBeCloseTo(0.975, 5)
  })
  it('최대 −20% 캡', () => {
    expect(detrainFactor(400)).toBeCloseTo(0.8, 5)
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npm test -- detraining`
Expected: FAIL

- [ ] **Step 3: 구현 작성**

```ts
import { DETRAIN_GRACE_DAYS, DETRAIN_PER_WEEK, DETRAIN_MAX } from './suggestionConstants'

export function elapsedDays(lastDateIso: string, nowMs: number): number {
  const last = Date.parse(lastDateIso)
  return Math.floor((nowMs - last) / (24 * 3600 * 1000))
}

/** 경과일 → 무게 곱 계수(≤1). 21일 이하면 1. 초과 시 주당 2.5% 감량, 최대 −20%. */
export function detrainFactor(days: number): number {
  if (days <= DETRAIN_GRACE_DAYS) return 1
  const weeks = Math.ceil(days / 7)
  const reduction = Math.min(DETRAIN_MAX, (weeks - 3) * DETRAIN_PER_WEEK)
  return 1 - Math.max(0, reduction)
}
```

- [ ] **Step 4: 통과 확인**

Run: `npm test -- detraining`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/logic/detraining.ts src/logic/detraining.test.ts
git commit -m "feat: 디트레이닝 경과일 감량 로직"
```

---

### Task 8: 조합 — suggestNextTargets 재작성

**Files:**
- Modify: `src/logic/suggest.ts` (전면 재작성)
- Modify: `src/logic/suggest.test.ts` (새 시그니처로 재작성)

- [ ] **Step 1: 새 테스트 작성 (기존 파일 교체)**

```ts
import { describe, it, expect } from 'vitest'
import { suggestNextTargets } from './suggest'
import type { Exercise, Routine, Session, Settings, SetRecord } from '../types'

const bench: Exercise = { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const pullup: Exercise = { id: 2, name: '풀업', equipment: 'bodyweight', muscle: '등', incrementKg: 0 }
const legpress: Exercise = { id: 3, name: '레그프레스', equipment: 'machine', muscle: '하체', incrementKg: 5 }
const byId: Record<number, Exercise> = { 1: bench, 2: pullup, 3: legpress }

const settings: Settings = { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }
const NOW = Date.parse('2026-06-15T00:00:00Z')

const routine: Routine = {
  id: 10, name: '루틴', order: 0,
  exercises: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
}

const set = (s: SetRecord['status'], w: number, r: number): SetRecord => ({ status: s, weight: w, reps: r })
function sess(date: string, sets: SetRecord[], over: Partial<Session> = {}): Session {
  return { id: 1, routineId: 10, date, note: '', entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets }], ...over }
}
const full = () => [set('done', 60, 10), set('done', 60, 10), set('done', 60, 10)]

describe('suggestNextTargets', () => {
  it('맨몸 운동은 basis=none, 무게 0', () => {
    const r: Routine = { ...routine, exercises: [{ exerciseId: 2, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 60 }] }
    const s = suggestNextTargets(r, [], byId, settings, NOW)
    expect(s[0]).toMatchObject({ exerciseId: 2, suggestedWeight: 0, basis: 'none' })
  })

  it('기록 없음 + 신체정보 없음 → basis=none, 안내', () => {
    const r: Routine = { ...routine, exercises: [{ exerciseId: 3, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 90 }] }
    const s = suggestNextTargets(r, [], byId, settings, NOW)
    expect(s[0].basis).toBe('none')
    expect(s[0].reason).toContain('기록이 쌓이면')
  })

  it('기록 없음 + 신체정보 → 목표별 처방(prescription, lowConfidence)', () => {
    const r: Routine = { ...routine, exercises: [{ exerciseId: 3, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 90 }] }
    const s = suggestNextTargets(r, [], byId, { ...settings, sex: 'male', bodyWeightKg: 80 }, NOW)
    expect(s[0].basis).toBe('prescription')
    expect(s[0].lowConfidence).toBe(true)
    expect(s[0].targetReps).toBe(10)
    expect(s[0].suggestedWeight).toBeGreaterThan(0)
  })

  it('최근 2회 연속 성공 → 증량(raised)', () => {
    const sessions = [sess('2026-06-08', full()), sess('2026-06-12', full())]
    const s = suggestNextTargets(routine, sessions, byId, settings, NOW)
    expect(s[0]).toMatchObject({ suggestedWeight: 62.5, raised: true, basis: 'progression' })
  })

  it('1회뿐이면 유지(raised=false)', () => {
    const s = suggestNextTargets(routine, [sess('2026-06-12', full())], byId, settings, NOW)
    expect(s[0]).toMatchObject({ suggestedWeight: 60, raised: false, basis: 'progression' })
  })

  it('오래 쉼(>21일) → 디트레이닝 감량, basis=detraining', () => {
    // 마지막 수행 2026-05-01 → 45일 경과(6주). reduction=(6-3)*2.5%=7.5% → 60×0.925=55.5 → 2.5단위 반올림 55
    const s = suggestNextTargets(routine, [sess('2026-05-01', full())], byId, settings, NOW)
    expect(s[0].basis).toBe('detraining')
    expect(s[0].lowered).toBe(true)
    expect(s[0].suggestedWeight).toBeLessThan(60)
  })

  it('신호 우선순위: 기록이 생기면 신체정보 추정 대신 기록 기반', () => {
    const withBody = { ...settings, sex: 'male' as const, bodyWeightKg: 80 }
    const s = suggestNextTargets(routine, [sess('2026-06-12', full())], byId, withBody, NOW)
    expect(s[0].basis).toBe('progression') // prescription 아님
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npm test -- suggest`
Expected: FAIL (시그니처 불일치/함수 동작 불일치)

- [ ] **Step 3: suggest.ts 전면 재작성**

```ts
import type { Exercise, Routine, Session, SessionEntry, SetRecord, Settings } from '../types'
import { resolveOneRm } from './oneRepMax'
import { prescribe, roundToIncrement } from './prescription'
import { representativeWeight, shouldRaise } from './progression'
import { elapsedDays, detrainFactor } from './detraining'

export interface Suggestion {
  exerciseId: number
  suggestedWeight: number
  targetReps?: number
  raised: boolean
  lowered: boolean
  reason: string
  lowConfidence: boolean
  basis: 'progression' | 'detraining' | 'prescription' | 'none'
  lastSets?: SetRecord[]
  lastTargetWeight?: number
}

/** 해당 운동이 (수행 세트 1개 이상으로) 등장하는 세션을 최신순으로. */
function exerciseSessions(exerciseId: number, all: Session[]): { date: string; entry: SessionEntry }[] {
  const out: { date: string; entry: SessionEntry }[] = []
  for (const s of all) {
    const entry = s.entries.find((e) => e.exerciseId === exerciseId)
    if (entry && entry.sets.some((x) => x.status !== 'skipped')) out.push({ date: s.date, entry })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

function oneRmSuffix(exercise: Exercise, sessions: Session[], settings: Settings): string {
  const r = resolveOneRm(exercise, sessions, settings)
  return r ? ` (추정 1RM ~${Math.round(r.value)}kg)` : ''
}

export function suggestNextTargets(
  routine: Routine,
  allSessions: Session[],
  exercisesById: Record<number, Exercise>,
  settings: Settings,
  nowMs: number,
): Suggestion[] {
  return routine.exercises.map((re): Suggestion => {
    const ex = exercisesById[re.exerciseId]
    const blank: Suggestion = {
      exerciseId: re.exerciseId, suggestedWeight: re.targetWeight, raised: false, lowered: false,
      reason: '', lowConfidence: false, basis: 'none',
    }

    // 1) 맨몸 운동: 무게 제안 없음
    if (!ex || ex.equipment === 'bodyweight') {
      return { ...blank, suggestedWeight: 0, reason: '맨몸 운동이라 무게 제안이 없어요.' }
    }

    const history = exerciseSessions(re.exerciseId, allSessions)

    // 2) 기록 있음 → 점진증량 + 디트레이닝
    if (history.length > 0) {
      const newest = history[0]
      const performed = newest.entry.sets.filter((s) => s.status !== 'skipped')
      const base = representativeWeight(newest.entry.sets)
      const lastSets = newest.entry.sets
      const lastTargetWeight = newest.entry.targetWeight
      const days = elapsedDays(newest.date, nowMs)
      const factor = detrainFactor(days)

      if (factor < 1) {
        const w = Math.max(ex.incrementKg, roundToIncrement(base * factor, ex.incrementKg))
        return {
          ...blank, suggestedWeight: w, lowered: true, basis: 'detraining', lastSets, lastTargetWeight,
          reason: `${days}일 쉬었어요 → 관절 적응을 위해 직전 무게의 ${Math.round(factor * 100)}%로 시작하길 권해요.`,
        }
      }

      const raise = shouldRaise(history.map((h) => h.entry))
      if (raise) {
        const top = Math.max(...performed.map((s) => s.weight))
        const w = roundToIncrement(top + ex.incrementKg, ex.incrementKg)
        return {
          ...blank, suggestedWeight: w, raised: true, basis: 'progression', lastSets, lastTargetWeight,
          reason: `지난 2회 모두 목표를 채웠어요 → ${ex.incrementKg}kg 올렸어요.${oneRmSuffix(ex, allSessions, settings)}`,
        }
      }
      const lowered = base < lastTargetWeight
      return {
        ...blank, suggestedWeight: base, lowered, basis: 'progression', lastSets, lastTargetWeight,
        reason: lowered
          ? '지난번 무게를 낮춰서 했어요 → 그 무게로 두었어요.'
          : '아직 2회 연속으로는 다 못 채워서 같은 무게로 둘게요.',
      }
    }

    // 3) 기록 없음 → 1RM(수동/신체정보)으로 목표별 처방
    const oneRm = resolveOneRm(ex, allSessions, settings)
    if (oneRm) {
      const { weight, reps } = prescribe(settings.goal, oneRm.value, ex.incrementKg)
      const note = oneRm.source === 'body'
        ? ' 신체정보 기반 대략적인 출발점이에요(기록이 쌓이면 더 정확해져요).'
        : oneRm.lowConfidence ? ' ⚠ 추정 정확도가 낮으니 참고만 하세요.' : ''
      return {
        ...blank, suggestedWeight: weight, targetReps: reps, basis: 'prescription', lowConfidence: oneRm.lowConfidence,
        reason: `추정 1RM ~${Math.round(oneRm.value)}kg · ${pctLabel(settings.goal)}로 계산했어요.${note}`,
      }
    }

    // 4) 아무 신호 없음
    return { ...blank, suggestedWeight: 0, reason: '기록이 쌓이면 제안할 수 있어요.' }
  })
}

function pctLabel(goal: Settings['goal']): string {
  return goal === 'strength' ? '근력 85%' : goal === 'endurance' ? '근지구력 60%' : '근비대 72%'
}
```

- [ ] **Step 4: 통과 확인**

Run: `npm test -- suggest`
Expected: PASS

- [ ] **Step 5: 전체 로직 테스트 확인**

Run: `npm test`
Expected: 기존 통과 + 신규 모듈 통과. (UI는 아직 미수정이나 suggest 호출부 컴파일 깨짐 → 다음 Phase에서 수정. 이 시점 `npm run build`는 실패할 수 있음 — 테스트만 확인.)

- [ ] **Step 6: Commit**

```bash
git add src/logic/suggest.ts src/logic/suggest.test.ts
git commit -m "feat: suggestNextTargets 운동과학 공식으로 재작성(혼합 경로)"
```

---

## Phase 3 — UI: 설정 & 1RM 관리

### Task 9: 설정 — 훈련목표 + 신체정보 + 1RM 관리 진입

**Files:**
- Modify: `src/screens/Settings.tsx`

- [ ] **Step 1: import에 타입/라벨 추가**

`src/screens/Settings.tsx` 상단 import 수정:

```ts
import type { Settings as SettingsT, TrainingGoal, Sex } from '../types'
import { DEFAULT_SETTINGS, TRAINING_GOAL_LABELS } from '../types'
```

- [ ] **Step 2: 훈련목표 + 신체정보 카드 추가**

"기본 휴식 시간" 카드 바로 위에 다음 두 카드를 삽입(둘 다 기존 `save()` 버튼으로 함께 저장됨 — 휴식시간 카드의 저장 버튼 하나로 전체 `s` 저장):

```tsx
<div className="card">
  <h2>훈련 목표</h2>
  <p className="small-muted" style={{ marginTop: 0 }}>무게 제안을 이 목표에 맞춰 계산해요. 잘 모르면 근비대로 두세요.</p>
  {(Object.keys(TRAINING_GOAL_LABELS) as TrainingGoal[]).map((g) => (
    <label key={g} className="row" style={{ alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <input type="radio" name="goal" checked={s.goal === g} onChange={() => setS({ ...s, goal: g })} />
      <span><b>{TRAINING_GOAL_LABELS[g].label}</b> <span className="small-muted">— {TRAINING_GOAL_LABELS[g].hint}</span></span>
    </label>
  ))}
</div>

<div className="card">
  <h2>내 신체정보 (선택)</h2>
  <p className="small-muted" style={{ marginTop: 0 }}>
    성별·키·몸무게·골격근량은 없어도 돼요. 적어두면 처음 해보는 운동의 시작 무게를 대략 잡아줄 뿐이에요. 기록이 쌓이면 기록을 우선으로 계산해요.
  </p>
  <label className="field">성별
    <select value={s.sex ?? ''} onChange={(e) => setS({ ...s, sex: (e.target.value || undefined) as Sex | undefined })}>
      <option value="">선택 안 함</option>
      <option value="male">남</option>
      <option value="female">여</option>
    </select>
  </label>
  <div className="spacer" />
  <div className="row">
    <label className="field">키(cm)
      <NumberField value={s.heightCm ?? 0} onChange={(n) => setS({ ...s, heightCm: n || undefined })} />
    </label>
    <label className="field">몸무게(kg)
      <NumberField decimal value={s.bodyWeightKg ?? 0} onChange={(n) => setS({ ...s, bodyWeightKg: n || undefined })} />
    </label>
  </div>
  <div className="spacer" />
  <label className="field">골격근량(kg)
    <NumberField decimal value={s.skeletalMuscleKg ?? 0} onChange={(n) => setS({ ...s, skeletalMuscleKg: n || undefined })} />
  </label>
  <div className="spacer" />
  <button className="primary block" onClick={() => void save()}>저장</button>
</div>

<div className="card">
  <h2>1RM 관리 (선택)</h2>
  <p className="small-muted" style={{ marginTop: 0 }}>
    1RM은 한 번에 들 수 있는 최대 무게예요. 몰라도 돼요 — 기록으로 자동 추정하니, 아는 운동만 적어두면 더 정확해져요.
  </p>
  <button className="block" onClick={() => navigate('/one-rm')}>🏋️ 운동별 1RM 입력 열기</button>
</div>
```

- [ ] **Step 3: 타입체크 + 수동 확인**

Run: `npm run build`
Expected: PASS. (dev에서 설정 화면에 목표 라디오·신체정보·1RM 관리 버튼이 보이고 저장되는지 확인 — 직관성 기준 4 충족)

- [ ] **Step 4: Commit**

```bash
git add src/screens/Settings.tsx
git commit -m "feat: 설정에 훈련목표·신체정보·1RM 관리 진입 추가"
```

---

### Task 10: 1RM 관리 화면

**Files:**
- Create: `src/screens/OneRmManage.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: 화면 작성**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Exercise } from '../types'
import { EQUIPMENT_LABELS } from '../types'
import { listExercises, addExercise } from '../repo'
import { db } from '../db'
import NumberField from '../components/NumberField'

export default function OneRmManage() {
  const navigate = useNavigate()
  const [list, setList] = useState<Exercise[]>([])

  useEffect(() => { void listExercises().then((xs) => setList(xs.filter((e) => e.equipment !== 'bodyweight'))) }, [])

  async function setOneRm(ex: Exercise, value: number) {
    const manualOneRm = value > 0 ? value : undefined
    await db.exercises.update(ex.id!, { manualOneRm })
    setList((l) => l.map((e) => (e.id === ex.id ? { ...e, manualOneRm } : e)))
  }

  return (
    <div>
      <div className="topbar">
        <h1>1RM 관리</h1>
        <button className="ghost" onClick={() => navigate('/settings')}>설정</button>
      </div>
      <p className="small-muted" style={{ marginTop: 0 }}>
        1RM은 한 번에 들 수 있는 최대 무게예요. 몰라도 돼요 — 기록으로 자동 추정하니, 아는 운동만 적어두면 더 정확해져요. 맨몸 운동은 제외돼요.
      </p>
      {list.map((ex) => (
        <div className="card" key={ex.id}>
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="title-lg">{ex.name}</span>
            <span className="small-muted">{ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]}</span>
          </div>
          <label className="field">내 1RM(kg) · 비우면 자동 추정
            <NumberField decimal value={ex.manualOneRm ?? 0} onChange={(n) => void setOneRm(ex, n)} />
          </label>
        </div>
      ))}
    </div>
  )
}
```

(참고: `addExercise` import는 불필요하면 제거 — lint가 잡아줌. db.exercises.update만 사용.)

- [ ] **Step 2: 라우트 추가**

`src/App.tsx`에 import + Route 추가:

```tsx
import OneRmManage from './screens/OneRmManage'
// ...
<Route path="/one-rm" element={<OneRmManage />} />
```

- [ ] **Step 3: 타입체크 + 수동 확인**

Run: `npm run build`
Expected: PASS. dev에서 설정 → 1RM 관리 → 값 입력 후 새로고침 시 유지되는지 확인.

- [ ] **Step 4: Commit**

```bash
git add src/screens/OneRmManage.tsx src/App.tsx
git commit -m "feat: 운동별 1RM 입력 화면"
```

---

## Phase 4 — UI: 무게 제안 화면 & 진입점

### Task 11: 무게 제안 화면

**Files:**
- Create: `src/screens/Suggest.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: 화면 작성**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine } from '../types'
import { getRoutine, listExercises, listAllSessions, getSettings, saveRoutine } from '../repo'
import { suggestNextTargets, type Suggestion } from '../logic/suggest'
import NumberField from '../components/NumberField'

export default function Suggest() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [routine, setRoutine] = useState<Routine | null>(null)
  const [exById, setExById] = useState<Record<number, Exercise>>({})
  const [sugg, setSugg] = useState<Suggestion[]>([])
  const [values, setValues] = useState<number[]>([])

  useEffect(() => {
    void (async () => {
      const r = await getRoutine(Number(id))
      if (!r) { navigate('/'); return }
      const [exs, sessions, settings] = await Promise.all([listExercises(), listAllSessions(), getSettings()])
      const map: Record<number, Exercise> = {}
      exs.forEach((e) => { if (e.id != null) map[e.id] = e })
      const s = suggestNextTargets(r, sessions, map, settings, Date.now())
      setRoutine(r); setExById(map); setSugg(s)
      setValues(r.exercises.map((re, i) => (s[i].basis === 'none' ? re.targetWeight : s[i].suggestedWeight)))
    })()
  }, [id, navigate])

  async function apply() {
    if (!routine) return
    await saveRoutine({
      ...routine,
      exercises: routine.exercises.map((re, i) => {
        const ex = exById[re.exerciseId]
        if (!ex || ex.equipment === 'bodyweight' || sugg[i].basis === 'none') return re
        const w = values[i]
        return w > 0 ? { ...re, targetWeight: w } : re
      }),
    })
    alert('무게를 루틴에 반영했어요.')
    navigate(`/routine/${routine.id}`)
  }

  if (!routine) return <p className="muted">불러오는 중…</p>

  return (
    <div>
      <div className="topbar">
        <h1>무게 제안</h1>
        <button className="ghost" onClick={() => navigate(`/routine/${routine.id}`)}>닫기</button>
      </div>
      <p className="small-muted" style={{ marginTop: 0 }}>
        그동안의 기록으로 다음 무게를 계산해 제안해요. 숫자는 직접 고칠 수 있고, 아래 "적용하기"를 눌러야만 루틴에 반영돼요.
      </p>

      {routine.exercises.map((re, i) => {
        const ex = exById[re.exerciseId]
        const s = sugg[i]
        const none = s.basis === 'none'
        const dir = s.raised ? { icon: '▲', color: '#16a34a' } : s.lowered ? { icon: '▼', color: '#ea580c' } : { icon: '–', color: 'var(--muted)' }
        return (
          <div className="card" key={i}>
            <div className="between" style={{ marginBottom: 8 }}>
              <span className="title-lg">{ex?.name ?? '(운동)'}</span>
              {s.lowConfidence && <span className="badge warn">참고</span>}
            </div>
            <div className="row" style={{ alignItems: 'center', gap: 12 }}>
              <span className="small-muted">지금 {re.targetWeight || '–'}kg</span>
              <span style={{ color: dir.color, fontWeight: 700 }}>{dir.icon}</span>
              {none ? (
                <span className="muted">제안 없음</span>
              ) : (
                <label className="field" style={{ margin: 0 }}>제안(kg)
                  <NumberField decimal value={values[i]} onChange={(n) => setValues((v) => v.map((x, k) => (k === i ? n : x)))} />
                </label>
              )}
            </div>
            <div className="small-muted" style={{ marginTop: 8 }}>💡 {s.reason}</div>
            {s.lastSets && (
              <div className="small-muted" style={{ marginTop: 4 }}>
                지난번 {s.lastTargetWeight ? `${s.lastTargetWeight}kg ` : ''}
                {s.lastSets.map((x) => (x.status === 'skipped' ? '—' : x.reps)).join('/')}회
              </div>
            )}
          </div>
        )
      })}

      <div className="spacer" />
      <button className="primary block" onClick={() => void apply()}>내 루틴에 적용하기</button>
      <div className="spacer" />
      <button className="ghost block" onClick={() => navigate(`/routine/${routine.id}`)}>그냥 닫기</button>
    </div>
  )
}
```

- [ ] **Step 2: 라우트 추가**

`src/App.tsx`:

```tsx
import Suggest from './screens/Suggest'
// ...
<Route path="/routine/:id/suggest" element={<Suggest />} />
```

- [ ] **Step 3: 타입체크 + 수동 확인**

Run: `npm run build`
Expected: PASS. dev에서 직접 URL `/routine/<기존id>/suggest` 진입 시 운동별 현재/제안/이유가 보이는지 확인.

- [ ] **Step 4: Commit**

```bash
git add src/screens/Suggest.tsx src/App.tsx
git commit -m "feat: 무게 제안 화면(현재→제안+이유, 적용 전 불변)"
```

---

### Task 12: RoutineEdit에 "무게 제안받기" 버튼

**Files:**
- Modify: `src/screens/RoutineEdit.tsx`

- [ ] **Step 1: 버튼 + 안내 추가**

저장 버튼 묶음 위(즉 `<button ... save-routine ...>저장</button>` 바로 위)에, **저장된 루틴일 때만** 노출:

```tsx
{id && (
  <>
    <div className="spacer" />
    <button className="block" onClick={() => navigate(`/routine/${id}/suggest`)}>📈 무게 제안받기</button>
    <p className="small-muted" style={{ marginTop: 8 }}>
      그동안의 기록으로 다음 무게를 계산해 제안해요. 적용하기 전엔 아무것도 안 바뀌어요.
    </p>
  </>
)}
```

- [ ] **Step 2: 타입체크 + 수동 확인**

Run: `npm run build`
Expected: PASS. 기존 루틴 편집 화면에 버튼+안내가 보이고, 새 루틴 만들기에는 안 보이는지 확인.

- [ ] **Step 3: Commit**

```bash
git add src/screens/RoutineEdit.tsx
git commit -m "feat: 루틴 편집에 무게 제안받기 진입(저장된 루틴만)"
```

---

## Phase 5 — 자동 prefill 제거 & 안내 문구 정합

### Task 13: Workout 시작 자동 prefill 제거

**Files:**
- Modify: `src/screens/Workout.tsx`

- [ ] **Step 1: buildRoutineEntries에서 suggest 제거**

`Workout.tsx`의 `buildRoutineEntries`를 루틴 저장값 그대로 쓰도록 변경. 기존:

```ts
const last = await getLatestSession(r.id)
const sugg = suggestNextTargets(r, last ?? null, mapById(exs))
const entries: WorkEntry[] = r.exercises.map((re, i) => ({
  exerciseId: re.exerciseId,
  targetWeight: sugg[i].suggestedWeight,
  ...
}))
```

변경 후:

```ts
const entries: WorkEntry[] = r.exercises.map((re) => ({
  exerciseId: re.exerciseId,
  targetWeight: re.targetWeight,
  targetReps: re.targetReps,
  restSeconds: re.restSeconds,
  sets: Array(re.targetSets).fill(null),
}))
```

그리고 파일 상단의 `import { suggestNextTargets } from '../logic/suggest'`와, 더 이상 쓰지 않는 `getLatestSession` import(이 함수에서만 쓰였다면)를 제거. (lint로 미사용 import 확인.)

- [ ] **Step 2: 타입체크/린트**

Run: `npm run build && npm run lint`
Expected: PASS (미사용 import 없음)

- [ ] **Step 3: 수동 확인 (성공 기준 4)**

dev에서 루틴 시작 → 목표 무게가 루틴 저장값과 동일하고 자동으로 바뀌지 않음을 확인.

- [ ] **Step 4: Commit**

```bash
git add src/screens/Workout.tsx
git commit -m "fix: 운동 시작 시 자동 무게 prefill 제거(루틴 저장값 사용)"
```

---

### Task 14: Session(데모) prefill 제거 + 단순화

**Files:**
- Modify: `src/screens/Session.tsx`

- [ ] **Step 1: suggest 호출/상태 제거, 루틴 저장값으로 시작**

- `import { suggestNextTargets, type Suggestion } from '../logic/suggest'` 제거.
- `const [suggestions, setSuggestions] = useState<Suggestion[]>([])` 제거.
- `useEffect`의 로드 로직에서 `getLatestSession`/`suggestNextTargets`/`setSuggestions` 제거하고, 시작값을 루틴 저장값으로:

```ts
// 변경 전: const last = await getLatestSession(...); const sugg = suggestNextTargets(...); setSuggestions(sugg); setTargets(sugg.map(...))
setTargets(r.exercises.map((re) => re.targetWeight))
setPhase('start')
```

- `getLatestSession` import가 더 이상 안 쓰이면 제거.

- [ ] **Step 2: start phase 렌더에서 suggestion 의존 제거**

start phase 카드에서 `const s = suggestions[i]`와 `s?.raised`/`s?.lowered` 배지, `s?.lastSets` 블록을 제거. 운동명 + 무게 입력(루틴 저장값) + 횟수×세트만 남긴다:

```tsx
{routine.exercises.map((re, i) => {
  const ex = exById[re.exerciseId]
  const weighted = ex?.equipment !== 'bodyweight'
  return (
    <div className="card" key={i}>
      <div className="between" style={{ marginBottom: 10 }}>
        <span className="title-lg">{ex?.name ?? '(운동)'}</span>
      </div>
      <div className="row">
        {weighted ? (
          <label className="field">무게(kg)
            <NumberField decimal value={targets[i]}
              onChange={(n) => setTargets((t) => t.map((v, k) => (k === i ? n : v)))} />
          </label>
        ) : <span className="muted">맨몸 · 횟수만</span>}
        <span className="muted">{re.targetReps}회 × {re.targetSets}세트</span>
      </div>
    </div>
  )
})}
```

- [ ] **Step 3: DEMO_TOUR 단순화 (자동 제안 단계 제거)**

`DEMO_TOUR`를 기록·체크 중심으로 교체(② 무게 자동 제안 단계 삭제, last-record/suggest-raise 타깃 제거):

```ts
const DEMO_TOUR: CoachStep[] = [
  {
    title: '사용법 체험 🧪',
    body: '체험 루틴이에요. 여기서 오늘 목표를 확인하고 운동을 시작해요. 무게는 직접 고칠 수 있어요.',
  },
  {
    target: 'start-workout',
    title: '직접 해보세요!',
    body: '운동 시작을 누르고, 세트를 마칠 때마다 ✓를 눌러보세요. 마지막에 운동 종료를 누르면 오늘 기록이 저장돼요.',
  },
]
```

`SESSION_TOUR`의 '운동 종료' 문구에서 "다음 운동의 무게를 자동으로 제안해 드려요." → "이렇게 모든 운동이 자동으로 기록돼요."로 수정.

파일 상단 주석(`// 사용법 체험: 어제 기록 → 오늘 무게 자동 제안까지...`)도 "어제 기록 → 오늘 세트 체크 → 기록 저장"으로 수정.

- [ ] **Step 4: 타입체크/린트**

Run: `npm run build && npm run lint`
Expected: PASS (미사용 import/변수 없음)

- [ ] **Step 5: Commit**

```bash
git add src/screens/Session.tsx
git commit -m "fix: 데모에서 자동 무게 제안 제거, 기록·체크 중심으로 단순화"
```

---

### Task 15: 데모 시드/홈 투어 문구 정합

**Files:**
- Modify: `src/lib/demo.ts`
- Modify: `src/screens/Home.tsx`

- [ ] **Step 1: demo.ts 주석/상수 정리**

`src/lib/demo.ts` 상단 주석을 자동 제안 언급 없이 수정:

```ts
// 사용법 체험(데모): 체험용 루틴과 "어제 운동한" 가짜 기록을 만들어
// 기록·세트 체크 한 사이클을 직접 보여준 뒤, 끝나면 흔적 없이 지운다.
```

`DEMO_WEIGHT` 주석에서 "→ 오늘 42.5 제안" 제거:

```ts
export const DEMO_WEIGHT = 40 // 어제 기록 무게(kg)
```

(동작 변경 아님 — 주석만.)

- [ ] **Step 2: Home.tsx DEMO_END_TOUR 수정 (자동 재계산 약속 제거)**

`DEMO_END_TOUR`의 2번째 스텝을 새 동작에 맞게 교체:

```ts
{
  title: '핵심은 기록이에요 📒',
  body: '운동할 때마다 이렇게 자동으로 기록돼요. 기록이 쌓이면, 원할 때 루틴 편집에서 "무게 제안받기"로 다음 무게를 추천받을 수도 있어요(선택).',
},
```

- [ ] **Step 3: HOME_TOUR 점검**

`HOME_TOUR`에는 자동 무게 제안을 약속하는 문구가 없음(현재 '기록' 스텝은 "자동으로 기록돼요"로 사실과 일치) → 변경 불필요. 그대로 둔다.

- [ ] **Step 4: 타입체크/린트**

Run: `npm run build && npm run lint`
Expected: PASS

- [ ] **Step 5: 전수 점검 (성공 기준 5)**

Run: `grep -rn "자동.*제안\|재계산해" src/`
Expected: 무게를 "자동으로 제안/재계산"한다고 약속하는 문구가 남아있지 않음(기록 자동 저장 문구는 허용). 남아 있으면 수정.

- [ ] **Step 6: Commit**

```bash
git add src/lib/demo.ts src/screens/Home.tsx
git commit -m "fix: 온보딩 문구를 새 동작(기록 자동, 무게 제안은 선택)에 맞춤"
```

---

## Phase 6 — 최종 검증

### Task 16: 전체 검증

- [ ] **Step 1: 전체 테스트**

Run: `npm test`
Expected: 전부 PASS (oneRepMax/bodyEstimate/prescription/progression/detraining/suggest + 기존 테스트)

- [ ] **Step 2: 타입체크 + 빌드**

Run: `npm run build`
Expected: PASS

- [ ] **Step 3: 린트**

Run: `npm run lint`
Expected: 0 errors

- [ ] **Step 4: 수동 시나리오 (성공 기준 2·3)**

dev 실행 후 확인:
1. 같은 운동에 신체정보로 제안 → 그 운동 기록 1회 생긴 뒤 다시 제안 → basis가 기록 기반으로 바뀜.
2. 제안 화면에서 값 수정 → "적용하기" → 루틴 편집의 targetWeight가 실제로 바뀜.
3. 제안 화면에서 "그냥 닫기" → 루틴 targetWeight 그대로.

- [ ] **Step 5: 최종 커밋(있으면)**

```bash
git add -A && git commit -m "test: 운동과학 무게 제안 전체 검증 통과" || echo "nothing to commit"
```

---

## Self-Review 결과 (작성자 점검)

- **스펙 커버리지**: A(1RM, Task 3) · B(처방, Task 5) · C(디트레이닝, Task 7) · 2-for-2(Task 6) · 경로 분기/맨몸/전체 이력(Task 8) · 데이터모델(Task 1) · 제안 화면/적용(Task 11) · prefill 제거(Task 13–14) · 문구 정합(Task 14–15) 모두 태스크 대응. 신체정보 확장(Task 2·4·8). ✅
- **제외 항목**(회복경고 D·RPE·루틴별 목표) 미구현 — 의도적. ✅
- **타입 일관성**: `Suggestion`(basis/lowConfidence/reason/targetReps/lastSets), `OneRmResult`(value/source/lowConfidence), `prescribe`/`roundToIncrement`/`shouldRaise`/`detrainFactor`/`elapsedDays` 시그니처가 Task 간 일치. ✅
- **신호 우선순위**(기록>수동1RM>신체>없음): resolveOneRm 우선순위 + suggest의 경로 분기(기록 있으면 progression)에서 보장, Task 8 테스트로 검증. ✅
- **미검증 상수 격리**: 전부 `suggestionConstants.ts`. ✅
