# FitMate 기능 배치 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 점진적 과부하를 기록 기반 자가학습 더블 프로그레션으로 재설계하고, 무게추천 토글·체성분 운동시작 입력·휴식타이머 상단고정·기록 메모UI 재설계·내보내기 검증을 추가한다.

**Architecture:** 순수 로직(progression.ts/suggest.ts)은 단위 테스트 우선. UI는 기존 컴포넌트(CompletedSetRow/ExerciseMemo/RestTimerBar/BodyLog 폼)를 재사용해 최소 변경. Settings는 싱글톤 객체라 선택 필드 추가만으로 마이그레이션 불필요.

**Tech Stack:** React 19 + TypeScript + Vite + Dexie(IndexedDB) + Vitest + Testing Library. 한국어 UI.

## Global Constraints

- 코드 수정 최소 · 기존 기능 그대로 작동 · UI/UX 기존 흐름과 비슷.
- 기존 239 테스트 항상 녹색. `tsc -b`·`npm run lint` 통과.
- 모든 무게 변경은 **제안만**(자동 적용 X). 안내 문구는 실제 동작과 일치.
- 점진 판정은 세션 저장 `targetReps/targetWeight`에 의존하지 않음 — 실제 `weight×reps×status`+날짜만. 자유운동=루틴 동일.
- 증량폭: 맨몸 0 / 고립 1.25 / 하체컴파운드 5 / 그외 컴파운드 2.5 / 머신=저장 incrementKg. 운동별 `incrementKg`가 최종 소스.
- 상수는 `suggestionConstants.ts` 한 곳: PROGRESSION_WINDOW=2, COLD_BUFFER=2, REP_TOL=1, STUCK_GAP=3, DELOAD_PCT=0.10, MAX_BUMP_STEPS=3, CEILING_RECENT_DAYS=45, CEIL_MIN=3, CEIL_MAX=30, WEIGHT_EPS=0.5.
- 테스트 실행: `npx vitest run <파일>` (단일), `npx vitest run`(전체).
- 커밋 트레일러: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>` / `Claude-Session: https://claude.ai/code/session_012Wa4zRDhH6o1rbeDz4c4wV`.

## File Structure

| File | 책임 | 변경 |
|---|---|---|
| `src/types.ts` | Settings 필드 + `incrementFor` | 수정 |
| `src/logic/suggestionConstants.ts` | 점진 상수 블록 | 수정 |
| `src/logic/progression.ts` | workingWeight/sessionReps/learnCeiling/sameWeightRun/decideProgression | 수정(추가) |
| `src/logic/suggest.ts` | decideProgression 배선 + exerciseSessions 타이브레이커 | 수정 |
| `src/data/defaultExercises.ts`, `src/repo.ts`, `src/screens/RoutineEdit.tsx`, `src/screens/Workout.tsx` | seed 호출 `incrementFor`로 | 수정 |
| `src/components/BodyCompPrompt.tsx` | 운동시작 체성분 입력 시트 | 생성 |
| `src/screens/Workout.tsx` | 추천 게이트 + 체성분 시트 + 휴식타이머 sticky | 수정 |
| `src/screens/Settings.tsx` | 무게추천·체성분 토글 | 수정 |
| `src/screens/Guide.tsx` | 첫 실행 "초기 설정" 카드 | 수정 |
| `src/screens/History.tsx` | SessionEditor 재설계 | 수정 |
| `src/repo.ts` 테스트 | 새 필드 왕복 테스트 | 수정(테스트) |

---

## Task 1: Settings 모델 확장

**Files:**
- Modify: `src/types.ts` (Settings interface, ~116-125)
- Test: `src/types.test.ts`

**Interfaces:**
- Produces: `Settings.suggestWeight?: boolean`, `Settings.bodyLogEnabled?: boolean`, `Settings.bodyLogFields?: BodyField[]`; `type BodyField = 'weight'|'muscle'|'fat'`.

- [ ] **Step 1: 실패 테스트** — `src/types.test.ts`에 추가:
```ts
import { DEFAULT_SETTINGS } from './types'
it('DEFAULT_SETTINGS는 새 선택필드를 강제하지 않는다(기존 동작 유지)', () => {
  expect(DEFAULT_SETTINGS.suggestWeight).toBeUndefined()
  expect(DEFAULT_SETTINGS.bodyLogEnabled).toBeUndefined()
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/types.test.ts` → 컴파일은 되지만(필드 옵셔널) 테스트는 통과할 것이므로, 먼저 타입만 추가하면 통과. (이 태스크는 타입 추가가 본질이라 테스트는 회귀 가드.)
- [ ] **Step 3: 구현** — `Settings`에 추가:
```ts
export type BodyField = 'weight' | 'muscle' | 'fat'
// Settings interface 안:
  /** 무게 추천 받기. 미정의/true=받음, false=시작 제안 끔(지난번 무게 미리채움·참고표시는 유지). */
  suggestWeight?: boolean
  /** 운동 시작 시 체성분 입력 받기. */
  bodyLogEnabled?: boolean
  /** 입력 받을 체성분 항목. 미정의면 셋 다. */
  bodyLogFields?: BodyField[]
```
- [ ] **Step 4: 통과 확인** — `npx vitest run src/types.test.ts` → PASS. `npx tsc -b` → 0 errors.
- [ ] **Step 5: 커밋** — `git add src/types.ts src/types.test.ts && git commit`(feat(settings): 무게추천·체성분 선택 설정 필드 추가)

---

## Task 2: 증량폭 `incrementFor` (부위·고립·장비 반영 seed)

**Files:**
- Modify: `src/types.ts` (`incrementForMuscle` 아래)
- Modify: `src/data/defaultExercises.ts:140`, `src/repo.ts:208`, `src/screens/RoutineEdit.tsx:290`, `src/screens/Workout.tsx:286`
- Test: `src/types.test.ts`, `src/data/defaultExercises.test.ts:21`

**Interfaces:**
- Produces: `incrementFor(muscle: Muscle, isolation: boolean, equipment: Equipment): number`.
- Note: `incrementForMuscle`는 **유지**(BodyInfo.tsx:30, RoutineEdit.tsx:246의 1RM 처방 반올림에서 계속 사용).

- [ ] **Step 1: 실패 테스트** — `src/types.test.ts`:
```ts
import { incrementFor } from './types'
it('incrementFor: 고립/대근육/머신/맨몸 구분', () => {
  expect(incrementFor('하체', false, 'freeweight')).toBe(5)
  expect(incrementFor('가슴', false, 'freeweight')).toBe(2.5)
  expect(incrementFor('어깨', false, 'freeweight')).toBe(2.5)
  expect(incrementFor('이두', true, 'freeweight')).toBe(1.25)
  expect(incrementFor('하체', true, 'machine')).toBe(1.25) // 고립 우선
  expect(incrementFor('가슴', false, 'bodyweight')).toBe(0)
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/types.test.ts` → FAIL(`incrementFor` 미정의).
- [ ] **Step 3: 구현** — `src/types.ts`:
```ts
/** 새 운동의 기본 증량폭 seed. 고립<상체컴파운드<하체컴파운드. 운동별 incrementKg가 최종 소스. */
export function incrementFor(muscle: Muscle, isolation: boolean, equipment: Equipment): number {
  if (equipment === 'bodyweight') return 0
  if (isolation) return 1.25
  return muscle === '하체' ? 5 : 2.5
}
```
- [ ] **Step 4: seed 호출처 교체** — 각 사이트에서 `incrementForMuscle(x)` → `incrementFor(muscle, isolation ?? false, equipment)`. (해당 줄에 isolation/equipment가 스코프에 있는지 확인; defaultExercises는 빌더 인자, RoutineEdit:290/Workout:286은 `draft.muscle/equipment`+isolation 기본 false, repo:208은 `ie`.) import 추가/정리.
- [ ] **Step 5: 기존 테스트 갱신** — `src/data/defaultExercises.test.ts:21` 의 `하체?5:2.5` 기대를 고립 운동은 1.25가 되도록 수정(고립 운동 샘플 1개 기대 추가).
- [ ] **Step 6: 통과 확인** — `npx vitest run src/types.test.ts src/data/defaultExercises.test.ts` → PASS. `tsc -b` 통과.
- [ ] **Step 7: 커밋** — feat(progression): 증량폭 seed에 고립/부위/장비 반영(incrementFor)

---

## Task 3: 점진 상수 블록

**Files:** Modify `src/logic/suggestionConstants.ts`

**Interfaces:** Produces 위 Global Constraints의 상수들.

- [ ] **Step 1: 구현** — 파일 끝에 추가:
```ts
// ── 점진증량: 개인 천장 학습(배워서 올린다) ──────────────
export const PROGRESSION_WINDOW = PROGRESSION_CONSECUTIVE // = 2
export const COLD_BUFFER = 2
export const REP_TOL = 1
export const STUCK_GAP = 3
export const DELOAD_PCT = 0.10
export const MAX_BUMP_STEPS = 3
export const CEILING_RECENT_DAYS = 45
export const CEIL_MIN = 3
export const CEIL_MAX = 30
export const WEIGHT_EPS = 0.5
```
- [ ] **Step 2: 확인** — `npx tsc -b` → 0 errors.
- [ ] **Step 3: 커밋** — feat(progression): 점진 상수 블록 추가

---

## Task 4: `progression.ts` 작업무게·세션반복수 헬퍼

**Files:** Modify `src/logic/progression.ts`; Test `src/logic/progression.test.ts`

**Interfaces:**
- Produces: `workingWeight(sets: SetRecord[]): number`, `sessionReps(entry: SessionEntry, inc: number): number | null`. 내부 `median`, `clamp`, `sameBand(inc)`.
- Consumes: `SetRecord`, `SessionEntry` from types.

- [ ] **Step 1: 실패 테스트** — `progression.test.ts`:
```ts
import { workingWeight, sessionReps } from './progression'
const s = (weight:number, reps:number, status='done') => ({ status, weight, reps } as any)
it('workingWeight: 최빈(≥2), 동률은 높은쪽, 전부 다르면 중앙값', () => {
  expect(workingWeight([s(100,5),s(100,5),s(60,8)])).toBe(100)
  expect(workingWeight([s(100,5),s(80,5),s(60,5)])).toBe(80)   // 전부 다름→중앙값(최댓값 아님)
  expect(workingWeight([s(60,10),s(80,3)])).toBe(70)           // 단발 헤비싱글 무시
  expect(workingWeight([s(50,5,'skipped'),s(60,5),s(60,5)])).toBe(60)
})
it('sessionReps: 작업무게 부근 reps 중앙값(MIN 아님), skipped 제외', () => {
  expect(sessionReps({ sets:[s(60,10),s(60,10),s(60,6)] } as any, 2.5)).toBe(10)
  expect(sessionReps({ sets:[s(60,8)] } as any, 2.5)).toBe(8)
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/logic/progression.test.ts` → FAIL.
- [ ] **Step 3: 구현** — `progression.ts`에 추가(import 상수):
```ts
import { WEIGHT_EPS } from './suggestionConstants'
const median = (xs: number[]) => { const a=[...xs].sort((x,y)=>x-y), m=a.length>>1; return a.length%2 ? a[m] : (a[m-1]+a[m])/2 }
const clamp = (x:number, lo:number, hi:number) => Math.min(hi, Math.max(lo, x))
const sameBand = (inc:number) => Math.min(WEIGHT_EPS, 0.49*inc)

export function workingWeight(sets: SetRecord[]): number {
  const w = sets.filter(s => s.status !== 'skipped').map(s => s.weight)
  if (w.length === 0) return 0
  const counts = new Map<number, number>()
  for (const x of w) counts.set(x, (counts.get(x) ?? 0) + 1)
  let best = 0, bestCount = 1
  for (const [wt, c] of counts) if (c >= 2 && (c > bestCount || (c === bestCount && wt > best))) { best = wt; bestCount = c }
  if (bestCount >= 2) return best
  const sorted = [...w].sort((a, b) => a - b)
  return sorted[sorted.length >> 1]
}

export function sessionReps(entry: SessionEntry, inc: number): number | null {
  const W = workingWeight(entry.sets)
  const band = sameBand(inc)
  const at = entry.sets.filter(s => s.status !== 'skipped' && Math.abs(s.weight - W) <= band)
  if (at.length === 0) return null
  return Math.round(median(at.map(s => s.reps)))
}
```
(`median`/`clamp`/`sameBand`는 다음 태스크들도 쓰므로 export 안 해도 파일 내 공유. 필요 시 export.)
- [ ] **Step 4: 통과 확인** — `npx vitest run src/logic/progression.test.ts` → PASS.
- [ ] **Step 5: 커밋** — feat(progression): workingWeight·sessionReps 헬퍼

---

## Task 5: `learnCeiling` + `sameWeightRun`

**Files:** Modify `src/logic/progression.ts`; Test `src/logic/progression.test.ts`

**Interfaces:**
- Produces: `learnCeiling(history: {date:string; entry:SessionEntry}[], inc:number, goalTop:number): {ceiling:number; lowConfidence:boolean}`, `sameWeightRun(history: {entry:SessionEntry}[], inc:number): number[]`.
- Consumes: `elapsedDays`(detraining.ts), 상수 블록.

- [ ] **Step 1: 실패 테스트** — `progression.test.ts`(시간순 oldest→newest로 history는 newest-first 배열):
```ts
import { learnCeiling, sameWeightRun } from './progression'
const sess = (date:string, weight:number, reps:number, n=3) => ({ date, entry: { sets: Array(n).fill(0).map(()=>({status:'done',weight,reps})) } } as any)
it('learnCeiling: 과거 증량 시점의 직전 무게 reps를 학습', () => {
  // newest-first: 62.5 올린 직전 60kg에서 12회 → 천장 12
  const hist = [ sess('2026-06-10',62.5,8), sess('2026-06-07',60,12), sess('2026-06-04',60,10) ]
  expect(learnCeiling(hist, 2.5, 10).ceiling).toBe(12)
})
it('learnCeiling: 증량 이력 없으면 콜드스타트 goalTop+2, lowConfidence', () => {
  const hist = [ sess('2026-06-07',60,8), sess('2026-06-04',60,8) ]
  const r = learnCeiling(hist, 2.5, 10)
  expect(r.ceiling).toBe(12); expect(r.lowConfidence).toBe(true)
})
it('sameWeightRun: 최신부터 같은 작업무게 구간 reps', () => {
  const hist = [ sess('2026-06-10',60,12), sess('2026-06-07',60,11), sess('2026-06-04',57.5,10) ]
  expect(sameWeightRun(hist, 2.5)).toEqual([12,11])
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/logic/progression.test.ts` → FAIL.
- [ ] **Step 3: 구현** — `progression.ts`에 추가(스펙 1.4 의사코드 그대로):
```ts
import { elapsedDays } from './detraining'
import { COLD_BUFFER, MAX_BUMP_STEPS, CEILING_RECENT_DAYS, CEIL_MIN, CEIL_MAX } from './suggestionConstants'

export function learnCeiling(history: { date: string; entry: SessionEntry }[], inc: number, goalTop: number) {
  const band = sameBand(inc)
  const chrono = [...history].reverse()
  const pts = chrono.map(h => ({ date: h.date, w: workingWeight(h.entry.sets), reps: sessionReps(h.entry, inc) }))
    .filter(p => p.reps != null) as { date: string; w: number; reps: number }[]
  const samples: number[] = []
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i-1], cur = pts[i]
    const gap = Math.abs(elapsedDays(prev.date, Date.parse(cur.date)))
    if (cur.w >= prev.w + inc - band && cur.w - prev.w <= MAX_BUMP_STEPS * inc && gap <= CEILING_RECENT_DAYS)
      samples.push(prev.reps)
  }
  if (samples.length === 0) return { ceiling: clamp(goalTop + COLD_BUFFER, CEIL_MIN, CEIL_MAX), lowConfidence: true }
  const sorted = [...samples].sort((a, b) => a - b)
  const core = sorted.length >= 4 ? sorted.slice(1, -1) : sorted
  let c = Math.round(median(core))
  c = clamp(c, goalTop - 2, goalTop + 6)
  return { ceiling: clamp(c, CEIL_MIN, CEIL_MAX), lowConfidence: samples.length === 1 }
}

export function sameWeightRun(history: { entry: SessionEntry }[], inc: number): number[] {
  const band = sameBand(inc)
  const W = workingWeight(history[0].entry.sets)
  const out: number[] = []
  for (const h of history) {
    if (Math.abs(workingWeight(h.entry.sets) - W) > band) break
    const r = sessionReps(h.entry, inc); if (r == null) break
    out.push(r)
  }
  return out
}
```
- [ ] **Step 4: 통과 확인** — `npx vitest run src/logic/progression.test.ts` → PASS.
- [ ] **Step 5: 커밋** — feat(progression): learnCeiling·sameWeightRun

---

## Task 6: `decideProgression`

**Files:** Modify `src/logic/progression.ts`; Test `src/logic/progression.test.ts`

**Interfaces:**
- Produces: `type Decision`, `decideProgression(history, inc, goalTop, nowMs): Decision & {lowConfidence:boolean}`.
- Consumes: 위 헬퍼 + `roundToIncrement`(prescription.ts), 상수.

- [ ] **Step 1: 실패 테스트** — 분기별:
```ts
import { decideProgression } from './progression'
const sess = (date:string, weight:number, reps:number, n=3) => ({ date, entry: { sets: Array(n).fill(0).map(()=>({status:'done',weight,reps})) } } as any)
it('build: 반복수 상승 중', () => {
  const h=[sess('6-10',60,10),sess('6-07',60,9)]; expect(decideProgression(h,2.5,10,Date.now()).kind).toBe('build')
})
it('bump: 천장 부근 정체', () => {
  const h=[sess('6-10',60,12),sess('6-07',60,12)]; const d=decideProgression(h,2.5,10,Date.now())
  expect(d.kind).toBe('bump'); if(d.kind==='bump'){ expect(d.weight).toBe(62.5) }
})
it('deload decline: 반복수 하락', () => {
  const h=[sess('6-10',60,6),sess('6-07',60,9)]; const d=decideProgression(h,2.5,10,Date.now())
  expect(d.kind).toBe('deload'); if(d.kind==='deload') expect(d.reason).toBe('decline')
})
it('deload stuck: 저반복 정체(너무 무거움)', () => {
  const h=[sess('6-10',100,4),sess('6-07',100,4)]; const d=decideProgression(h,5,10,Date.now())
  expect(d.kind).toBe('deload'); if(d.kind==='deload') expect(d.reason).toBe('stuck')
})
it('<2 세션이면 build', () => {
  expect(decideProgression([sess('6-10',60,12)],2.5,10,Date.now()).kind).toBe('build')
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/logic/progression.test.ts` → FAIL.
- [ ] **Step 3: 구현** — 스펙 1.4/2.5 그대로:
```ts
import { roundToIncrement } from './prescription'
import { PROGRESSION_WINDOW, REP_TOL, STUCK_GAP, DELOAD_PCT } from './suggestionConstants'

export type Decision =
  | { kind: 'deload'; weight: number; ceiling: number; lastReps: number; reason: 'decline'|'stuck'|'returned' }
  | { kind: 'bump'; weight: number; repsReset: number; ceiling: number; lastReps: number }
  | { kind: 'build'; ceiling: number; lastReps: number | null }

export function decideProgression(history: { date: string; entry: SessionEntry }[], inc: number, goalTop: number, nowMs: number): Decision & { lowConfidence: boolean } {
  const base = workingWeight(history[0].entry.sets)
  const { ceiling, lowConfidence } = learnCeiling(history, inc, goalTop)
  const run = sameWeightRun(history, inc)
  const r0 = run[0] ?? null, r1 = run[1] ?? null
  const enough = run.length >= PROGRESSION_WINDOW
  const deloadWeight = () => { const w = roundToIncrement(base * (1 - DELOAD_PCT), inc); return Math.max(inc, Math.min(w, base - inc)) }
  if (enough && r0 != null && r1 != null && r0 < r1 - REP_TOL) {
    const gap = Math.abs(elapsedDays(history[1].date, Date.parse(history[0].date)))
    return { kind: 'deload', weight: deloadWeight(), ceiling, lastReps: r0, reason: gap > CEILING_RECENT_DAYS ? 'returned' : 'decline', lowConfidence }
  }
  if (enough && r0 != null && r1 != null && r0 <= r1 + REP_TOL && r0 <= goalTop - STUCK_GAP)
    return { kind: 'deload', weight: deloadWeight(), ceiling, lastReps: r0, reason: 'stuck', lowConfidence }
  if (enough && r0 != null && r1 != null && r0 <= r1 + REP_TOL && r0 >= ceiling - REP_TOL) {
    const w = roundToIncrement(base + inc, inc)
    const repsReset = Math.max(goalTop - 2, Math.floor(ceiling * 0.6))
    return { kind: 'bump', weight: w, repsReset, ceiling, lastReps: r0, lowConfidence }
  }
  return { kind: 'build', ceiling, lastReps: r0, lowConfidence }
}
```
- [ ] **Step 4: 통과 확인** — `npx vitest run src/logic/progression.test.ts` → PASS(기존 progression 테스트도 녹색).
- [ ] **Step 5: 커밋** — feat(progression): decideProgression(decline/stuck/bump/build)

---

## Task 7: `suggest.ts` 배선 (기록기반 판정으로 교체)

**Files:** Modify `src/logic/suggest.ts`; Test `src/logic/suggest.test.ts`

**Interfaces:**
- Consumes: `decideProgression`, `workingWeight`; `PRESCRIPTION`(suggestionConstants).
- `Suggestion` 모양 불변.

- [ ] **Step 1: 실패 테스트** — `suggest.test.ts`에 분기별 e2e + 자유=루틴 동일 + 머신 거친 증분 케이스 추가(기존 happy-path 유지). 예:
```ts
it('정체(천장)면 raised, 무게=+증분', () => {/* 60kg 12·12 2세션 루틴 → suggestNextTargets[0].raised===true, suggestedWeight===62.5 */})
it('저반복 정체면 lowered(stuck 디로드)', () => {/* 100kg 4·4, goal hypertrophy → lowered===true */})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/logic/suggest.test.ts` → FAIL.
- [ ] **Step 3: 구현** —
  1. `exerciseSessions`: 튜플에 `id` 추가, 정렬 `b.date.localeCompare(a.date) || (b.id??0)-(a.id??0)` (`out.push({date:s.date, id:s.id, entry})`).
  2. line 60 `representativeWeight(newest.entry.sets)` → `workingWeight(newest.entry.sets)`.
  3. detraining 블록(`factor<1`) 그대로 둔 뒤, `const raise = shouldRaise(...)` ~ hold(74-90)를 교체:
```ts
const goalTop = PRESCRIPTION[settings.goal].reps
const d = decideProgression(history, ex.incrementKg, goalTop, nowMs)
if (d.kind === 'deload') {
  const reason = d.reason === 'returned' ? `오랜만에 복귀했네요 → 가볍게 ${d.weight}kg부터 다시 쌓아가요.`
    : d.reason === 'stuck' ? `이 무게가 아직 버거워 보여요(${d.lastReps}회) → ${d.weight}kg로 살짝 낮춰 반복수부터 쌓아요.`
    : `이 무게에서 반복수가 줄고 있어요 → 약 10% 낮춰(${d.weight}kg) 폼을 다지고 다시 올려요.`
  return { ...blank, suggestedWeight: d.weight, lowered: true, basis: 'progression', lowConfidence: d.lowConfidence, lastSets, lastTargetWeight, reason }
}
if (d.kind === 'bump') {
  return { ...blank, suggestedWeight: d.weight, raised: true, targetReps: d.repsReset, basis: 'progression', lowConfidence: d.lowConfidence, lastSets, lastTargetWeight,
    reason: `${base}kg에서 ${d.lastReps}회로 정체됐어요(당신의 증량 기준 ${d.ceiling}회) → ${ex.incrementKg}kg 올려요. 모든 세트가 이 횟수를 넘으면 또 올려드릴게요.${oneRmSuffix(ex, allSessions, settings)}` }
}
return { ...blank, suggestedWeight: base, raised: false, lowered: false, targetReps: d.ceiling, basis: 'progression', lowConfidence: d.lowConfidence, lastSets, lastTargetWeight,
  reason: d.lastReps == null ? `이 무게 기록이 더 쌓이면 정확해져요 — 우선 반복수를 늘려봐요(목표 ${d.ceiling}회).`
    : `아직 증량 기준(${d.ceiling}회)엔 못 미쳤어요 → 무게는 그대로, 반복수를 더 늘려봐요.` }
```
  4. `shouldRaise` import 제거(suggest.ts에서만). `base`는 line 60에서 이미 계산됨을 확인.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/logic/suggest.test.ts src/logic/startSuggestions.test.ts` → PASS. 전체 `npx vitest run`도 녹색.
- [ ] **Step 5: 커밋** — feat(progression): suggest.ts를 기록기반 decideProgression으로 배선

---

## Task 8: 무게추천 OFF 게이트

**Files:** Modify `src/screens/Workout.tsx` (startRoutine, ~336-339); Test `src/screens/Workout.test.tsx`

**Interfaces:** Consumes `settings.suggestWeight`.

- [ ] **Step 1: 실패 테스트** — `Workout.test.tsx`: suggestWeight=false인 설정으로 루틴 시작 시 StartSuggestModal(예: "이대로 시작"/제안 텍스트)이 **안 뜨고** 바로 진행되는지.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/screens/Workout.test.tsx` → FAIL.
- [ ] **Step 3: 구현** — `startRoutine` 내 `const rows = buildStartSuggestions(...)` 를 `const rows = settings.suggestWeight === false ? [] : buildStartSuggestions(...)`로. (rows 빈 배열이면 기존 로직이 모달 없이 commitStart.)
- [ ] **Step 4: 통과 확인** — `npx vitest run src/screens/Workout.test.tsx` → PASS.
- [ ] **Step 5: 커밋** — feat(settings): 무게추천 OFF면 시작 제안 모달 미표시

---

## Task 9: 설정 토글 (무게추천·체성분)

**Files:** Modify `src/screens/Settings.tsx` (`section==='personal'`); Test `src/screens/Settings.test.tsx`

**Interfaces:** Consumes/saves `suggestWeight`, `bodyLogEnabled`, `bodyLogFields`.

- [ ] **Step 1: 실패 테스트** — Settings personal 화면에 "무게 추천 받기" 토글이 있고 누르면 `saveSettings`가 `suggestWeight:false`로 호출되는지(mock).
- [ ] **Step 2: 실패 확인** — `npx vitest run src/screens/Settings.test.tsx` → FAIL.
- [ ] **Step 3: 구현** — `menu-group` 안에 토글 행 2개 추가(기존 `menurow`/`seg` 패턴 재사용): ① 🏋️ 무게 추천 받기(on/off, 즉시 저장) ② 📊 운동 시작 시 체성분 입력(on/off) + 켜졌을 때 필드 칩(몸무게/골격근량/체지방 다중선택, `bodyLogFields` 저장). 미정의는 ON/3개로 표시.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/screens/Settings.test.tsx` → PASS.
- [ ] **Step 5: 커밋** — feat(settings): 무게추천·체성분 토글 UI

---

## Task 10: 첫 실행 "초기 설정" 카드

**Files:** Modify `src/screens/Guide.tsx`; Test `src/screens/Guide.test.tsx`

**Interfaces:** Consumes `getSettings/saveSettings`.

- [ ] **Step 1: 실패 테스트** — Guide 첫 화면 상단에 "초기 설정" 영역(무게추천·체성분 토글)이 렌더되는지.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/screens/Guide.test.tsx` → FAIL.
- [ ] **Step 3: 구현** — Guide 상단(설명 위)에 작은 카드: 무게 추천 받기 토글 + 운동 시작 시 체성분 입력 토글(+필드). 토글 시 즉시 `saveSettings`. 기존 닫기/체험 흐름 유지. 안내 1줄("나중에 설정에서 바꿀 수 있어요").
- [ ] **Step 4: 통과 확인** — `npx vitest run src/screens/Guide.test.tsx` → PASS.
- [ ] **Step 5: 커밋** — feat(onboarding): 첫 실행 초기 설정 카드

---

## Task 11: 운동시작 체성분 입력 시트

**Files:** Create `src/components/BodyCompPrompt.tsx`; Modify `src/screens/Workout.tsx`; Test `src/components/BodyCompPrompt.test.tsx`

**Interfaces:**
- Produces: `<BodyCompPrompt fields={BodyField[]} onSave={(m:{weightKg?,skeletalMuscleKg?,bodyFatPct?})=>void} onSkip={()=>void} />`.
- Consumes: `addBodyMetric`, `getSettings/saveSettings`(미러).

- [ ] **Step 1: 실패 테스트** — `BodyCompPrompt.test.tsx`: fields=['weight']면 몸무게 입력만 보이고, 값 없이 "건너뛰기"하면 onSkip, 하나만 입력 후 저장하면 onSave에 그 필드만.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/components/BodyCompPrompt.test.tsx` → FAIL.
- [ ] **Step 3: 구현(컴포넌트)** — `BodyLog`의 NumberField 폼을 시트(`sheet-backdrop`/`sheet`)로 축약, fields에 든 항목만. "저장"/"건너뛰기". 부분 입력 허용(>0인 것만 전달).
- [ ] **Step 4: 구현(배선)** — Workout.tsx: `startedAt`이 null→설정될 때(work 첫 담김) `bodyLogEnabled`면 시트 1회 표시(상태 `bodyPrompt:boolean`, 세션당 1회 가드). onSave: `addBodyMetric({date:now, ...})` + 몸무게/골격근 시 Settings 미러(BodyLog.tsx:24-27 동일). onSkip/onSave 후 닫음. **시트는 `startedAt` 세팅을 막지 않음**(타이머 정확도) — 시트는 비차단 오버레이로, 시작은 정상 진행.
- [ ] **Step 5: 통과 확인** — `npx vitest run src/components/BodyCompPrompt.test.tsx src/screens/Workout.test.tsx` → PASS.
- [ ] **Step 6: 커밋** — feat(body): 운동 시작 시 체성분 입력 시트

---

## Task 12: 휴식 타이머 상단 고정

**Files:** Modify `src/screens/Workout.tsx` (~753) 또는 `src/components/RestTimerBar.tsx`; Test `src/screens/Workout.test.tsx`(스모크)

- [ ] **Step 1: 구현** — `{timer.running && <RestTimerBar .../>}` 를 sticky 래퍼로:
```tsx
{timer.running && (
  <div style={{ position: 'sticky', top: 0, zIndex: 30, marginBottom: 14 }}>
    <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total} onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
  </div>
)}
```
RestTimerBar 내부 `marginBottom` 중복 제거(래퍼로 이동). z-index 탭바(40)·모달(50) 아래 확인.
- [ ] **Step 2: 확인** — `npx vitest run src/screens/Workout.test.tsx` 녹색 유지. (시각 고정은 수동 확인: 스크롤 시 상단 유지.)
- [ ] **Step 3: 커밋** — feat(workout): 휴식 타이머 상단 sticky 고정

---

## Task 13: 기록 메모/수정 UI 재설계

**Files:** Modify `src/screens/History.tsx` (`SessionEditor`); Test `src/screens/History.test.tsx`

**Interfaces:** Reuse `CompletedSetRow`, `ExerciseMemo`. Save via `updateSession(id, {entries, note})`(불변).

- [ ] **Step 1: 실패/회귀 테스트** — `History.test.tsx`: ✎ 진입 후 (a) 세트 무게 수정→저장이 `updateSession` 호출, (b) 운동 메모 추가→저장에 note 포함, (c) 전체 메모 수정 저장. 기존 저장 의도 유지.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/screens/History.test.tsx` → FAIL(새 UI 미구현).
- [ ] **Step 3: 구현** — `SessionEditor`의 수작업 NumberField 행들을 `CompletedSetRow`(인라인 무게·횟수, weighted 판정 위해 exercise equipment 필요 → exById 전달)와 `ExerciseMemo`(운동별 note)로 교체. 전체 메모는 기존 textarea 유지. 드롭/스킵 세트는 CompletedSetRow가 표시만(수정 불가) 그대로. 저장 버튼 동작 동일. 운동화면과 같은 시각 스타일.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/screens/History.test.tsx` → PASS.
- [ ] **Step 5: 커밋** — feat(history): 기록 수정 UI를 운동화면 컴포넌트로 재설계

---

## Task 14: 내보내기/붙여넣기 새 필드 왕복 테스트

**Files:** Modify `src/repo.test.ts`

- [ ] **Step 1: 테스트 추가** — 새 Settings 필드(suggestWeight:false, bodyLogEnabled:true, bodyLogFields:['weight','fat'])와 bodyMetrics를 채운 뒤 `exportAllJson()` → `importAll(parseBackup(json))` 왕복 후 값 보존 확인.
- [ ] **Step 2: 실행** — `npx vitest run src/repo.test.ts` → PASS(이미 통과 구조; 신규 케이스로 보강).
- [ ] **Step 3: 커밋** — test(backup): 새 설정·체성분 필드 왕복 보존 테스트

---

## Task 15: 전체 회귀 + 정리

- [ ] **Step 1:** `npx vitest run` → 전부 PASS(239+신규).
- [ ] **Step 2:** `npx tsc -b` 0 errors, `npm run lint` 통과.
- [ ] **Step 3:** 사용하지 않게 된 import(suggest.ts의 shouldRaise 등) 정리. (progression.ts의 shouldRaise/metTarget는 테스트 의존이라 유지.)
- [ ] **Step 4: 커밋** — chore: 회귀 통과 + import 정리

---

## 검증 단계 (구현 후, 별도)
5-에이전트 채점(트레이너 3 + 디자이너 1 + 개발자 1), 트레이너는 점진 로직 유용성·설계 정확성 최우선. 80점 미만이면 지적 반영 후 재채점. (설계 문서 "검증" 절 참조.)

## Self-Review 메모
- 스펙 7항목 → Task 1~14 매핑(6번 공유는 보류로 태스크 없음, 의도적). 증량폭=Task2, 점진=Task3~7, 토글=Task1/8/9/10, 체성분=Task1/9/10/11, 타이머=Task12, 메모=Task13, 내보내기=Task14.
- 타입 일관성: `incrementFor`/`workingWeight`/`sessionReps`/`learnCeiling`/`sameWeightRun`/`decideProgression`/`Decision` 시그니처 태스크 간 일치.
- 플레이스홀더 없음(코드 스텝에 실제 코드 포함). UI 태스크는 기존 컴포넌트 재사용으로 구체화.
