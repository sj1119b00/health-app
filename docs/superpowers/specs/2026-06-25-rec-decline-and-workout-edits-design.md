# FitMate 무게추천·운동중 편집 UX 배치 설계 (2026-06-25)

- **상태**: 사용자 승인 완료 → spec 검토 대기
- **제약(불변)**: ① 코드 수정 최소(surgical) ② 기존 기능 그대로 작동 ③ UI/UX는 기존 흐름과 비슷 ④ 추천은 항상 "제안만", 결정은 사용자
- **베이스라인**: 기존 테스트 전부 녹색 유지 + 신규 테스트 추가
- **방식**: 모든 변경은 실측(아래 "현재 상태")에 근거. 4개 병렬 리더 워크플로 + 직접 코드 확인으로 매핑 완료.

이 문서는 5개 기능(A–E) + 사용자 질문 2건에 대한 답을 담는다.

---

## 사용자 질문 답변 (코드 실측, 동작 변경 없음)

- **세트별 무게가 다른 루틴의 무게추천?** → **추천 안 함(현행 유지).** `setTargets`가 있는 운동은 추천 후보에서 제외됨(`startSuggestions.ts:28` `if (re.setTargets && re.setTargets.length>0) return`, 적용 단계 `Workout.tsx:382`도 skip). "세트별 무게 직접 설정 = 수동 모드"라는 의도된 옵트아웃. **이번 배치에서 바꾸지 않음.**
- **자유운동은 무게추천 안 함?** → **맞음(현행 유지).** 추천 모달은 저장된 루틴 시작(`startRoutine`)에서만 뜸. 자유운동(`FREE_ROUTINE_ID=0`)은 모달 경로를 안 탐. **이번 배치에서 바꾸지 않음.**

---

## 결정 로그 (2026-06-25 사용자 확정)

1. **끄기 팝업 영구 면제**: 끄기 팝업을 한 번 "계속 받을게요"로 거절하면 **영구히 안 뜸**. 이후 추천을 끄려면 **설정에서만** 가능.
2. **추천 적용 시 거절 연속 카운트 리셋**: 추천을 1개라도 적용하면 `recDeclineStreak = 0`. (원래 요청 "무게 바꾸는 건 카운트하지 말고")
3. **추천 모달 기본 선택 상태**: **전부 해제**. 사용자가 적용할 운동만 체크.
4. **전체 진행바**: **맨 위 얇은 초록바만 고정**. "N/M 세트" 숫자줄은 스크롤 영역 현 위치 유지.
5. **세트별 추천 범위**: 현행 유지(세트별 운동은 추천에서 제외).
6. **세트 되돌리기 UX**: 되돌리기 버튼 없이 **완료 세트의 체크(✓)를 탭하면 미완료로 되돌림**. 삭제는 ⋯ 메뉴.

---

## A. 무게추천 3연속 거절 → "끄기 제안" 팝업

### A.1 현재 상태
- 추천 거절/수락을 세는 로직이 **전혀 없음**. `suggestWeight` 불리언 토글만 존재(`types.ts:140`, `RecommendBodyLogToggles.tsx`).
- 모달은 `pending` 상태로 표시되고, `applyPending(weightById)`(이대로 시작) 또는 `onKeep`(원래 무게로 시작)으로 해소됨(`Workout.tsx:378,655-659`).

### A.2 저장값 추가 (`Settings`, IndexedDB 싱글턴 · 백업 포함)
```ts
// types.ts Settings interface
recDeclineStreak?: number    // "추천 적용 0개로 시작"한 연속 횟수 (default undefined=0)
recNeverAskDisable?: boolean // true면 끄기 팝업 영구히 안 뜸 (default undefined=false)
```
`DEFAULT_SETTINGS`는 둘 다 미설정(falsy) — 기존 옵셔널 토글(`suggestWeight`/`bodyLogEnabled`) 패턴과 동일. 저장은 `saveSettings` 머지 패턴 그대로.

### A.3 동작
모달이 떠서 사용자가 선택을 마쳤을 때만 카운트가 움직인다(모달이 안 뜨면 변화 없음):

| 사용자 행동 | streak | 부가 |
|---|---|---|
| 추천 **≥1개 적용** (선택 적용하고 시작) | `= 0` 리셋 | — |
| 추천 **0개 적용** (추천 없이 시작) | `+= 1` | 아래 트리거 검사 |

- 거절로 `recDeclineStreak`가 **3** 도달 && `recNeverAskDisable !== true`:
  - 운동 시작 직후 **끄기 제안 팝업** 표시, 그리고 `recDeclineStreak = 0`으로 리셋(연속 재시작).
  - 팝업 본문: "무게 추천을 거의 안 쓰시네요. 추천을 끌까요? **나중에 설정에서 다시 켤 수 있어요.**" (메모리 `fitmate-onboarding-preference` 반영: 실제 동작과 일치하는 안내)
  - **"네, 꺼주세요"** → `suggestWeight = false`.
  - **"아니요, 계속 받을게요"** → `recNeverAskDisable = true` (이 팝업 영구히 안 뜸).

### A.4 구현 포인트 (`Workout.tsx`)
- 설정은 init에서 이미 로드됨(`goalSettings`). streak 갱신은 `getSettings`→patch→`saveSettings` + 로컬 state 갱신.
- 새 상태 `askDisableRec: boolean`(끄기 팝업 표시).
- 수락 경로(`applyPending`): streak 리셋 저장.
- 거절 경로(`onKeep`): streak++ 저장, 3 도달·!neverAsk면 `setAskDisableRec(true)` + streak 0.
- 끄기 팝업은 기존 sheet/confirm 스타일 재사용한 작은 2버튼 모달.

### A.5 엣지
- 추천 끔(`suggestWeight===false`) 상태에선 모달 자체가 안 뜨므로 streak 무관.
- 변화 없음/전부 setTargets/자유운동 → 모달 미표시 → streak 불변.

---

## B. 추천 모달 — 운동별 골라서 적용 (기본 전부 해제)

### B.1 현재 상태
- `StartSuggestModal`은 운동별 무게 인라인 수정은 되지만 **전부 적용 / 전부 안 함** 2버튼뿐. 운동별 선택 없음.
- `onAccept(weightById)`는 모든 행 무게를 넘김 → `applyPending`이 `weightById[exerciseId]`가 있는 운동만 전 세트에 적용(`Workout.tsx:380-386`).

### B.2 변경
- 행마다 **체크박스**(기본 꺼짐) 추가. 선택 상태 `selected: Set<number>`(exerciseId).
- 하단 버튼:
  - **"선택 적용하고 시작"** — `selected.size >= 1`일 때만 활성. `onAccept`에 **선택된 운동의 무게만** 담은 맵을 넘김.
  - **"추천 없이 시작"** — 항상 활성. `onKeep` 호출(= 0개 적용 = 거절).
- `applyPending`은 그대로: 맵에 없는 exerciseId는 건너뛰어 원래 무게 유지 → 선택 안 한 운동은 자동으로 원래 무게.

### B.3 A와의 연결
- "선택 적용하고 시작"(≥1) → A의 **수락**(streak 리셋).
- "추천 없이 시작" → A의 **거절**(streak++).
- 둘 다 명확히 분리되므로 맵 크기를 셀 필요 없이 버튼 경로로 판정.

### B.4 엣지
- 무게를 인라인 수정만 하고 체크는 안 하면 적용 안 됨(체크가 적용 의사). 수정값은 체크 시 함께 반영.
- `values`(인라인 수정값) 초기화는 기존대로 `suggestedWeight`로.

---

## C. 루틴 편집 — 카드에서 바로 종목 변경

### C.1 현재 상태
- "종목 변경" 버튼은 **있으나 두 단계 숨음**: `세부 설정 ▾`(`RoutineEdit.tsx:453`) 펼친 뒤 `종목 변경 ▾`(`:461-465`). 그래서 발견이 어려움.
- 운동 화면엔 이미 좋은 패턴 존재: 운동 이름 탭 → 바로 아래 "종목 변경 ▾" → `ExercisePicker`(`Workout.tsx:855-859`).
- 교체는 `pickExercise`→`updateExercise(idx,{exerciseId})`로 세트/무게/횟수 보존(`RoutineEdit.tsx:274-282`). 히스토리는 `exerciseId` 기준이라 교체 시 이후 기록만 새 종목에 연결(기존 동작, 의도됨).

### C.2 변경
- 카드 헤더의 운동 **이름을 버튼화** → 탭하면 `setPickerFor(pickerFor === idx ? null : idx)` 토글(워크아웃 패턴 이식). 이름 아래 "종목 변경 ▾" 보조 라벨 표시.
- 기존 `세부 설정` 안의 종목 변경 버튼(`:460-466`)은 **제거**(중복 방지). 세부 설정엔 휴식·세트별만 남김.
- `ExercisePicker` 렌더는 기존 `pickerFor === idx` 조건(`:489-492`) 재사용.
- 교체 로직(`pickExercise`)·중복 제외(`pickerExclude`)는 변경 없음.

### C.3 엣지
- 이름이 길면 말줄임(기존 title-lg 스타일 유지). 위/아래 이동(↑↓) 버튼과 레이아웃 충돌 없도록 이름 영역만 탭 타깃.

---

## D. 전체 진행바 — 맨 위 얇게 고정

### D.1 현재 상태
- "전체 진행 · N/M 세트 · 두꺼운 진행바" 블록(`Workout.tsx:789-800`)이 고정 헤더(`:772`) **바깥**에 있어 스크롤되면 사라짐.

### D.2 변경
- 고정 헤더 래퍼(`:772`)의 **첫 자식**으로 **풀폭 얇은 초록 진행바(~4px)** 추가. fill 폭 = `totalSets>0 ? doneSets/totalSets*100% : 0`. 항상 보임.
- 스크롤 영역의 **두꺼운 진행바 div(`:797-799`)는 제거**. 라벨 + "N/M 세트" 숫자줄(`:790-796`)은 유지.
- 결과 = 사용자가 고른 시안(맨 위 얇은 바 고정 + 숫자줄 스크롤).

### D.3 엣지
- 풀폭(컨테이너 패딩 무시)으로 자연스럽게. reduced-motion 무관(폭 전환만, 기존 progressbar transition 재사용 가능).

---

## E. 운동 중 세트 되돌리기(체크 탭) + 세트 삭제

### E.1 현재 상태
- 완료 세트(`CompletedSetRow`)는 무게·횟수 인라인 수정만 가능, **체크 취소·삭제 둘 다 없음**.
- "세트 삭제"는 활성 '다음' 세트의 ⋯ 메뉴에만 있음(`Workout.tsx:897-908`, `sets.length>1`일 때).

### E.2 변경
- **되돌리기 = 완료 세트의 체크(✓) 탭**: `CompletedSetRow`의 `setdot done`(✓)·`setdot skip`(건너뜀)·드롭 세트의 체크 영역을 **버튼화** → `onUndo(ei,si)` 호출.
  - 새 핸들러 `uncompleteSet(ei, si)`: `sets[si] = null`, `drafts[si] = { weight: rec.weight, reps: rec.reps, ...(rec.drops ? {drops: rec.drops} : {}) }`로 기록값 시드(재입력 쉬움). **휴식 타이머는 건드리지 않음**(단순 정정).
  - 접근성: `aria-label="완료 취소(되돌리기)"`.
- **세트 삭제 = ⋯ 메뉴**: 완료 세트 줄에도 ⋯ 메뉴 추가, 항목 "세트 삭제" → 기존 `removeSet(ei,si)` 재사용. `sets.length>1`일 때만(마지막 1세트 보호).
  - 메뉴 단일 오픈 유지를 위해 기존 `setMenu`(키 `${ei}:${si}`) 상태를 `CompletedSetRow`에 내려 공유. 완료 세트의 si는 활성 nextIdx와 겹치지 않아 키 충돌 없음.

### E.3 `CompletedSetRow` 신규 props
```ts
onUndo: () => void
onDelete?: () => void        // 삭제 불가(마지막 1세트)면 undefined
menuOpen?: boolean
onToggleMenu?: () => void
```
삭제 가능 여부·메뉴 토글은 부모(`Workout.tsx`)에서 주입.

### E.4 엣지
- 드롭/건너뜀 세트도 ✓ 탭으로 되돌림(드롭은 drops 복원).
- 되돌린 세트가 첫 미완료가 되면 자연히 '다음' 활성 세트가 됨(기존 `nextIdx = findIndex(null)` 로직).
- 삭제로 인덱스가 바뀌어도 기존 `removeSet`의 sets/drafts 동시 필터로 정합 유지.

---

## 손대는 파일 / 테스트

| 파일 | 변경 |
|---|---|
| `src/types.ts` | `Settings`에 `recDeclineStreak?`, `recNeverAskDisable?` |
| `src/screens/Workout.tsx` | streak 로직·끄기 팝업·`uncompleteSet`·진행바 이동·모달 수락/거절 배선 |
| `src/components/StartSuggestModal.tsx` | 행 체크박스·선택 상태·버튼 2종 |
| `src/screens/RoutineEdit.tsx` | 이름 탭→종목 변경, 세부 설정의 종목변경 제거 |
| `src/components/CompletedSetRow.tsx` | ✓ 탭 되돌리기·⋯ 세트 삭제 |
| 각 `*.test.tsx/ts` | 신규/회귀 테스트 |

### 테스트 관점(요지)
- A: 거절 3연속→팝업 1회·streak 리셋; 수락이 streak 리셋; "계속 받을게요"→이후 영구 미표시; "꺼주세요"→`suggestWeight=false`.
- B: 0개 선택→primary 비활성, "추천 없이 시작"=거절; 일부 선택 적용→선택분만 무게 반영·나머지 원래값; 수락이 streak 리셋.
- C: 이름 탭→picker 표시, 종목 교체 후 세트/무게 보존; 세부 설정엔 종목변경 없음.
- D: 진행바가 고정 헤더 안에 있고 스크롤 후에도 존재; 두꺼운 바 제거·숫자줄 유지.
- E: ✓ 탭→해당 세트 null·draft 시드; ⋯ 세트 삭제→세트 제거; 마지막 1세트는 삭제 불가.

## 비목표 (이번 배치 제외)
- 세트별 무게 루틴/자유운동 추천 확장(현행 유지).
- 자동 적용(추천은 계속 "제안만").
- 끄기 팝업 외 추가 코치마크(필요 시 별도).
