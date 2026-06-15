# 무게 제안 노출 재설계 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "📈 무게 제안받기" 버튼/별도 화면을 버리고, **운동 시작을 누른 순간 — 공식상 바뀔 게 있을 때만 — 떠 있는 작은 창(모달)**으로 자연스럽게 제안하도록 노출 방식을 바꾼다. 계산 엔진은 그대로 재사용. 더불어 추천루틴 진입을 루틴 만들기 안으로 옮기고 설정을 묶음 정리한다.

**Architecture:** 엔진(`suggestNextTargets`)은 변경 없음. 순수 헬퍼 `startSuggestions.ts`가 "바뀔 운동만" 행 데이터를 만들고(테스트 가능), `Workout.tsx`의 루틴 시작 흐름이 변화가 있으면 모달을 띄운다. "현재/원래 무게"는 직전 수행 무게(`lastPerf`) 기준. 제안값은 저장 안 하고 매번 계산. 부수적으로 Home/Settings/RoutineEdit의 작은 UI 재배치.

**Tech Stack:** React 19 + react-router 7, Dexie, Vitest. 기존 CSS(card/field/row/title-lg/small-muted/badge/primary/ghost/spacer), NumberField.

**단일 출처:** `docs/superpowers/specs/2026-06-15-suggestion-surfacing-redesign.md`.

---

## 파일 구조

**신규**
- `src/logic/startSuggestions.ts` — `buildStartSuggestions(...)`: 엔진 결과에서 "바뀔 운동(raised/lowered)"만 모달 행으로. 순수 함수.
- `src/logic/startSuggestions.test.ts`
- `src/components/StartSuggestModal.tsx` — 떠 있는 작은 창(모달) UI.

**수정**
- `src/types.ts` — `Settings.ageYears?: number`
- `src/screens/Settings.tsx` — 나이 입력 추가 + 섹션 묶음 정리(②)
- `src/screens/Workout.tsx` — 루틴 시작 시 모달 연동, base 무게=직전 수행
- `src/screens/Home.tsx` — 추천 루틴 버튼 제거(①)
- `src/screens/RoutineEdit.tsx` — 추천 루틴 진입 추가(①) + 기존 "무게 제안받기" 버튼·dirty가드 제거
- `src/App.tsx` — `/routine/:id/suggest` 라우트 제거

**삭제**
- `src/screens/Suggest.tsx`

---

## Phase 1 — 옛 노출 제거 + 데이터 모델

### Task 1: 옛 "제안받기" 화면/진입 제거

**Files:**
- Delete: `src/screens/Suggest.tsx`
- Modify: `src/App.tsx`, `src/screens/RoutineEdit.tsx`

- [ ] **Step 1: 라우트·import 제거 (App.tsx)**

`src/App.tsx`에서 다음 두 줄을 삭제:
```tsx
import Suggest from './screens/Suggest'
```
```tsx
<Route path="/routine/:id/suggest" element={<Suggest />} />
```

- [ ] **Step 2: RoutineEdit에서 제안받기 버튼 + dirty가드 제거**

`src/screens/RoutineEdit.tsx`에서:
- `loadedJson` 상태 선언 줄 삭제: `const [loadedJson, setLoadedJson] = useState<string | null>(null) ...`
- 로드 effect의 `if (r) { setRoutine(r); setLoadedJson(JSON.stringify(r)) }` → `if (r) setRoutine(r)` 로 되돌림.
- 저장 버튼 위의 `{id && ( ... 📈 무게 제안받기 ... )}` 블록 전체 삭제(버튼 + 안내 문구 + onClick dirty 가드 포함). (Task 6에서 이 자리에 추천 루틴 진입을 새로 넣는다.)

- [ ] **Step 3: 파일 삭제**

```bash
git rm src/screens/Suggest.tsx
```

- [ ] **Step 4: 검증**

Run: `npm run build && npm run lint`
Expected: PASS (Suggest 참조 없음, 미사용 import 없음). `useState` 다른 곳에서 여전히 쓰이므로 import 유지됨 확인.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "refactor: 옛 무게 제안받기 화면·진입 제거(시작 모달로 대체 예정)"
```

---

### Task 2: 신체정보에 나이 추가

**Files:**
- Modify: `src/types.ts`, `src/screens/Settings.tsx`

- [ ] **Step 1: 타입에 나이 필드 추가**

`src/types.ts`의 `Settings` 인터페이스에 한 줄 추가(다른 선택 필드 옆):
```ts
  ageYears?: number
```
(위치: `skeletalMuscleKg?: number` 아래.)

- [ ] **Step 2: 설정 신체정보 카드에 나이 입력 추가**

`src/screens/Settings.tsx`의 "내 신체정보" 카드에서, 키/몸무게 `row` 위 또는 아래에 나이 필드를 추가:
```tsx
<label className="field">나이(세)
  <NumberField value={s.ageYears ?? 0} onChange={(n) => setS({ ...s, ageYears: n || undefined })} />
</label>
```
(빈/0 → `undefined` 저장. 기존 필드들과 동일 패턴.)

- [ ] **Step 3: 검증**

Run: `npm run build && npm run lint && npx vitest run`
Expected: PASS. (나이는 v1에서 수집만 — 추정식 미반영.)

- [ ] **Step 4: Commit**

```bash
git add src/types.ts src/screens/Settings.tsx
git commit -m "feat: 신체정보에 나이(선택) 추가"
```

---

## Phase 2 — 시작 모달 (핵심)

### Task 3: 시작 제안 행 빌더 (순수 함수, TDD)

**Files:**
- Create: `src/logic/startSuggestions.ts`, `src/logic/startSuggestions.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, it, expect } from 'vitest'
import { buildStartSuggestions } from './startSuggestions'
import type { Exercise, Routine, Session, Settings, SetRecord } from '../types'

const bench: Exercise = { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const incline: Exercise = { id: 2, name: '인클라인 프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }
const byId: Record<number, Exercise> = { 1: bench, 2: incline }
const settings: Settings = { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }
const NOW = Date.parse('2026-06-15T00:00:00Z')

const routine: Routine = {
  id: 10, name: '가슴', order: 0,
  exercises: [
    { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 },
    { exerciseId: 2, targetWeight: 40, targetReps: 10, targetSets: 3, restSeconds: 90 },
  ],
}
const set = (s: SetRecord['status'], w: number, r: number): SetRecord => ({ status: s, weight: w, reps: r })
const full = (w: number) => [set('done', w, 10), set('done', w, 10), set('done', w, 10)]
function sess(date: string, exId: number, w: number): Session {
  return { id: 1, routineId: 10, date, note: '', entries: [{ exerciseId: exId, targetWeight: w, targetReps: 10, targetSets: 3, sets: full(w) }] }
}

describe('buildStartSuggestions', () => {
  it('변화 없으면 빈 배열', () => {
    // 기록 없음 → 둘 다 basis progression 유지(변화 아님)
    const rows = buildStartSuggestions(routine, [], byId, settings, NOW, {})
    expect(rows).toEqual([])
  })

  it('2회 연속 성공한 운동만 행으로(raised), base=직전 수행', () => {
    const sessions = [sess('2026-06-08', 1, 60), sess('2026-06-12', 1, 60)]
    const lastPerf = { 1: { weight: 60, reps: 10 } }
    const rows = buildStartSuggestions(routine, sessions, byId, settings, NOW, lastPerf)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ exerciseId: 1, name: '벤치프레스', baseWeight: 60, suggestedWeight: 62.5, raised: true })
    expect(rows[0].reason).toContain('올렸')
  })

  it('base는 lastPerf 없으면 루틴 저장값 폴백', () => {
    const sessions = [sess('2026-06-08', 1, 60), sess('2026-06-12', 1, 60)]
    const rows = buildStartSuggestions(routine, sessions, byId, settings, NOW, {})
    expect(rows[0].baseWeight).toBe(60) // re.targetWeight
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run startSuggestions`
Expected: FAIL (함수 없음)

- [ ] **Step 3: 구현 작성**

```ts
import type { Exercise, Routine, Session, Settings } from '../types'
import { suggestNextTargets } from './suggest'

export interface StartSuggestionRow {
  exerciseId: number
  name: string
  baseWeight: number // 현재/원래 무게: 직전 수행, 없으면 루틴 저장값
  suggestedWeight: number
  raised: boolean
  lowered: boolean
  reason: string
  lowConfidence: boolean
}

/** 엔진 결과 중 "바뀔 운동(raised/lowered)"만 모달 행으로. 없으면 빈 배열. */
export function buildStartSuggestions(
  routine: Routine,
  allSessions: Session[],
  exercisesById: Record<number, Exercise>,
  settings: Settings,
  nowMs: number,
  lastPerf: Record<number, { weight: number; reps: number }>,
): StartSuggestionRow[] {
  const sugg = suggestNextTargets(routine, allSessions, exercisesById, settings, nowMs)
  const rows: StartSuggestionRow[] = []
  routine.exercises.forEach((re, i) => {
    const s = sugg[i]
    if (!s || !(s.raised || s.lowered)) return
    const ex = exercisesById[re.exerciseId]
    if (!ex) return
    rows.push({
      exerciseId: re.exerciseId,
      name: ex.name,
      baseWeight: lastPerf[re.exerciseId]?.weight ?? re.targetWeight,
      suggestedWeight: s.suggestedWeight,
      raised: s.raised,
      lowered: s.lowered,
      reason: s.reason,
      lowConfidence: s.lowConfidence,
    })
  })
  return rows
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run startSuggestions`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/logic/startSuggestions.ts src/logic/startSuggestions.test.ts
git commit -m "feat: 시작 제안 행 빌더(바뀔 운동만)"
```

---

### Task 4: 시작 제안 모달 컴포넌트

**Files:**
- Create: `src/components/StartSuggestModal.tsx`

- [ ] **Step 1: 컴포넌트 작성**

```tsx
import { useState } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'

interface Props {
  rows: StartSuggestionRow[]
  // 수락: 운동ID→무게(수정 포함) 맵. 거절: null(원래 무게로)
  onAccept: (weightById: Record<number, number>) => void
  onKeep: () => void
}

export default function StartSuggestModal({ rows, onAccept, onKeep }: Props) {
  const [values, setValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])),
  )

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="title-lg" style={{ marginBottom: 12 }}>오늘은 이렇게 해볼까요?</div>
        {rows.map((r) => {
          const dir = r.raised ? { icon: '▲', color: '#16a34a' } : { icon: '▼', color: '#ea580c' }
          return (
            <div className="card" key={r.exerciseId} style={{ marginBottom: 10 }}>
              <div className="row" style={{ alignItems: 'center', gap: 10 }}>
                <span className="title-lg" style={{ fontSize: '1rem' }}>{r.name}</span>
                {r.lowConfidence && <span className="badge warn">참고</span>}
              </div>
              <div className="row" style={{ alignItems: 'center', gap: 10, marginTop: 6 }}>
                <span className="small-muted">{r.baseWeight}kg</span>
                <span style={{ color: dir.color, fontWeight: 700 }}>→ {dir.icon}</span>
                <label className="field" style={{ margin: 0 }}>
                  <NumberField decimal value={values[r.exerciseId]}
                    onChange={(n) => setValues((v) => ({ ...v, [r.exerciseId]: n }))} />
                </label>
              </div>
              <div className="small-muted" style={{ marginTop: 6 }}>💡 {r.reason}</div>
            </div>
          )
        })}
        <div className="spacer" />
        <button className="primary block" onClick={() => onAccept(values)}>이대로 시작</button>
        <div className="spacer" />
        <button className="ghost block" onClick={onKeep}>원래 무게로 시작</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: 모달 스타일 추가 (기존 CSS 파일)**

`src/index.css`(또는 전역 CSS 파일 — 기존 `.card`/`.timer`가 정의된 파일)에 모달용 최소 스타일 추가. 먼저 그 파일을 찾아 기존 패턴을 확인한 뒤 아래를 덧붙인다:
```css
.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
.modal-card { background: var(--bg, #fff); border-radius: 16px; padding: 16px; width: 100%; max-width: 420px; max-height: 85vh; overflow-y: auto; }
```
(변수명은 기존 CSS의 배경 변수에 맞춘다. 없으면 `#fff`.)

- [ ] **Step 3: 검증**

Run: `npm run build && npm run lint`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/components/StartSuggestModal.tsx src/index.css
git commit -m "feat: 시작 제안 모달 컴포넌트"
```

---

### Task 5: Workout 루틴 시작에 모달 연동

**Files:**
- Modify: `src/screens/Workout.tsx`

핵심: 루틴을 **새로 시작**할 때(① `?routine=` 딥링크, ② 빈 상태에서 피커로 루틴 선택) → 변화가 있으면 모달을 띄우고, 결과(이대로/원래/조정)로 work 무게를 정한다. 이어하기·진행중 가져오기엔 안 띄운다.

- [ ] **Step 1: import + 상태 추가**

상단 import에 추가:
```tsx
import { buildStartSuggestions, type StartSuggestionRow } from '../logic/startSuggestions'
import StartSuggestModal from '../components/StartSuggestModal'
```
컴포넌트 상태에 추가(다른 useState 옆):
```tsx
// 시작 제안 모달: 대기 중인 루틴 시작 정보
const [pending, setPending] = useState<{ built: { id: number; name: string; entries: WorkEntry[] }; rows: StartSuggestionRow[] } | null>(null)
const [allSessions, setAllSessions] = useState<Session[]>([])
const [goalSettings, setGoalSettings] = useState<Settings | null>(null)
```
타입 import에 `Session`, `Settings` 추가(기존 `import type { ... } from '../types'`에 합치기).

- [ ] **Step 2: 로드 effect에서 sessions/settings 보관**

기존 `useEffect`의 `Promise.all` 결과에서 `sessions`와 `st`를 상태로도 저장:
```tsx
setCatalog(exs); setRoutines(rts); setDefaultRest(st.defaultRestSeconds)
setAllSessions(sessions); setGoalSettings(st)
```

- [ ] **Step 3: 기존 buildRoutineEntries 제거 (buildEntriesFrom으로 대체)**

기존 `async function buildRoutineEntries(rid) { ... }` 전체를 삭제한다. 이 함수의 역할(루틴 항목 만들기)은 Step 4의 동기 헬퍼 `buildEntriesFrom(r, perf)`가 대신하며, base 무게도 직전 수행(폴백 루틴 저장값)으로 바뀐다. (삭제 후 남은 참조가 없는지 Step 7 lint에서 확인.)

- [ ] **Step 4: 시작 준비/적용 헬퍼 추가 (stale-state 방지: 데이터는 인자로 받음)**

> 주의: 마운트 effect 안에서 `setAllSessions`/`setGoalSettings` 직후엔 그 state가 아직 갱신 전(초기값)이다. 그래서 시작 계산에 필요한 데이터(sessions·exMap·settings·perf)는 **state가 아니라 인자로** 받는다. `built`(루틴 항목)도 인자로 받은 base 무게로 만든다.

`importRoutine` 위에 추가:
```tsx
// 루틴 항목을 base 무게(직전 수행, 폴백 루틴 저장값)로 만든다.
function buildEntriesFrom(r: Routine, perf: Record<number, { weight: number; reps: number }>): WorkEntry[] {
  return r.exercises.map((re) => ({
    exerciseId: re.exerciseId,
    targetWeight: perf[re.exerciseId]?.weight ?? re.targetWeight,
    targetReps: re.targetReps,
    restSeconds: re.restSeconds,
    sets: Array(re.targetSets).fill(null),
  }))
}

// 루틴 새로 시작: 변화가 있으면 모달(pending), 없으면 바로 commit. 데이터는 인자로.
async function startRoutine(
  rid: number,
  sessions: Session[],
  exMap: Record<number, Exercise>,
  settings: Settings,
  perf: Record<number, { weight: number; reps: number }>,
) {
  unlockAudio(); requestNotifyPermission()
  const r = await getRoutine(rid)
  if (!r?.id) return
  const built = { id: r.id, name: r.name, entries: buildEntriesFrom(r, perf) }
  const rows = buildStartSuggestions(r, sessions, exMap, settings, Date.now(), perf)
  if (rows.length > 0) { setPending({ built, rows }); return }
  commitStart(built)
}

function commitStart(built: { id: number; name: string; entries: WorkEntry[] }) {
  setRoutineId(built.id); setRoutineName(built.name); setWork(built.entries)
  setMode('workout')
}

// 모달 "이대로 시작": 수정 포함 제안 무게 반영
function applyPending(weightById: Record<number, number>) {
  if (!pending) return
  const entries = pending.built.entries.map((e) =>
    weightById[e.exerciseId] != null && weightById[e.exerciseId] > 0
      ? { ...e, targetWeight: weightById[e.exerciseId] }
      : e)
  commitStart({ ...pending.built, entries })
  setPending(null)
}
```
(기존 `buildRoutineEntries`는 진행 중 "가져오기"에서만 쓰이면 남겨두고, 미사용이 되면 삭제 — Step 7 lint로 확인.)

- [ ] **Step 5: 딥링크·피커 연결 (인자로 로컬 데이터 전달)**

마운트 effect의 `?routine=` 처리 — 같은 effect의 **로컬 변수**(`exs`/`sessions`/`st`/`perf`)를 그대로 넘긴다:
```tsx
const rid = searchParams.get('routine')
if (rid) { await startRoutine(Number(rid), sessions, mapById(exs), st, perf) }
setReady(true)
```

피커의 `importRoutine`: **빈 상태 시작이면 모달 흐름(state는 이미 갱신됨)**, 진행 중이면 기존대로 합치기:
```tsx
async function importRoutine(rid: number) {
  if (work.length > 0) {
    // 진행 중 가져오기 → 모달 없이 합치기
    unlockAudio(); requestNotifyPermission()
    const r = await getRoutine(rid)
    if (!r?.id) return
    const entries = buildEntriesFrom(r, lastPerf)
    const fresh = entries.filter((e) => !addedIds.has(e.exerciseId))
    setWork((w) => [...w, ...fresh])
    if (routineId === FREE_ROUTINE_ID) { setRoutineId(r.id); setRoutineName(r.name) }
    setMode('workout')
    return
  }
  if (!goalSettings) return
  await startRoutine(rid, allSessions, exById, goalSettings, lastPerf)
}
```

- [ ] **Step 6: 모달 렌더**

렌더 최상단(또는 `ready` 가드 직후)에서 `pending`이 있으면 모달을 띄운다:
```tsx
if (pending) {
  return (
    <StartSuggestModal
      rows={pending.rows}
      onAccept={applyPending}
      onKeep={() => { commitStart(pending.built); setPending(null) }}
    />
  )
}
```
(이어하기(loadActive) 경로는 `pending`을 만들지 않으므로 모달 안 뜸 — 확인.)

- [ ] **Step 7: 검증**

Run: `npm run build && npm run lint && npx vitest run`
Expected: PASS. 수동(dev): ① 기록 2회 성공 후 루틴 시작 → "오늘은 이렇게 해볼까요?" 모달, [이대로 시작]→그 무게로, [원래 무게로]→직전 수행 무게로. ② 변화 없으면 모달 없이 바로 시작. ③ 진행 중 "루틴 가져오기"는 모달 안 뜸. ④ 이어하기는 모달 안 뜸.

- [ ] **Step 8: Commit**

```bash
git add src/screens/Workout.tsx
git commit -m "feat: 운동 시작 시 변화 있을 때만 제안 모달(이대로/원래 무게로)"
```

---

## Phase 3 — UI 정리 (①②)

### Task 6: 추천 루틴 진입을 홈 → 루틴 만들기 안으로

**Files:**
- Modify: `src/screens/Home.tsx`, `src/screens/RoutineEdit.tsx`

- [ ] **Step 1: 홈에서 추천 루틴 버튼 제거**

`src/screens/Home.tsx`에서 이 줄 삭제:
```tsx
<Link to="/recommended"><button className="block" data-tour="recommended">⭐ 유명 보디빌더 추천 루틴</button></Link>
```
그리고 바로 위 불필요해진 `<div className="spacer" />` 하나 정리(연속 spacer 중복 방지). `HOME_TOUR`의 `recommended` 타깃 스텝도 제거(해당 객체 삭제).

- [ ] **Step 2: 루틴 만들기 화면에 추천 진입 추가**

`src/screens/RoutineEdit.tsx`에서 Task 1로 비워진 자리(저장 버튼 위)에, **신규 루틴일 때만** 추천 진입을 둔다:
```tsx
{!id && (
  <>
    <div className="spacer" />
    <button className="block" onClick={() => navigate('/recommended')}>⭐ 추천 루틴에서 가져오기</button>
    <p className="small-muted" style={{ marginTop: 8 }}>유명 보디빌더 루틴을 그대로 가져와 무게만 맞추면 돼요.</p>
  </>
)}
```

- [ ] **Step 3: 검증**

Run: `npm run build && npm run lint && npx vitest run`
Expected: PASS. dev: 홈에 추천 버튼 없음 / 루틴 만들기에 "추천 루틴에서 가져오기" 있음 / 편집(기존 루틴)엔 없음.

- [ ] **Step 4: Commit**

```bash
git add src/screens/Home.tsx src/screens/RoutineEdit.tsx
git commit -m "feat: 추천 루틴 진입을 홈→루틴 만들기 안으로 이동"
```

---

### Task 7: 설정 섹션 묶음 정리

**Files:**
- Modify: `src/screens/Settings.tsx`

- [ ] **Step 1: 섹션 머리말로 카드 묶기**

`src/screens/Settings.tsx`의 카드들 순서를 아래 묶음으로 재배치하고, 각 묶음 앞에 머리말 `<h2 className="section-title">`을 넣는다. **기능·핸들러는 변경 없이 순서/그룹핑만**:
- `〈내 정보·목표〉` : 훈련 목표 카드, 내 신체정보 카드, 1RM 관리 카드
- `〈루틴〉` : 루틴 관리 카드, 루틴 가져오기(AI) 카드
- `〈운동〉` : 기본 휴식 시간 카드
- `〈앱·데이터〉` : 앱 카드, 전체 백업 카드

머리말 스타일이 없으면 전역 CSS에 추가:
```css
.section-title { margin: 18px 4px 8px; font-size: .85rem; color: var(--muted, #64748b); }
```

- [ ] **Step 2: 검증**

Run: `npm run build && npm run lint && npx vitest run`
Expected: PASS. dev: 설정이 4개 묶음으로 정리돼 보임. 모든 버튼·저장 동작 그대로.

- [ ] **Step 3: Commit**

```bash
git add src/screens/Settings.tsx src/index.css
git commit -m "feat: 설정을 4개 묶음(내정보·목표/루틴/운동/앱·데이터)으로 정리"
```

---

## Phase 4 — 최종 검증

### Task 8: 전체 검증

- [ ] **Step 1: 전체 테스트/타입/린트/빌드**

Run: `npx vitest run && npm run build && npm run lint`
Expected: 전부 PASS, lint 0 errors.

- [ ] **Step 2: 수동 시나리오**

dev 실행 후:
1. 기록 2회 성공한 운동이 있는 루틴 시작 → 모달 등장(바뀐 운동만), 숫자 수정 가능, [이대로 시작]/[원래 무게로 시작] 동작.
2. 바뀔 게 없는 루틴 시작 → 모달 없이 바로 시작.
3. 진행 중 "루틴 가져오기" / 이어하기 → 모달 안 뜸.
4. 홈에 추천 버튼 없음, 루틴 만들기 안에 있음.
5. 설정 4묶음으로 정리됨.

- [ ] **Step 3: 잔여 참조 점검**

Run: `grep -rn "제안받기\|/routine/.*suggest\|Suggest" src/`
Expected: 옛 제안받기 화면/라우트 참조 없음(StartSuggestModal·startSuggestions는 정상).

---

## Self-Review (작성자 점검)

- **스펙 커버리지**: 트리거=시작 시(T5) · 바뀔 때만(T3) · 모달 요약+수정+이대로/원래(T4·T5) · base=직전수행(T3·T5) · 매번 재계산(엔진 재사용, 저장 안 함) · 나이 추가(T2) · 옛 화면 제거(T1) · ①추천 이동(T6) · ②설정 정리(T7). 모두 태스크 대응. ✅
- **제외 항목**(학습 보정·운동 대량추가·요약캐시)는 미구현 — 의도적. ✅
- **타입 일관성**: `StartSuggestionRow`(exerciseId/name/baseWeight/suggestedWeight/raised/lowered/reason/lowConfidence), `buildStartSuggestions` 시그니처, 모달 props(rows/onAccept(weightById)/onKeep)가 T3·T4·T5에서 일치. ✅
- **엔진 불변**: `suggestNextTargets`·기존 로직 테스트 변경 없음. ✅
- 잠재 이슈: `index.css` 실제 경로/배경변수는 구현자가 기존 파일 확인 후 맞춤(Step에 명시). RoutineEdit `useState` 미사용화 여부는 Task1 Step4에서 확인.
