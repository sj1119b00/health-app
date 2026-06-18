# 진행 중 운동 이어하기 + 세트별 목표 무게·횟수 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동을 시작하면 체크마다 자동 저장되어 나가도 사라지지 않고(홈에서 이어하기), 루틴에 세트별 무게·횟수를 정할 수 있게 한다. 기록 삭제는 회귀 테스트로 보강한다.

**Architecture:** 진행상태 localStorage 헬퍼를 `lib/activeWorkout.ts`로 추출해 홈·운동 화면이 공유한다. 뒤로가기/나가기에서 삭제를 제거하고, 삭제는 홈의 "삭제 후 새로 시작" 모달로만. 루틴 데이터 모델에 선택적 `setTargets`를 더해(마이그레이션 없음) 세트별 목표를 저장하고, 운동 시작 시 각 세트에 미리 채운다.

**Tech Stack:** React 18, TypeScript, Vite, Dexie(IndexedDB), react-router-dom, Vitest + @testing-library/react.

## Global Constraints

- 기존 테스트(`npm test`)는 전부 통과 유지 — 하위호환 검증 기준.
- `setTargets`는 선택 필드. 기존 루틴/백업/DB는 마이그레이션 없이 그대로 동작해야 한다.
- `Session.tsx`(데모, 키 `health:activeSession`)는 손대지 않는다.
- 진행상태 키는 `health:freeWorkout` 하나로 유지(홈·운동 공유).
- **커밋은 이 저장소 규칙상 사용자 요청 시에만.** 계획의 커밋 단계는 모아서 사용자 승인 후 실행한다(작업 중 자동 커밋 금지).
- 테스트에서 코치마크는 `localStorage.setItem('health:tour:<tourId>','1')`로 끈다.

---

### Task 1: 진행상태 공유 모듈 `lib/activeWorkout.ts`

**Files:**
- Create: `src/lib/activeWorkout.ts`
- Create: `src/lib/activeWorkout.test.ts`

**Interfaces:**
- Produces:
  - `interface SetTarget { weight: number; reps: number }` (재export, 원본은 types.ts Task 3 — 여기선 인라인 구조만 사용)
  - `interface ActiveWorkEntry { exerciseId: number; targetWeight: number; targetReps: number; restSeconds: number; setTargets?: { weight: number; reps: number }[]; sets: (SetRecord | null)[] }`
  - `interface ActiveWorkout { routineId: number; routineName: string; work: ActiveWorkEntry[]; restEndsAt: number | null }`
  - `loadActiveWorkout(): ActiveWorkout | null`
  - `saveActiveWorkout(s: ActiveWorkout): void`
  - `clearActiveWorkout(): void`
  - `activeWorkoutSummary(a: ActiveWorkout): { title: string; doneSets: number; totalSets: number }`

- [ ] **Step 1: 실패 테스트 작성** — `src/lib/activeWorkout.test.ts`

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import {
  loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, activeWorkoutSummary,
  type ActiveWorkout,
} from './activeWorkout'

const sample: ActiveWorkout = {
  routineId: 0, routineName: '가슴 루틴', restEndsAt: null,
  work: [{
    exerciseId: 1, targetWeight: 60, targetReps: 10, restSeconds: 90,
    sets: [{ status: 'done', weight: 60, reps: 10 }, null, null],
  }],
}

beforeEach(() => localStorage.clear())

describe('activeWorkout', () => {
  it('저장·복원·삭제가 health:freeWorkout 키로 동작한다', () => {
    expect(loadActiveWorkout()).toBeNull()
    saveActiveWorkout(sample)
    expect(localStorage.getItem('health:freeWorkout')).not.toBeNull()
    expect(loadActiveWorkout()).toEqual(sample)
    clearActiveWorkout()
    expect(loadActiveWorkout()).toBeNull()
  })

  it('요약은 제목·완료세트·전체세트를 계산한다', () => {
    const s = activeWorkoutSummary(sample)
    expect(s).toEqual({ title: '가슴 루틴', doneSets: 1, totalSets: 3 })
  })

  it('routineName이 비면 제목은 "자유 운동"', () => {
    expect(activeWorkoutSummary({ ...sample, routineName: '' }).title).toBe('자유 운동')
  })

  it('깨진 JSON이면 null', () => {
    localStorage.setItem('health:freeWorkout', '{bad')
    expect(loadActiveWorkout()).toBeNull()
  })
})
```

- [ ] **Step 2: 실패 확인** — `npm test -- activeWorkout` → FAIL(모듈 없음)

- [ ] **Step 3: 구현** — `src/lib/activeWorkout.ts`

```ts
import type { SetRecord } from '../types'

export interface ActiveWorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  restSeconds: number
  setTargets?: { weight: number; reps: number }[]
  sets: (SetRecord | null)[]
}

export interface ActiveWorkout {
  routineId: number
  routineName: string
  work: ActiveWorkEntry[]
  restEndsAt: number | null
}

const KEY = 'health:freeWorkout'

export function loadActiveWorkout(): ActiveWorkout | null {
  try {
    const v = localStorage.getItem(KEY)
    return v ? (JSON.parse(v) as ActiveWorkout) : null
  } catch { return null }
}

export function saveActiveWorkout(s: ActiveWorkout): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* 용량 초과 등 무시 */ }
}

export function clearActiveWorkout(): void {
  try { localStorage.removeItem(KEY) } catch { /* 무시 */ }
}

export function activeWorkoutSummary(a: ActiveWorkout): { title: string; doneSets: number; totalSets: number } {
  let doneSets = 0
  let totalSets = 0
  for (const e of a.work) {
    totalSets += e.sets.length
    doneSets += e.sets.filter((s) => s != null).length
  }
  return { title: a.routineName || '자유 운동', doneSets, totalSets }
}
```

- [ ] **Step 4: 통과 확인** — `npm test -- activeWorkout` → PASS

---

### Task 2: 운동 화면이 공유 모듈 사용 + 나가도 유지 (`Workout.tsx`)

**Files:**
- Modify: `src/screens/Workout.tsx` (로컬 `ACTIVE_KEY`/`loadActive`/`saveActive`/`clearActive`/`ActiveState` 제거, 공유 모듈로 교체; `quit`/뒤로가기/하단 버튼에서 삭제 제거)
- Modify: `src/screens/Workout.test.tsx` (나가도 유지 테스트 추가)

**Interfaces:**
- Consumes: Task 1의 `loadActiveWorkout/saveActiveWorkout/clearActiveWorkout/ActiveWorkEntry/ActiveWorkout`.
- Produces: 동작 변경(뒤로가기·나가기는 진행상태 보존, `finish`만 삭제).

- [ ] **Step 1: 실패 테스트 추가** — `Workout.test.tsx`의 describe 안에

```ts
  it('세트를 기록하고 나가기를 눌러도 진행상태가 남고, 다시 들어오면 이어진다', async () => {
    const { unmount } = renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('나중에 이어하기'))
    expect(localStorage.getItem('health:freeWorkout')).not.toBeNull()
    unmount(); cleanup()
    renderWorkout()
    expect(await screen.findByText('벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
  })
```

- [ ] **Step 2: 실패 확인** — `npm test -- Workout` → FAIL(버튼명 "나중에 이어하기" 없음 / 나가면 삭제됨)

- [ ] **Step 3: 구현**

(a) import 교체 — 파일 상단의 로컬 진행상태 블록(현재 36~43행: `ACTIVE_KEY`, `ActiveState`, `loadActive`, `saveActive`, `clearActive`)을 삭제하고 import에 추가:

```ts
import {
  loadActiveWorkout, saveActiveWorkout, clearActiveWorkout,
  type ActiveWorkEntry,
} from '../lib/activeWorkout'
```

(b) 로컬 `WorkEntry` 인터페이스를 `ActiveWorkEntry`로 대체 — 파일 내 `WorkEntry`를 모두 `ActiveWorkEntry`로 바꾸거나, `type WorkEntry = ActiveWorkEntry`로 별칭. (별칭 권장: 본문 수정 최소화)

```ts
type WorkEntry = ActiveWorkEntry
```

(c) 진행상태 effect의 호출명 교체:

```ts
  // 진행 상태 저장 (세트 체크 등 work 변경 시마다 즉시 저장)
  useEffect(() => {
    if (!ready) return
    if (work.length === 0 && routineId === FREE_ROUTINE_ID) { clearActiveWorkout(); return }
    saveActiveWorkout({ routineId, routineName, work, restEndsAt: timer.endsAt })
  }, [ready, routineId, routineName, work, timer.endsAt])
```

마운트 시 복원의 `loadActive()` → `loadActiveWorkout()`.

(d) **나가도 유지** — `quit()`를 보존 이동으로 교체:

```ts
  // 뒤로/나가기는 진행상태를 지우지 않는다. 홈으로만 이동(나중에 이어하기).
  function leave() {
    navigate('/')
  }
```

- 상단 뒤로가기 버튼 `onClick={quit}` → `onClick={leave}`.
- 하단 버튼 문구·동작 변경: `<button className="ghost block" onClick={quit}>저장하지 않고 나가기</button>` → `<button className="ghost block" onClick={leave}>나중에 이어하기</button>`.
- `finish()`의 0세트 분기 안 `clearActive()` → `clearActiveWorkout()`, 정상 종료 끝의 `clearActive()` → `clearActiveWorkout()`.
- 기존 `quit` 함수 정의는 삭제(사용처 없음).

- [ ] **Step 4: 통과 확인** — `npm test -- Workout` → 신규 포함 전부 PASS

---

### Task 3: 데이터 모델 + 루틴 편집 세트별 토글 (`types.ts`, `RoutineEdit.tsx`)

**Files:**
- Modify: `src/types.ts` (`SetTarget`, `RoutineExercise.setTargets?`)
- Modify: `src/screens/RoutineEdit.tsx` (토글 UI + 세트별 입력 + 저장 동기화)
- Modify: `src/screens/RoutineEdit.test.tsx` (세트별 저장 테스트)

**Interfaces:**
- Produces: `RoutineExercise.setTargets?: SetTarget[]`. 저장 시 `setTargets` 있으면 `targetSets=length`, `targetWeight/targetReps=setTargets[0]`.

- [ ] **Step 1: 실패 테스트 추가** — `RoutineEdit.test.tsx`. 먼저 헬퍼 라우터에 저장 후 DB 확인용. describe 안에:

```ts
  it('세트별로 다르게: 세트마다 무게·횟수를 저장한다', async () => {
    renderNew()
    fireEvent.change(screen.getByPlaceholderText('예: 가슴'), { target: { value: '가슴' } })
    await addByName('벤치프레스')
    fireEvent.click(screen.getByText('세트별로 다르게'))     // 토글 ON (기본 3세트)
    const weights = screen.getAllByLabelText(/세트 무게$/)    // 1~3세트 무게
    expect(weights).toHaveLength(3)
    fireEvent.change(screen.getByLabelText('1세트 무게'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('1세트 횟수'), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText('3세트 무게'), { target: { value: '70' } })
    fireEvent.click(screen.getByText('저장'))
    await waitFor(async () => expect(await db.routines.count()).toBe(1))
    const r = (await db.routines.toArray())[0]
    const re = r.exercises[0]
    expect(re.setTargets).toEqual([
      { weight: 40, reps: 15 }, { weight: 60, reps: 10 }, { weight: 70, reps: 10 },
    ])
    expect(re.targetSets).toBe(3)        // 동기화
    expect(re.targetWeight).toBe(40)     // 대표 = 1세트
  })
```

(주의: 새 운동 기본값은 `{ targetWeight: 0, targetReps: 10, targetSets: 3 }`. 벤치프레스는 프리웨이트라 무게칸 있음. 토글 ON 시 기본 무게 0이 펼쳐지므로, 위 테스트는 1·3세트만 바꾸고 2세트 무게는 따로 60으로 맞춰야 한다. → 테스트를 정확히: 토글 직후 모든 무게 0이므로 2세트 무게도 60으로 set. 아래로 수정)

```ts
    fireEvent.change(screen.getByLabelText('2세트 무게'), { target: { value: '60' } })
```
(위 2세트 줄을 1세트/3세트 변경 사이에 추가. 기대값의 2세트 reps는 기본 10 유지.)

- [ ] **Step 2: 실패 확인** — `npm test -- RoutineEdit` → FAIL(토글 버튼 없음)

- [ ] **Step 3a: 타입** — `src/types.ts` `RoutineExercise` 위에/안에 추가:

```ts
export interface SetTarget { weight: number; reps: number }

export interface RoutineExercise {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
  /** 있으면 세트별 목표가 우선. 저장 시 targetSets=length, targetWeight/Reps=setTargets[0]로 동기화. */
  setTargets?: SetTarget[]
}
```

- [ ] **Step 3b: RoutineEdit 로직** — import에 `type SetTarget` 추가(`from '../types'`). 핸들러 추가:

```ts
  function toggleSetTargets(idx: number, on: boolean) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (on) {
        const st: SetTarget[] = Array.from({ length: Math.max(1, re.targetSets) },
          () => ({ weight: re.targetWeight, reps: re.targetReps }))
        list[idx] = { ...re, setTargets: st }
      } else {
        const first = re.setTargets?.[0]
        list[idx] = {
          ...re,
          targetWeight: first?.weight ?? re.targetWeight,
          targetReps: first?.reps ?? re.targetReps,
          targetSets: re.setTargets?.length ?? re.targetSets,
          setTargets: undefined,
        }
      }
      return { ...r, exercises: list }
    })
  }

  function setSetCount(idx: number, n: number) {
    const count = Math.max(1, n)
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (re.setTargets) {
        const cur = re.setTargets
        const last = cur[cur.length - 1] ?? { weight: re.targetWeight, reps: re.targetReps }
        const next = Array.from({ length: count }, (_, i) => cur[i] ?? { ...last })
        list[idx] = { ...re, setTargets: next, targetSets: count }
      } else {
        list[idx] = { ...re, targetSets: count }
      }
      return { ...r, exercises: list }
    })
  }

  function setPerSet(idx: number, si: number, patch: Partial<SetTarget>) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (!re.setTargets) return r
      const st = re.setTargets.slice()
      st[si] = { ...st[si], ...patch }
      list[idx] = { ...re, setTargets: st }
      return { ...r, exercises: list }
    })
  }
```

기존 세트 스테퍼는 `setSetCount(idx, n)`을 쓰도록 교체:
```tsx
                <div className="field" style={{ gap: 4 }}><span>세트</span>
                  <Stepper value={re.targetSets} ariaLabel="세트"
                    onChange={(n) => setSetCount(idx, n)} />
                </div>
```

`save()`에서 동기화 적용 — `saveRoutine` 호출 전에:
```ts
    const normalized = routine.exercises.map((re) =>
      re.setTargets && re.setTargets.length > 0
        ? { ...re, targetSets: re.setTargets.length, targetWeight: re.setTargets[0].weight, targetReps: re.setTargets[0].reps }
        : re)
    await saveRoutine({ ...routine, order, exercises: normalized })
```

- [ ] **Step 3c: RoutineEdit UI** — 운동 카드의 무게/횟수/세트 행(현재 205~220행 `<div className="row">…</div>`)을 다음으로 교체:

```tsx
              {re.setTargets ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {re.setTargets.map((st, si) => (
                    <div className="row" key={si} style={{ alignItems: 'flex-end', gap: 8 }}>
                      <span className="small-muted" style={{ width: 40, flex: '0 0 auto', fontWeight: 600 }}>{si + 1}세트</span>
                      {!bodyweight && (
                        <div className="field" style={{ gap: 4 }}><span>무게(kg)</span>
                          <Stepper decimal step={2.5} value={st.weight} ariaLabel={`${si + 1}세트 무게`}
                            onChange={(n) => setPerSet(idx, si, { weight: n })} />
                        </div>
                      )}
                      <div className="field" style={{ gap: 4 }}><span>횟수</span>
                        <Stepper value={st.reps} ariaLabel={`${si + 1}세트 횟수`}
                          onChange={(n) => setPerSet(idx, si, { reps: n })} />
                      </div>
                    </div>
                  ))}
                  <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                    <div className="field" style={{ gap: 4 }}><span>세트</span>
                      <Stepper value={re.targetSets} ariaLabel="세트"
                        onChange={(n) => setSetCount(idx, n)} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                  {!bodyweight && (
                    <div className="field" style={{ gap: 4 }}><span>무게(kg)</span>
                      <Stepper decimal step={2.5} value={re.targetWeight} ariaLabel="무게(kg)"
                        onChange={(n) => updateExercise(idx, { targetWeight: n })} />
                    </div>
                  )}
                  <div className="field" style={{ gap: 4 }}><span>횟수</span>
                    <Stepper value={re.targetReps} ariaLabel="횟수"
                      onChange={(n) => updateExercise(idx, { targetReps: n })} />
                  </div>
                  <div className="field" style={{ gap: 4 }}><span>세트</span>
                    <Stepper value={re.targetSets} ariaLabel="세트"
                      onChange={(n) => setSetCount(idx, n)} />
                  </div>
                </div>
              )}
              <div className="between" style={{ marginTop: 9, alignItems: 'center' }}>
                <button type="button" className="ghost"
                  style={{ minHeight: 0, padding: '2px 4px', color: 'var(--accent)', fontSize: 11, fontWeight: 700 }}
                  onClick={() => toggleSetTargets(idx, !re.setTargets)}>
                  {re.setTargets ? '세트 공통으로' : '세트별로 다르게'}
                </button>
                <button className="ghost" onClick={() => removeExercise(idx)}
                  style={{ minHeight: 0, padding: '2px 4px', color: 'var(--amber)', fontSize: 11, fontWeight: 600 }}>
                  삭제
                </button>
              </div>
```

(이때 기존의 단독 "삭제" 블록 `<div style={{ textAlign: 'right', marginTop: 9 }}>…삭제…</div>`는 위 between 행에 합쳤으므로 제거.)

- [ ] **Step 4: 통과 확인** — `npm test -- RoutineEdit` → 신규 포함 PASS

---

### Task 4: 운동 시작 시 세트별 목표 미리채움 (`Workout.tsx`)

**Files:**
- Modify: `src/screens/Workout.tsx` (`buildEntriesFrom`, 활성 화면 `SetRow` 기본값, 헤더 표기)
- Modify: `src/screens/Workout.test.tsx` (세트별 시작 테스트)

**Interfaces:**
- Consumes: `RoutineExercise.setTargets`(Task 3), `ActiveWorkEntry.setTargets`(Task 1).

- [ ] **Step 1: 실패 테스트 추가** — `Workout.test.tsx` describe 안에

```ts
  it('세트별 목표 루틴을 시작하면 각 세트가 설정값으로 미리 채워진다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '세트별 루틴', order: 0,
      exercises: [{
        exerciseId: bench.id!, targetWeight: 40, targetReps: 15, targetSets: 3, restSeconds: 90,
        setTargets: [{ weight: 40, reps: 15 }, { weight: 60, reps: 10 }, { weight: 70, reps: 8 }],
      }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('세트별 루틴', { selector: '.rr-name' }))
    await screen.findByText('벤치프레스', { selector: '.title-lg' })
    const weights = screen.getAllByLabelText('무게') as HTMLInputElement[]
    expect(weights.map((w) => w.value)).toEqual(['40', '60', '70'])
    const reps = screen.getAllByLabelText('횟수') as HTMLInputElement[]
    expect(reps.map((r) => r.value)).toEqual(['15', '10', '8'])
  })
```

- [ ] **Step 2: 실패 확인** — `npm test -- Workout` → FAIL(모든 세트가 40/15로 채워지거나 다름)

- [ ] **Step 3: 구현**

(a) `buildEntriesFrom` 교체:

```ts
  function buildEntriesFrom(r: Routine, perf: Record<number, { weight: number; reps: number }>): WorkEntry[] {
    return r.exercises.map((re) => {
      if (re.setTargets && re.setTargets.length > 0) {
        return {
          exerciseId: re.exerciseId,
          targetWeight: re.setTargets[0].weight,
          targetReps: re.setTargets[0].reps,
          restSeconds: re.restSeconds,
          setTargets: re.setTargets,
          sets: Array(re.setTargets.length).fill(null),
        }
      }
      return {
        exerciseId: re.exerciseId,
        targetWeight: perf[re.exerciseId]?.weight ?? re.targetWeight,
        targetReps: re.targetReps,
        restSeconds: re.restSeconds,
        sets: Array(re.targetSets).fill(null),
      }
    })
  }
```

(b) 활성 화면 세트 루프 — 각 세트 기본값을 `setTargets[si]` 우선으로. 현재 `e.sets.map((set, si) => { const dW = prevW; const dR = prevR; … })` 부분을:

```tsx
                {e.sets.map((set, si) => {
                  const dW = e.setTargets ? e.setTargets[si]?.weight ?? prevW : prevW
                  const dR = e.setTargets ? e.setTargets[si]?.reps ?? prevR : prevR
                  if (set && set.status !== 'skipped') { prevW = set.weight; prevR = set.reps }
                  return (
                    <SetRow key={set ? `done-${si}` : `${si}-${dW}-${dR}`} index={si} set={set} weighted={weighted}
                      defaultWeight={dW} defaultReps={dR}
                      onRecord={(w, r) => record(ei, si, w, r)}
                      onUndo={() => setSet(ei, si, null, false)}
                      onRemove={e.sets.length > 1 ? () => removeSet(ei, si) : undefined} />
                  )
                })}
```

(c) 헤더 목표 줄 — `setTargets`가 있으면 "세트별 목표"로:

```tsx
        const targetLine = e.setTargets
          ? `세트별 목표 · ${e.sets.length}세트`
          : weighted
            ? `목표 ${e.targetWeight}kg · ${e.targetReps}회 × ${e.sets.length}세트`
            : `맨몸 · ${e.targetReps}회 × ${e.sets.length}세트`
```

- [ ] **Step 4: 통과 확인** — `npm test -- Workout` → PASS

---

### Task 5: 세트별 목표 운동은 시작 무게 제안에서 제외 (`startSuggestions.ts`)

**Files:**
- Modify: `src/logic/startSuggestions.ts`
- Modify: `src/logic/startSuggestions.test.ts`

**Interfaces:**
- Consumes: `RoutineExercise.setTargets`.

- [ ] **Step 1: 실패 테스트 추가** — `startSuggestions.test.ts`. 기존 테스트 패턴에 맞춰, 제안이 뜰 상황을 만든 뒤 그 운동에 `setTargets`를 주면 행에서 빠지는지 확인.

```ts
  it('setTargets가 있는 운동은 제안 행에서 제외된다', () => {
    // (이 파일 기존 테스트에서 raised가 나오는 routine/sessions 구성을 재사용)
    const base = buildStartSuggestions(routine, sessions, exById, settings, now, lastPerf)
    expect(base.some((r) => r.exerciseId === targetExId)).toBe(true) // 원래는 뜸
    const withPerSet = {
      ...routine,
      exercises: routine.exercises.map((re) =>
        re.exerciseId === targetExId
          ? { ...re, setTargets: [{ weight: re.targetWeight, reps: re.targetReps }] }
          : re),
    }
    const after = buildStartSuggestions(withPerSet, sessions, exById, settings, now, lastPerf)
    expect(after.some((r) => r.exerciseId === targetExId)).toBe(false)
  })
```

(구현 시 기존 파일의 변수명에 맞춰 `routine/sessions/exById/settings/now/lastPerf/targetExId`를 실제 픽스처로 채운다. 기존 테스트에 raised 케이스가 없으면, 직전 세션에서 목표를 모두 달성한 간단 픽스처 1개를 추가한다.)

- [ ] **Step 2: 실패 확인** — `npm test -- startSuggestions` → FAIL

- [ ] **Step 3: 구현** — `routine.exercises.forEach` 콜백 맨 앞에 가드 추가:

```ts
  routine.exercises.forEach((re, i) => {
    if (re.setTargets && re.setTargets.length > 0) return // 세트별 직접 설정 → 자동 제안 제외
    const s = sugg[i]
    if (!s || !(s.raised || s.lowered)) return
    // …기존 로직 그대로…
  })
```

- [ ] **Step 4: 통과 확인** — `npm test -- startSuggestions` → PASS

---

### Task 6: 홈 진행 중 카드 + 운동 시작 가드 모달 (`Home.tsx`)

**Files:**
- Modify: `src/screens/Home.tsx`
- Create: `src/screens/Home.test.tsx`

**Interfaces:**
- Consumes: Task 1 `loadActiveWorkout/clearActiveWorkout/activeWorkoutSummary/ActiveWorkout`.

- [ ] **Step 1: 실패 테스트 작성** — `src/screens/Home.test.tsx`

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Home from './Home'

const ACTIVE = JSON.stringify({
  routineId: 0, routineName: '가슴 루틴', restEndsAt: null,
  work: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, restSeconds: 90,
    sets: [{ status: 'done', weight: 60, reps: 10 }, null, null] }],
})

beforeEach(async () => {
  cleanup(); localStorage.clear()
  localStorage.setItem('health:tour:home', '1') // 코치마크 끄기
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/workout" element={<div>운동화면</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Home 진행 중 운동', () => {
  it('진행 중인 운동이 없으면 카드가 없다', async () => {
    renderHome()
    expect(screen.queryByText('진행 중인 운동')).not.toBeInTheDocument()
  })

  it('진행 중이면 카드가 뜨고 요약을 보여준다', async () => {
    localStorage.setItem('health:freeWorkout', ACTIVE)
    renderHome()
    expect(await screen.findByText('진행 중인 운동')).toBeInTheDocument()
    expect(screen.getByText(/가슴 루틴 · 1\/3 세트/)).toBeInTheDocument()
  })

  it('진행 중일 때 운동 시작을 누르면 2지선다 모달이 뜬다', async () => {
    localStorage.setItem('health:freeWorkout', ACTIVE)
    renderHome()
    fireEvent.click(screen.getByText('운동 시작'))
    expect(await screen.findByText('진행 중인 운동이 있습니다')).toBeInTheDocument()
    expect(screen.getByText('이어하기')).toBeInTheDocument()
    expect(screen.getByText('진행 중 운동 삭제 후 새로 시작')).toBeInTheDocument()
  })

  it('삭제 후 새로 시작을 누르면 진행상태가 지워진다', async () => {
    localStorage.setItem('health:freeWorkout', ACTIVE)
    renderHome()
    fireEvent.click(screen.getByText('운동 시작'))
    fireEvent.click(await screen.findByText('진행 중 운동 삭제 후 새로 시작'))
    expect(localStorage.getItem('health:freeWorkout')).toBeNull()
  })
})
```

- [ ] **Step 2: 실패 확인** — `npm test -- Home` → FAIL

- [ ] **Step 3: 구현** — `Home.tsx`

(a) import 추가:
```ts
import { loadActiveWorkout, clearActiveWorkout, activeWorkoutSummary, type ActiveWorkout } from '../lib/activeWorkout'
```

(b) 컴포넌트 상단 상태:
```ts
  const [active] = useState<ActiveWorkout | null>(() => loadActiveWorkout())
  const hasActive = !!active && active.work.length > 0
  const [resumeTo, setResumeTo] = useState<string | null>(null)

  function startGuarded(to: string) {
    if (hasActive) setResumeTo(to)
    else navigate(to)
  }
```

(c) "운동 시작" 큰 버튼 onClick: `() => navigate('/workout')` → `() => startGuarded('/workout')`.
"내 루틴" 행 onClick: `() => navigate(\`/workout?routine=${r.id}\`)` → `() => startGuarded(\`/workout?routine=${r.id}\`)`.

(d) 진행 중 카드 — "이번 주 요약" 블록 바로 위(또는 아래)에:
```tsx
      {hasActive && active && (() => {
        const s = activeWorkoutSummary(active)
        return (
          <button className="routine-row" onClick={() => navigate('/workout')}
            style={{ marginBottom: 14, borderColor: 'var(--accent)' }}>
            <span>
              <span className="rr-name" style={{ display: 'block' }}>진행 중인 운동</span>
              <span className="rr-sub" style={{ display: 'block' }}>{s.title} · {s.doneSets}/{s.totalSets} 세트</span>
            </span>
            <span className="rr-go">이어하기 ▶</span>
          </button>
        )
      })()}
```

(e) 가드 모달 — return 최상위 `<div>` 안 끝부분(CoachMarks 앞):
```tsx
      {resumeTo && (
        <div className="sheet-backdrop" onClick={() => setResumeTo(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 6 }}>진행 중인 운동이 있습니다</div>
            <p className="muted" style={{ margin: '0 0 16px' }}>이어서 할까요, 아니면 지우고 새로 시작할까요?</p>
            <button className="primary block" onClick={() => navigate('/workout')}>이어하기</button>
            <button className="ghost block" style={{ marginTop: 6, color: 'var(--amber)', fontWeight: 700 }}
              onClick={() => { clearActiveWorkout(); navigate(resumeTo) }}>
              진행 중 운동 삭제 후 새로 시작
            </button>
          </div>
        </div>
      )}
```

- [ ] **Step 4: 통과 확인** — `npm test -- Home` → PASS

---

### Task 7: 기록 삭제 회귀 테스트 (`History.test.tsx`)

**Files:**
- Create: `src/screens/History.test.tsx`

**Interfaces:** 없음(기존 동작 검증만).

- [ ] **Step 1: 테스트 작성**

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, addSession } from '../repo'
import { FREE_ROUTINE_ID } from '../types'
import History from './History'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  localStorage.setItem('health:tour:history', '1')
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderHistory() {
  return render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes><Route path="/history" element={<History />} /></Routes>
    </MemoryRouter>,
  )
}

describe('History 기록 삭제', () => {
  it('🗑 → 확인하면 그 기록이 목록과 DB에서 사라진다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await addSession({
      routineId: FREE_ROUTINE_ID, date: new Date().toISOString(), note: '',
      entries: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 1,
        sets: [{ status: 'done', weight: 60, reps: 10 }] }],
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderHistory()
    expect(await screen.findByText('자유 운동', { selector: '.title-lg' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('이 기록 삭제'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(0))
    await waitFor(() => expect(screen.queryByText('자유 운동', { selector: '.title-lg' })).not.toBeInTheDocument())
  })

  it('확인을 취소하면 삭제되지 않는다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await addSession({
      routineId: FREE_ROUTINE_ID, date: new Date().toISOString(), note: '',
      entries: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 1,
        sets: [{ status: 'done', weight: 60, reps: 10 }] }],
    })
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderHistory()
    await screen.findByText('자유 운동', { selector: '.title-lg' })
    fireEvent.click(screen.getByLabelText('이 기록 삭제'))
    expect(await db.sessions.count()).toBe(1)
  })
})
```

- [ ] **Step 2: 통과 확인** — `npm test -- History` → PASS. (FAIL 시 삭제 동작 자체 버그 → 보고)

---

### Task 8: 전체 회귀 + 빌드

- [ ] **Step 1:** `npm test` → 전부 PASS
- [ ] **Step 2:** `npm run build` (또는 `npx tsc -b`) → 타입 에러 없음
- [ ] **Step 3:** `npm run lint` → 통과 (사용 안 하는 import/변수 정리)
- [ ] **Step 4:** 사용자에게 변경 요약 보고. 커밋은 사용자 요청 시.

## Self-Review (작성자 점검)

- **스펙 커버리지:** 저장(체크마다)=Task2·헬퍼Task1 / 나가도유지=Task2 / 홈카드·가드모달=Task6 / 세트별 무게·횟수=Task3(편집)·Task4(시작 미리채움) / 제안 제외=Task5 / 삭제확인=Task7. 누락 없음.
- **타입 일관성:** `setTargets: SetTarget[]`(types.ts), `ActiveWorkEntry.setTargets`(lib) 구조 동일(`{weight,reps}`). `loadActiveWorkout/saveActiveWorkout/clearActiveWorkout/activeWorkoutSummary` 이름 Task1 정의와 Task2·6 사용 일치.
- **플레이스홀더:** Task5만 기존 픽스처에 맞춰 변수 채움 필요(파일 의존). 그 외 실제 코드.
- **리스크:** Task3 테스트의 새 운동 기본 무게 0 → 토글 시 전 세트 0으로 펼쳐짐을 테스트가 반영(2세트도 명시 set). Task6 홈 모달은 `navigate('/workout')`만 검증(라우터 스텁).
