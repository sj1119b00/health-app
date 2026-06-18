# 진행 중 운동 이어하기 + 세트별 목표 무게·횟수 — 설계

작성일: 2026-06-18
대상 앱: FitMate (React + TS + Vite, Dexie/IndexedDB, 로컬 PWA)

## 배경 / 문제

사용자가 보고한 3가지:

1. **운동 중 나가면 기록이 사라진다.** 운동 시작 후 뒤로가기를 누르면 진행 중이던 운동이 통째로 삭제된다. 강제종료가 아니어도 화면을 벗어나는 순간 잃는다.
2. **루틴에서 세트마다 무게·횟수를 다르게 정할 수 없다.** 워밍업 세트를 루틴에 넣거나 세트별로 무게·횟수를 다르게 가져가는 사용자를 담을 수 없다. 이 앱은 "기록용"이므로 어떤 형태의 운동이든 기록할 수 있어야 한다.
3. **기록 삭제 기능이 제대로 들어갔는지 확인.**

### 코드 조사 결론 (현재 상태)

- 실제 운동 화면은 `Workout.tsx`(`/workout`). `Session.tsx`(`/session/:routineId`)는 **사용법 체험(데모) 전용**이라 이번 범위에서 제외(키도 별도: `health:activeSession`).
- 진행 상태는 이미 `localStorage['health:freeWorkout']`에 저장되고, 재진입 시 이어진다. **즉 저장 자체는 이미 동작.**
- 진짜 문제는 (a) 뒤로가기(`quit()`)와 "저장하지 않고 나가기"가 `clearActive()`로 **저장본을 지운다**, (b) 홈에 **진행 중인 운동을 보여주는 곳이 없다**.
- **세트 기록은 이미 세트별**(`SetRecord = { status, weight, reps }`)이다. 빠진 것은 **루틴에 세트별 *목표*를 미리 정하는 것**뿐.
- `History.tsx`의 기록 삭제는 정상 동작(확인 완료). 회귀 테스트만 없음.

## 목표 (성공 기준)

1. 세트 ✓ 체크마다 진행 상태가 저장되고, 화면을 나가거나 앱을 껐다 켜도 **유지**된다. "운동 종료" 또는 명시적 "삭제 후 새로 시작" 전까지 사라지지 않는다.
2. 홈에 **"진행 중인 운동"** 카드가 떠서 [이어하기]로 복귀할 수 있다.
3. 진행 중인 운동이 있을 때 "운동 시작"(또는 루틴 시작)을 누르면 **[이어하기] / [삭제 후 새로 시작]** 2지선다 모달이 뜬다.
4. 루틴 편집에서 운동마다 **"세트별로 다르게"** 토글로 세트별 무게·횟수를 정할 수 있고, 운동 시작 시 각 세트에 그 값이 미리 채워진다. 토글이 꺼져 있으면 지금과 동일.
5. 기록 삭제 정상 동작 확인 + 회귀 테스트 추가.

## 범위 밖 (Out of scope)

- `Session.tsx`(데모) 동작 변경 — 데모는 일회성이라 그대로 둔다.
- 세트별 목표에서 휴식 시간까지 세트별로 다르게 하는 것 (휴식은 운동 단위 유지).
- 자유운동 "날짜 루틴"에서 마지막 기록 삭제 시 빈 루틴이 남는 기존 동작 정리 (별도 과제).
- 서버 동기화.

## 설계

### A. 데이터 모델 (`src/types.ts`)

`RoutineExercise`에 선택적 필드 추가. 기존 루틴(필드 없음)은 그대로 동작하므로 **DB 마이그레이션 불필요**.

```ts
export interface SetTarget { weight: number; reps: number }

export interface RoutineExercise {
  exerciseId: number
  targetWeight: number   // 폴백/대표값(세트별 미설정 시 모든 세트 공통)
  targetReps: number     // 폴백/대표값
  targetSets: number     // 세트 수
  restSeconds: number
  setTargets?: SetTarget[]  // 있으면 세트별 목표가 우선 (length === targetSets로 유지)
}
```

규칙:
- `setTargets`가 있으면 `targetSets = setTargets.length`, `targetWeight/targetReps = setTargets[0]` 로 **항상 동기화**해 저장한다. → `targetSets`를 읽는 기존 코드(홈/운동 요약의 세트 합산)는 수정 없이 동작.
- `setTargets`가 없으면 현재 동작 그대로.

### B. 루틴 편집 — 세트별 무게·횟수 (`src/screens/RoutineEdit.tsx`)

- 운동 카드마다 **"세트별로 다르게" 토글**(기본 꺼짐).
- **꺼짐**: 현재 UI 그대로 — 무게 / 횟수 / 세트 스테퍼(모든 세트 공통).
- **켜짐**: 세트 수만큼 행을 보여준다. 각 행 `N세트  [− 무게 kg +]  ×  [− 횟수 회 +]`. 맨몸운동은 무게칸 숨김(횟수만).
  - 세트 수 조절: 켜진 상태에서도 "세트" 스테퍼 유지. 늘리면 마지막 세트 값을 복사해 추가, 줄이면 뒤에서 제거.
- 토글 ON: 현재 `targetWeight/targetReps`를 `targetSets`개 만큼 펼쳐 `setTargets` 생성. 토글 OFF: `setTargets[0]` 값을 `targetWeight/targetReps`로 접고 `setTargets` 제거(`targetSets` 유지).
- 저장 시 위 A의 동기화 규칙 적용.

기존 `Stepper`(value/onChange/step/decimal/unit/ariaLabel)와 `ExercisePicker`를 그대로 재사용.

### C. 진행 중 운동 — 저장·이어하기

#### C-1. 공유 모듈 추출 — `src/lib/activeWorkout.ts` (신규)

현재 `Workout.tsx` 안의 `ACTIVE_KEY`/`loadActive`/`saveActive`/`clearActive`/`ActiveState`를 모듈로 옮겨 홈·운동 화면이 **같은 한 곳**을 보게 한다.

```ts
export interface ActiveWorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  restSeconds: number
  setTargets?: { weight: number; reps: number }[]   // 세트별 목표 미리채움용
  sets: (SetRecord | null)[]
}
export interface ActiveWorkout {
  routineId: number; routineName: string
  work: ActiveWorkEntry[]; restEndsAt: number | null
}
const KEY = 'health:freeWorkout'
export function loadActiveWorkout(): ActiveWorkout | null
export function saveActiveWorkout(s: ActiveWorkout): void
export function clearActiveWorkout(): void
/** 홈 카드용 요약: 제목·완료세트·전체세트 */
export function activeWorkoutSummary(a: ActiveWorkout): { title: string; doneSets: number; totalSets: number }
```

"진행 중"의 정의: `loadActiveWorkout() != null && work.length > 0`.

#### C-2. 운동 화면 (`src/screens/Workout.tsx`)

- 위 공유 모듈 사용. `WorkEntry`에 `setTargets?`를 더해 저장·복원에 포함.
- **체크마다 저장**: 기존 `work` 변경 effect 유지(세트 기록도 `work` 변경 → 즉시 저장). `setTargets`도 저장 대상에 포함.
- **나가도 유지**:
  - 뒤로가기(‹): `clearActive()` 제거 → `navigate('/')` 만.
  - 하단 "저장하지 않고 나가기" → **"나중에 이어하기"** 로 문구 변경, 동작은 `navigate('/')`(지우지 않음).
  - `finish()`(운동 종료): 기존대로 세션 저장 후 `clearActiveWorkout()`. 단 기록 0세트로 종료 시 기존 확인창 유지.
- **세트별 목표 미리채움**: `buildEntriesFrom(routine)`에서 `re.setTargets`가 있으면 `sets = Array(len).fill(null)` + `setTargets` 보존. 활성 화면 `SetRow`의 기본 무게/횟수는 `setTargets[si]`가 있으면 그 값, 없으면 현재의 직전값 이어받기 로직.
  - 헤더의 "목표 …" 줄은 `setTargets`가 있으면 "세트별 목표"로 표기(세부 값은 각 세트 입력칸에 보임).

#### C-3. 홈 (`src/screens/Home.tsx`)

- 마운트 시 `loadActiveWorkout()` 읽기(라우팅 시 홈이 재마운트되므로 매번 최신).
- 진행 중이면 상단에 **"진행 중인 운동" 카드**: `activeWorkoutSummary` 기반 제목·`완료/전체 세트` + [이어하기](→`/workout`).
- **운동 시작 가드**:
  - "운동 시작" 큰 버튼: 진행 중이면 모달, 아니면 `navigate('/workout')`.
  - "내 루틴" 행: 진행 중이면 모달(대상 루틴 기억), 아니면 `navigate('/workout?routine=id')`.
  - 모달: "진행 중인 운동이 있습니다" + [이어하기](→`/workout`) / [삭제 후 새로 시작](→`clearActiveWorkout()` 후 대상 경로로 이동).
- 데모용 "체험 진행 중" 카드는 별개로 유지(키가 다름).

### D. 기록 삭제 (`src/screens/History.tsx`) — 확인 + 테스트

- 동작 정상 확인 완료(코드 변경 없음): `removeSession()` → null 가드 → 확인창 → 보던 날짜/달 고정 → `deleteSession()` → `useLiveQuery` 자동 갱신.
- **회귀 테스트 추가**(`History.test.tsx` 신규): 기록 1건 삭제 시 목록에서 사라지고 DB에서 제거되는지.

### 시작 무게 제안과의 관계 (`src/logic/startSuggestions.ts`)

- `setTargets`가 있는 운동은 사용자가 직접 정한 것이므로 **제안 행 생성에서 제외**(`buildStartSuggestions`에서 `re.setTargets`가 있으면 skip). 기존 단일 무게 운동은 제안 로직 그대로.

## 영향 파일 요약

| 파일 | 변경 |
|---|---|
| `src/types.ts` | `SetTarget`, `RoutineExercise.setTargets?` 추가 |
| `src/lib/activeWorkout.ts` | 신규: 진행상태 load/save/clear/summary |
| `src/screens/Workout.tsx` | 공유모듈 사용, 나가도 유지, 세트별 미리채움 |
| `src/screens/Home.tsx` | 진행 중 카드 + 운동시작 가드 모달 |
| `src/screens/RoutineEdit.tsx` | 세트별 토글 UI + 동기화 저장 |
| `src/logic/startSuggestions.ts` | setTargets 운동 제안 제외 |
| `src/screens/History.test.tsx` | 신규: 삭제 회귀 테스트 |
| `src/screens/RoutineEdit.test.tsx` | 세트별 토글/저장 테스트 추가 |
| `src/screens/Workout.test.tsx` | 세트별 미리채움 + 나가도 유지 테스트 추가 |

## 하위호환 / 리스크

- `setTargets` 선택 필드라 기존 DB·루틴·백업 그대로 동작(마이그레이션 없음).
- 기존 `Workout.test.tsx`는 `setTargets` 없는 경로라 영향 없음(통과 유지가 검증 기준).
- 홈은 localStorage를 마운트 시 1회 읽음 → 운동 종료/삭제 후 `navigate('/')`로 재마운트되어 최신 반영.

## 테스트 계획

1. 기존 테스트 전부 통과 유지(`npm test`).
2. RoutineEdit: 토글 ON → 세트별 값 입력 → 저장 시 `setTargets`와 동기화된 `targetSets` 저장.
3. Workout: `setTargets` 루틴 시작 → 각 세트 입력칸이 설정값으로 미리채워짐. 세트 기록 후 나갔다 재진입 → 이어짐(삭제 안 됨).
4. Home: 진행 중일 때 카드 표시 + "운동 시작" 모달 2지선다, [삭제 후 새로 시작] 시 진행상태 제거.
5. History: 삭제 회귀.
