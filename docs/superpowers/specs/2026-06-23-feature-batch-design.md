# FitMate 기능 배치 설계 (2026-06-23)

- **상태**: 사용자 승인 완료 → 구현 진행
- **브랜치**: `feat/feature-batch-2026-06-23`
- **제약(불변)**: ① 코드 수정 최소 ② 기존 기능 그대로 작동 ③ UI/UX는 기존 흐름과 비슷
- **베이스라인**: 239 테스트 통과(38 파일). 모든 변경은 기존 테스트 녹색 유지 + 신규 테스트 추가.
- **근거 보고서**: `docs/research/2026-06-11-strength-science-formulas.md`(§C ACSM 2-10%·NSCA 2-for-2, §E 컴파운드>고립) + 2026-06-23 딥리서치 2회(증량폭·의사결정·기록기반 알고리즘, 적대적 검증).

이 문서는 7개 항목의 설계다. 핵심·최난도는 **1번(점진적 과부하)** 이고 나머지는 비교적 표면적이다.

---

## 1. 점진적 과부하 — 기록 기반 자가학습 더블 프로그레션 ⭐

### 1.1 문제 / 철학
- **현재 버그**: `metTarget`(progression.ts:18)이 `reps >= targetReps`(단순 달성)만 보고 2세션 연속이면 증량 → 여유 없어도 올림. 게다가 증량폭이 `하체5/그외2.5`로 `isolation` 플래그를 무시.
- **사용자 결정**: 세션에 저장된 `targetReps/targetWeight`는 **자유운동에선 "지난번 한 값"으로 자동 시드된 가짜**라 판정에 쓰면 안 됨. → **실제 기록(weight×reps×status)과 날짜로만** 판정. 운동별로 **내 과거 증량 시점의 반복수를 학습**해 기준으로 삼는다. 전부 **제안만**(자동 적용 X), 자유·루틴 동일.

### 1.2 핵심 동작 (사용자 관점)
운동별로 "내가 과거에 무게를 올렸던 시점의 반복수" = **학습된 천장**. 같은 작업무게에서:

| 기록 흐름 | 분기 | 제안 |
|---|---|---|
| 반복수 상승 중 | build | "무게 그대로, 반복수 더(목표 N회)" |
| 천장 부근 정체(2세션) | bump | "이 무게 정복 → +증량, 횟수 리셋" |
| 반복수 하락(2세션) | deload(decline) | "약 10% 낮춰 폼 다지기" |
| 기준보다 한참 낮은 채 정체 | deload(stuck) | "살짝 낮춰 반복수부터" (너무 무거움) |
| 오래 쉬고 복귀(중간 공백) | deload(returned) | "가볍게 다시" (정직한 문구) |
| 증량 이력 없음 | cold-start | 훈련목표+2회 임시 기준, ⚠ lowConfidence |
| 장기 휴식 후 첫 운동 | detraining(기존) | 직전 무게의 P%로 (변경 없음, 먼저 작동) |

**노이즈 내성**: 세션 대표 반복수는 작업무게 세트들의 **중앙값**(한 세트 망쳐도 안 흔들림), 증량·하락 게이트 모두 **±1회 슬랙**, **2세션 연속**이라야 판단.

### 1.3 상수 (`suggestionConstants.ts`에 추가)
```ts
export const PROGRESSION_WINDOW = PROGRESSION_CONSECUTIVE // = 2, 기존 재사용
export const COLD_BUFFER = 2          // 콜드스타트 천장 = 목표상한 + 2
export const REP_TOL = 1              // ±1회 흔들림 허용(증량·하락 대칭)
export const STUCK_GAP = 3            // r0 ≤ 목표상한−3 이고 정체 → 너무 무거움
export const DELOAD_PCT = 0.10        // 디로드 −10%
export const MAX_BUMP_STEPS = 3       // 천장 학습: 증가가 inc*3 초과면 오타로 폐기
export const CEILING_RECENT_DAYS = 45 // 이 일수 넘은 증량 이벤트는 천장 표본 제외
export const CEIL_MIN = 3, CEIL_MAX = 30 // 천장 안전 클램프
export const WEIGHT_EPS = 0.5         // "같은 무게" 절대 epsilon(kg), min(0.5, 0.49*inc)로 사용
```

### 1.4 신규 헬퍼 (`progression.ts`, 순수함수 ~95줄)
`representativeWeight`/`metTarget`/`shouldRaise`는 **그대로 둠**(1RM·기존 테스트 의존, 기존 데드코드 유지 원칙).

- `workingWeight(sets)` — 작업무게. **빈도 ≥2인 최빈 무게**, 모두 다르면(피라미드/탑싱글) **중앙값**(최댓값 아님 → 단발 헤비싱글이 작업무게 납치 방지). skipped 제외.
- `sessionReps(entry, inc)` — 작업무게 부근(±band) 세트 reps의 **중앙값**(MIN 아님). 드롭세트는 `set.reps`=최상단 드롭이라 그대로. 없으면 null.
- `learnCeiling(history, inc, goalTop)` → `{ceiling, lowConfidence}` — 시간순 인접쌍 스캔, `cur.w ≥ prev.w + inc − band`(진짜 1증분↑) & `≤ MAX_BUMP_STEPS*inc`(오타 제외) & gap ≤ 45일이면 **직전(OLD) 무게의 reps**를 천장 표본. ≥4개면 1상·1하 트림 후 중앙값, `[goalTop−2, goalTop+6]`·`[3,30]` 클램프. 표본 0 → `goalTop+COLD_BUFFER`, lowConfidence. 표본 1 → lowConfidence.
- `sameWeightRun(history, inc)` — 최신부터 같은 작업무게 이어지는 reps(최신우선), band 밖이거나 null이면 멈춤.
- `decideProgression(history, inc, goalTop, nowMs)` → `Decision`(`deload|bump|build`). 우선순위: **decline → stuck-low → bump → build**.
  - decline: `run≥WINDOW && r0 < r1 − REP_TOL` (중간 공백 >45일이면 reason `returned`, 아니면 `decline`)
  - stuck-low: `r0 ≤ r1+REP_TOL && r0 ≤ goalTop − STUCK_GAP` → `stuck`
  - bump: `r0 ≤ r1+REP_TOL && r0 ≥ ceiling − REP_TOL` → `weight = roundToIncrement(base+inc)`, `repsReset = max(goalTop−2, floor(ceiling*0.6))`
  - build: 그 외. deload 무게는 항상 `max(inc, min(round(base*0.9), base−inc))`(진짜 ≥1증분 하락).

### 1.5 `suggest.ts` 순서 (기존 분기 최소 교체)
`history.length>0` 블록에서 **detraining(`factor<1`) 그대로 먼저**, 그 뒤 `shouldRaise`+hold 꼬리(74–90줄)를 `decideProgression` 스위치로 교체. `exerciseSessions`에 `id` 동점 타이브레이커 추가(`b.date.localeCompare || (b.id??0)-(a.id??0)`). line 60 `representativeWeight`→`workingWeight`. `Suggestion` 모양 불변(raised/lowered/reason/lowConfidence/targetReps 재사용). `shouldRaise` import만 제거. 맨몸·1RM 경로 불변.

### 1.6 증량폭 (이미 확정, 변경 없음 + isolation 반영)
`incrementForMuscle(muscle)` → `incrementFor(muscle, isolation, equipment)`: 맨몸 0 / 고립 1.25 / 하체컴파운드 5 / 그외 컴파운드 2.5 / 머신=저장 incrementKg. **새 운동 seed 기본값일 뿐, 운동별 `incrementKg`가 최종 소스**(suggest.ts 핫패스 불변). 호출처 2곳(defaultExercises.ts, repo.ts) 기계적 교체. (별도 작은 단위 — 1.4와 독립적으로 적용 가능)

### 1.7 한국어 문구 / 엣지 / 테스트
- 문구: build/bump/deload(decline·stuck·returned)/cold-start. "반복수가 줄고 있어요"는 *실제 측정된 하락*에만(stuck·returned엔 안 씀 — 안내=실제동작 일치 원칙).
- 엣지(스트레스 12케이스 해결): 한 세트 망침(중앙값), 저반복 영구정체(stuck-low), 드롭세트, 거친 머신(절대 epsilon), 탑싱글(중앙값 작업무게), 중간 장기공백(returned), 같은날 재기록(id 타이브레이커), <2세션(build) 등.
- 테스트: `progression.test.ts`(workingWeight/sessionReps/learnCeiling/sameWeightRun/decideProgression 단위) + `suggest.test.ts`(분기별 e2e, 자유=루틴 동일, 머신 거친 증분).

> 상세 의사코드 원본: 워크플로 `record-learning-progression-design` 최종 산출물(이 문서 1.3–1.7이 그 요약·확정본).

---

## 2. 무게 추천 받기 토글 + 첫 실행 질문
- `Settings`에 `suggestWeight?: boolean`(기본 ON; `=== false`일 때만 OFF). DB 마이그레이션 불필요(싱글톤 객체).
- 첫 실행 `/guide` 상단에 **"초기 설정" 카드** 신설 → 무게 추천 받기 토글 + (3번)체성분 토글. `Settings → 개인 설정`에도 토글.
- **OFF 동작(확정)**: `buildStartSuggestions` 게이트(`suggestWeight===false ? [] : …`)로 **시작 제안 모달 안 뜸**(증량·디로드·복귀 전부 안 함). 무게는 지난번 실제값 미리채움, "지난번 OOkg" 참고표시·prefill 유지.

## 3. 체성분 운동시작 입력
- `Settings`에 `bodyLogEnabled?: boolean` + `bodyLogFields?: ('weight'|'muscle'|'fat')[]`(기본 3개). 첫 실행 카드 + 설정에서 켜고/필드 선택.
- 켜져 있으면 **운동 시작 순간(`startedAt` 세팅 전, Workout.tsx:204) 1회** 선택 필드만 있는 **스킵 가능 시트**. 한 개만/통째 건너뛰기 OK. 저장 = `addBodyMetric` + 기존 `BodyLog`처럼 최신 몸무게·골격근량을 `Settings`에 미러(1RM 추정용). 세션당 1회.

## 4. 휴식 타이머 상단 고정
- 현재 큰 원형 `RestTimerBar`(Workout.tsx:753)을 **`position: sticky; top: 0`** 래퍼로 감싸 고정. z-index 탭바(40)·모달(50) 아래(~30). 페이지가 document 스크롤이라 sticky로 충분. iOS PWA sticky 동작 확인.

## 5. 기록 메모/수정 UI 재설계
- 현재 `History.tsx`의 `SessionEditor`(지저분)를 **운동화면 컴포넌트로 교체**: 세트=`CompletedSetRow`(인라인 수정), 운동별 메모=`ExerciseMemo`(＋메모/탭 수정), 전체 메모=textarea. 저장은 기존 `updateSession(id, {entries, note})` 그대로. 메모 추가·수정 포함. 기존 `History.test.tsx` 의도(저장 동작) 유지.

## 6. 운동 기록 공유 — 보류(메모만)
- 구현 안 함. 위치만: `History.tsx` 카드 + 직렬화 함수. 별도 라운드에서.

## 7. 내보내기/붙여넣기 검증
- 구조적으로 안전: `exportAll`(repo.ts:108)이 DB 행 통째 덤프 → 새 `Settings` 필드·`bodyMetrics` 자동 포함. **버전 안 올림**(Session/SessionEntry 안 건드림). 기존 26 테스트 통과 확인됨.
- 추가: 새 `Settings` 필드(suggestWeight/bodyLogEnabled/bodyLogFields) + bodyMetrics를 채운 **왕복 테스트** 1건(`repo.test.ts` 또는 `backup.test.ts`).

---

## 검증 (구현 후, 사용자 확정)
**총 5개 에이전트** 채점, **80점 넘을 때까지 반복**:
- **전문 헬스 트레이너 3명** — 최우선: **점진적 과부하 로직이 정말 유용한지·운동과학적으로 맞게 설계됐는지**. (정체기 사용자에게 실제 도움 되는가, 무식한 증량 방지되는가, 문구가 오해 없는가)
- **앱 디자이너 1** — UI/UX 간편함(우선순위 ①).
- **앱 개발자 1** — 로직 이상(②)·부자연스러운 흐름(③)·코드 품질.
- 채점 우선순위(전체): ① UI/UX 간편 ② 로직 이상 ③ 부자연스러운 흐름. 80 미만이면 지적사항 반영 후 재채점.

## 수용 기준
1. 기존 239 테스트 + 신규 테스트 전부 통과, `tsc -b`·lint 통과.
2. 점진 로직: 1.2 표의 6분기가 의도대로(단위·e2e 테스트로 증명), 자유운동=루틴 동일.
3. 무게추천 OFF 시 제안 모달 미표시, 참고표시·prefill 유지.
4. 체성분: 설정대로 필드만, 부분입력·전체스킵 가능, 시작 1회.
5. 휴식 타이머 스크롤 중 상단 고정 유지.
6. 기록 메모 추가·수정이 운동화면과 같은 UI로 동작.
7. 내보내기→붙여넣기 왕복으로 새 필드 보존.
8. 5-에이전트 채점 80점+.
