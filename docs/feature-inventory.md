# FitMate 전체 기능 명세 (코드 기반)

> 작성: 2026-06-17 · 코드베이스 전 파일 정독 기반(추측 없음, file:line 인용). 화면·로직·데이터·컴포넌트·유틸 전부 포함.

## 0. 개요

- **무엇**: 무료·로컬우선·계정 없는 **iPhone PWA 운동 기록 앱**(한국어). 루틴을 만들어 따라 하거나, 루틴 없이 그때그때 운동을 담아 기록한다.
- **기술 스택**: React 19 + TypeScript + Vite, 상태 저장은 **Dexie(IndexedDB)** — 서버·로그인 없음. 라우팅은 **HashRouter**(정적 호스팅 호환). 휴식 알림은 서비스워커 + Web Notification.
- **3대 축**:
  1. **기록** — 루틴/자유 운동의 세트별 무게·횟수 기록, 자동 저장, 캘린더 조회.
  2. **운동과학 기반 무게 제안** — 1RM 추정(기록·수동·신체정보) → 목표별 처방, 점진 증량(2-for-2), 디트레이닝 감량. 시작 시 변화가 있을 때만 모달로 제안(결정은 사용자).
  3. **데이터 소유** — 모두 폰에 저장, 영속 저장 요청, 복사/파일/붙여넣기로 기기 간 간편 이동.
- **온보딩**: 코치마크 투어(홈/루틴/세션/기록) + 1분 데모 체험.

---

## 1. 라우팅 맵 (`App.tsx:14-25`, HashRouter)

| 경로 | 화면 |
|---|---|
| `/` | 홈 (Home) |
| `/routines` | 루틴 관리 목록 (Routines) |
| `/routine/new` | 루틴 만들기 (RoutineEdit) |
| `/routine/:id` | 루틴 편집 (RoutineEdit) |
| `/recommended` | 추천 루틴 (Recommended) |
| `/workout` | 자유 운동/루틴 진행 (Workout) |
| `/session/:routineId` | 루틴 세션 진행 (Session) |
| `/history` | 기록 (History) |
| `/settings` | 설정 (Settings) |
| `/one-rm` | 1RM 관리 (OneRmManage) |

부팅(`main.tsx:9-18`): `ensureSettings()` → `ensureDefaultExercises()` → `requestPersistentStorage()` 모두 fire-and-forget, 이후 `React.StrictMode` + `HashRouter`로 `<App/>` 렌더.

---

## 2. 화면별 기능

### 2.1 홈 (Home.tsx)
앱 진입점. 운동 시작·루틴 만들기·체험·코치마크.
- **상단바**: `FitMate` 제목 · `↻ 완전 새로고침`(`hardRefresh()`) · `기록`(/history) · `설정`(/settings).
- **▶ 운동 시작** 버튼(크게) → `/workout`. 하단 안내: "누르면 내 루틴을 골라 시작하거나, 루틴 없이 그때그때 한 운동을 기록할 수 있어요."
- **체험 진행 배너**(조건: 체험 루틴 존재 & 미완료): `이어하기`(/session/데모id) · `체험 그만두기`(`endDemo()`).
- **빈 상태 카드**(조건: 내 루틴 0 & 체험 없음): 안내 + `🧪 1분 체험으로 사용법 배우기`(`startDemo()` → /session).
- **+ 루틴 만들기** → `/routine/new`.
- **데모 완료 판정**: 데모 루틴 세션이 2개(어제 가짜기록 1 + 사용자 완료 1) 이상이면 `demoDone`.
- **코치마크**: `HOME_TOUR`(환영→운동시작→루틴만들기→기록→설정 5단계). `demoDone`이면 `DEMO_END_TOUR`(기록 저장됨→핵심은 기록→체험 끝, 완료 시 `endDemo()`).

### 2.2 루틴 관리 목록 (Routines.tsx)
설정에서 진입하는 루틴 목록. 상단 `루틴 관리` + `닫기`(/settings).
- 설명 분기: 루틴 0이면 "아직 루틴이 없어요. … 루틴 없이 운동을 끝내면 그 날짜의 루틴이 자동으로 만들어져요.", 있으면 "루틴을 누르면 이름·운동·무게를 바꾸거나 삭제할 수 있어요."
- 루틴 카드(체험 루틴 제외): 이름 + `N개 운동` + `편집` 배지 → 클릭 시 `/routine/{id}`.
- 하단 `+ 루틴 만들기` → `/routine/new`.

### 2.3 루틴 만들기/편집 (RoutineEdit.tsx)
신규/기존 루틴의 이름·운동·무게·횟수·세트·순서 편집.
- 상단: 제목(편집/만들기) + `취소`(/).
- **루틴 이름** 입력(placeholder "예: 가슴").
- **운동 목록 헤더** `이 루틴의 운동 (N)`; 비면 안내.
- **운동 카드**(순서대로): 운동명 버튼(탭 시 그 카드 아래 `운동 바꾸기` 검색 픽커 인라인) + `부위 · 장비 · 종목 변경 ▾`; `↑`/`↓` 순서 이동(끝이면 disabled); `삭제`(small danger). 무게(맨몸은 숨김)·횟수·세트 `NumberField`.
- **+ 운동 추가**(primary, 카탈로그 비면 disabled) → 검색 픽커(`pickerFor='add'`). 픽커 열리면 추가 버튼 숨김.
- **종목 변경/추가 제외 규칙**: 추가 시 이미 담긴 전체 제외; 종목 변경 시 다른 카드에 담긴 것만 제외(자기 자신 허용). 맨몸으로 교체 시 `targetWeight=0` 초기화.
- **직접 추가**: 픽커의 `onCreate`(`createAndAdd`)로 새 운동 생성(맨몸이면 incrementKg 0, 아니면 `incrementForMuscle`) 후 즉시 담고 픽커 닫음.
- **추천 루틴에서 가져오기**(조건: 신규 & 운동 0): `⭐` 버튼 → `/recommended`.
- **저장**: 이름 빈 값/운동 0 검증(alert), 신규면 order=루틴개수, `saveRoutine` 후 `/`. **삭제**(편집 모드만): confirm 후 `deleteRoutine`.
- **코치마크** `ROUTINE_TOUR`(루틴 이름→운동 추가(검색·칩 안내)→저장 3단계).

### 2.4 추천 루틴 (Recommended.tsx)
유명 보디빌더 11개 루틴을 내 루틴으로 가져오기.
- 상단 `추천 루틴` + `홈`. 설명: "유명 보디빌더들의 대표 루틴이에요. … 무게는 추가한 뒤 내 수준에 맞게 직접 입력해요."
- 카드: 보디빌더명 + 태그라인 + `<details>`로 운동 목록(이름/회×세트) 펼침 + `+ 내 루틴에 추가`.
- 추가: `busy` 중복 방지 → `importRoutines([rec.routine])` → 성공 시 안내 alert + `/routine/{id}`(편집으로 이동해 무게 입력 유도), 실패 시 alert + busy 해제. 추가 중 모든 버튼 disabled.

### 2.5 자유 운동/루틴 진행 (Workout.tsx)
루틴 선택 또는 운동 낱개 추가로 자유 기록. 앱 닫아도 진행 유지, 종료 시 세션·루틴 자동 저장.
- **진입/복원**: `listExercises/listRoutines/listAllSessions/getSettings` 병렬 로드. 운동별 **최근 수행 무게·횟수(`lastPerf`)** 맵 구축(날짜 오름차순 훑어 최신 최고무게). `localStorage['health:freeWorkout']` 진행상태 있으면 복원(+타이머 재개). 없으면 URL `?routine=id`로 바로 시작.
- **자동 저장**: work/routine/타이머 변경 시 localStorage 저장. 자유 & 운동 0이면 키 삭제.
- **빈 화면**: 안내(루틴 유무 분기) + "내 루틴" 카드 목록(`▶ 시작` → `importRoutine`) + "루틴 없이 시작 → ＋ 운동 하나씩 담기".
- **시작 제안 모달**(StartSuggestModal): 루틴 시작 시 `buildStartSuggestions`로 올림/내림 운동이 있으면 모달. `이대로 시작`(수정 무게 적용, 0이하는 원래 유지) / `원래 무게로 시작`.
- **운동 추가/종목 변경**: 검색 픽커(ExercisePicker). 추가=`pickerFor='add'`(담긴 것 제외), 종목 변경=카드 아래 인라인(세트 기록이 하나라도 있으면 변경 불가). 새 운동 직접 생성 지원. 추가 시 `unlockAudio()`+`requestNotifyPermission()`.
- **루틴 가져오기**: 진행 중이면 모달 없이 안 담긴 운동만 합치기(자유였으면 루틴 id/이름 승계); 비어있으면 `startRoutine` 경로. 자유+루틴존재일 때만 `📋 루틴 가져오기`(RoutinePicker).
- **세트 행(SetRow)**: 맨몸은 무게 입력 없음. 미완료 세트 기본값은 직전 done/modified 세트 무게·횟수 이어받음(없으면 target). `✓` 기록 → target과 같으면 `done`, 다르면 `modified`, 체크 시 휴식 타이머 시작. `✕`(세트 2개 이상일 때) 삭제, `되돌리기`(null 복원, 타이머 미시작), `＋ 세트 추가`.
- **휴식 타이머**: 타이머 바(남은초 · `+30초` · `건너뛰기`). 완료 시 `playBeep()`+`vibrate()`+(숨김이면)`notifyRestDone()`. 복귀 시 `clearRestNotification()`.
- **종료(finish)**: 운동별 뒤쪽 빈 세트 제거, 한 세트도 없는 운동 제외, 중간 null은 `finalizeSets`로 `skipped` 채움. 전부 비면 confirm 후 나감. 자유면 "YYYY년 M월 D일 루틴"(중복 시 (2),(3)…)으로 루틴 저장 후 그 id로 세션 저장. 종료 후 홈.
- **나가기(quit)**: 기록 있으면 confirm, 없으면 바로 홈.
- 진행 카운터 `doneSets/totalSets 세트`. 제목: 루틴명 / "자유 운동" / "운동 시작".

### 2.6 루틴 세션 진행 (Session.tsx)
`/session/:routineId`로 특정 루틴을 단계적으로 진행.
- **단계**: `loading`(루틴 없으면 홈) → `start`(목표/무게 확인) → `active`(세트 체크).
- **복원**: `localStorage['health:activeSession']` 있고 같은 루틴이면 바로 active(+타이머 재개).
- **start**: 운동별 무게(`targets[i]`, 맨몸은 "맨몸 · 횟수만") + 회×세트 표시. `운동 시작` → unlockAudio/notify 후 active, work를 targets로 초기화. 데모 루틴이면 `DEMO_TOUR`.
- **active**: 세트 행 = 무게(맨몸 제외)+횟수 입력(기본값은 target 고정, Workout과 달리 이어받지 않음). `✓` 기록(done/modified, 타이머 시작), `건너뛰기` = **현재 세트부터 끝까지 일괄 skipped**, `되돌리기`(null). 세트 추가/삭제·운동 삭제·종목 변경 **없음**.
- **종료(finish)**: 모든 운동을 세트 그대로 변환(빈 운동 제외 없음), 세션 저장 + **루틴 targetWeight를 오늘 무게로 갱신**(다음에 반영) 후 홈. **나가기**: confirm 없이 홈.
- **코치마크** `SESSION_TOUR`(세트 완료→건너뛰기→운동 종료).

### 2.7 기록 (History.tsx)
세션을 캘린더/일별 상세로 조회(읽기 전용). `useLiveQuery`로 실시간 구독.
- 기본 선택일 = 가장 최근 기록일(없으면 오늘). 월 네비(◀︎/▶︎).
- **캘린더 셀**: 날짜 + 운동 태그(세션 1~2개는 루틴명, 3개+는 2개+`+N`). 루틴명: 0→"자유 운동", 삭제됨→"(삭제된 루틴)". 셀 클릭으로 선택.
- **일별 상세**: 세션 없으면 "이날은 운동 기록이 없어요." 세션 카드 = 루틴명 + 시각, 운동별 목표(`목표 …kg·…회×…세트`) + 세트칩(`skipped`=건너뜀, 그 외 무게·횟수). 같은 날 여러 세션은 시간 오름차순.
- 기록이 있을 때만 `HISTORY_TOUR`(기록 안내→달력→다른 달→상세).

### 2.8 1RM 관리 (OneRmManage.tsx)
운동별 수동 1RM 입력/해제(맨몸 제외).
- 상단 `1RM 관리` + `설정`. 안내: "… 몰라도 돼요 — 기록으로 자동 추정… 맨몸 운동은 제외돼요."
- 카드: 운동명 + 부위·장비 + `내 1RM(kg) · 비우면 자동 추정` `NumberField`. 값>0이면 `manualOneRm` 저장, ≤0이면 `undefined`(자동추정 복귀). 즉시 DB 반영(피드백 UI 없음).

### 2.9 설정 (Settings.tsx)
내 정보·목표, 루틴, 운동, 앱·데이터 관리.
- **훈련 목표**: 근비대/근력/근지구력 라디오 → `저장`(`saveSettings` + alert). "무게 제안을 이 목표에 맞춰 계산."
- **신체정보(선택)**: 성별/키/몸무게/골격근량/나이(`NumberField`, 0이면 undefined) → 저장. "처음 해보는 운동의 시작 무게를 대략 잡아줄 뿐. 기록 쌓이면 기록 우선."
- **1RM 관리**: `🏋️ 운동별 1RM 입력 열기` → `/one-rm`.
- **루틴 관리**: `📋 루틴 관리 열기` → `/routines`.
- **루틴 가져오기(AI)**: `① AI 프롬프트 복사`(`ROUTINE_IMPORT_PROMPT`) + `프롬프트 보기`(details), `② JSON 붙여넣기` textarea / 파일 → `JSON으로 루틴 추가`(`importRoutinesJson`, "루틴 N개를 가져왔어요").
- **기본 휴식 시간**: 초 `NumberField` → 저장.
- **앱**: `↻ 완전 새로고침`(`hardRefresh`, 기록 유지), `📖 처음 사용 안내 다시 보기`(`resetAllTours`), `🧪 사용법 체험(1분 데모)`(`startDemo`→/session), `버전 {__BUILD__}`.
- **데이터 옮기기·백업**: "기록은 이 폰에 저장돼요. 폰을 바꿀 땐 내보내서 새 폰에서 가져오면 그대로 옮겨져요." → `복사하기`(클립보드, `doCopyExport`)·`파일로 내보내기(JSON)`(`doExport`)·`마지막 백업: {N일 전/아직 안 함}`·`② 새 폰에서: 백업 JSON 붙여넣기` textarea + `붙여넣기로 가져오기`(`doImportPaste`)·파일 가져오기. 가져오기는 모두 **전체 교체**(confirm + `endDemo` 선행 + `importJson`).

---

## 3. 공용 컴포넌트

### NumberField
숫자 입력 래퍼. props: `value, onChange, placeholder='0', decimal?, ariaLabel?`. `value===0`이면 빈칸 표시(0이 안 지워지는 문제 방지), 포커스 시 전체 선택, `inputMode` decimal/numeric 분기.

### CoachMarks
코치마크/스포트라이트 투어. props: `tourId, steps, always?, onFinish?`. `target`(`data-tour`) 없으면 중앙 환영 카드. 대상 못 찾으면 그 단계 스킵. 스포트라이트(+6px), 말풍선 아래/위/하단고정 자동 배치, 너비 `min(320, vw-32)`. `always=false`면 완료 시 `markTourSeen`. 배경 클릭=다음, `role=dialog`.

### StartSuggestModal
시작 무게 제안 모달. props: `rows, onAccept(weightById), onKeep`. 각 행: `baseWeight → ▲(녹)/▼(주황) [무게입력]` + 이유, `lowConfidence`면 `참고` 뱃지. `이대로 시작`=수정 무게 맵 전달, `원래 무게로 시작`=`onKeep`.

### ExercisePicker
검색바+부위칩 운동 고르기. props: `catalog, excludeIds, onPick, onClose, title='운동 고르기', onCreate?`. 검색 부분문자열 + 부위칩(전체+6, 재클릭 해제) AND. 결과 없을 때 안내 문구. `onCreate` 있으면 `+ "검색어" 직접 추가` → 이름(검색어 prefill)·부위·장비 입력 폼 → `onCreate`.

---

## 4. 로직 계층 (운동과학 엔진 등)

### 상수 (suggestionConstants.ts)
- 1RM: Epley 계수 `0.0333`, 추정용 최대 reps `10`, 데드리프트 보정 `×1.1`, lowConfidence 분리근 `['이두','삼두']`.
- 처방(`PRESCRIPTION`): strength 85%·5회 / hypertrophy 72%·10회 / endurance 60%·15회.
- 점진증량 연속 달성 `2`(2-for-2).
- 디트레이닝: 유예 `21일`, 주당 감량 `2.5%`, 최대 `−20%`.
- 신체 1RM 배수(`BODY_MULT`) 부위×성별, 골격근 보정(`SMM_REF_RATIO` male .45/female .36/neutral .40, 민감도 2.0, 캡 ±10%).

### oneRepMax.ts — 1RM 추정(우선순위)
`epleyOneRm(w,reps)=w×(1+0.0333×reps)`(reps≤1이면 w). `resolveOneRm`: ① 수동(`manualOneRm>0`, 신뢰) → ② 기록 Epley(reps≤10 세트 중 최댓값, 데드 ×1.1; 분리근/세트없음=lowConfidence) → ③ 신체정보 추정(lowConfidence) → ④ null.

### prescription.ts — 1RM→목표
`roundToIncrement(w,inc)=round(w/inc)×inc`(최소 inc, 부동소수 정리). `prescribe(goal,oneRm,inc)`: `weight=round(oneRm×pct)`, reps=상수.

### progression.ts — 점진 과부하
`representativeWeight`=스킵 제외 세트 중 최빈 무게(동률은 높은 쪽). `metTarget`=세트수 일치 & 전부 스킵아님 & 무게·횟수 ≥ 목표. `shouldRaise`=최신 2세션 모두 metTarget.

### detraining.ts — 휴식 감량
`elapsedDays`. `detrainFactor(days)`: ≤21이면 1.0; 초과 시 `1 − min(0.2,(ceil(days/7)−3)×0.025)`. 예: 28일→0.975, 11주+→0.8.

### bodyEstimate.ts — 신체정보 1RM 거친 추정
`bodyWeightKg` 없으면 null. `bw×BODY_MULT[muscle][sex|neutral]`, 골격근량 있으면 `factor=clamp(1+(ratio−ref)×2.0,0.9,1.1)` 곱. 항상 lowConfidence 취급.

### suggest.ts — 다음 목표 무게 종합 제안
운동별: ① 맨몸→0(none) ② 기록 있음→base=직전 대표무게; 디트레이닝(factor<1)→감량(lowered, 'detraining') / `shouldRaise`→top+inc(raised, 'progression') / 유지(base, base<직전목표면 lowered) ③ 기록없음+1RM→`prescribe`('prescription', 신체기반/저신뢰 안내) ④ 신호없음→0(none). `pctLabel`로 이유 문구.

### startSuggestions.ts — 시작 모달 행
`suggestNextTargets` 중 `raised||lowered`만 필터. `baseWeight` 우선순위: 직전세트 대표무게 → lastPerf → 루틴 target. "예전 최고가 현재보다 높아 제안이 낮아 보이는 모순" 방지.

### finalize.ts
`finalizeSets`: null 세트를 `{skipped,0,0}`으로 채움.

### calendar.ts
`dateKey`(로컬 YYYY-MM-DD), `sessionDateKey`(ISO→로컬키), `monthCells`(일요일 시작 7열, 앞 빈칸 null).

### routineImport.ts — AI 루틴 JSON 파싱
스마트따옴표 정규화 → 코드블록/잡텍스트 제거 → JSON.parse. `{routines:[]}` 또는 배열 허용. 루틴 name·exercises 검증, 운동 muscle/equipment 미지원 값은 가슴/freeweight로 보정, 숫자/"60kg" 허용(fallback 0/10/3). `ROUTINE_IMPORT_PROMPT` 상수 포함.

### backup.ts
`serializeBackup`(pretty JSON), `parseBackup`(exercises/routines/sessions/settings 배열 검증, 없으면 throw). `BackupData{version, ...}`.

**의존**: suggestionConstants ← prescription/oneRepMax/detraining/bodyEstimate/progression; bodyEstimate←oneRepMax; (oneRepMax,prescription,detraining,progression)←suggest←startSuggestions. calendar/routineImport/backup/finalize 독립.

---

## 5. 데이터 모델·저장

### 타입 (types.ts)
- `Equipment`=freeweight|machine|bodyweight, `Muscle`=가슴|등|어깨|이두|삼두|하체, `TrainingGoal`=strength|hypertrophy|endurance, `Sex`=male|female, `SexKey`=+neutral, `SetStatus`=done|modified|skipped.
- 상수: `TRAINING_GOAL_LABELS`, `MUSCLES`, `EQUIPMENTS`, `EQUIPMENT_LABELS`(프리웨이트/머신/맨몸), `FREE_ROUTINE_ID=0`, `DEFAULT_SETTINGS{id:1, defaultRestSeconds:90, goal:'hypertrophy'}`.
- `incrementForMuscle`: 하체 5, 나머지 2.5(kg).
- 인터페이스: `Exercise{id?,name,equipment,muscle,incrementKg,isolation?,manualOneRm?}`, `RoutineExercise{exerciseId,targetWeight,targetReps,targetSets,restSeconds}`, `Routine{id?,name,order,exercises[]}`, `SetRecord{status,weight,reps}`, `SessionEntry{exerciseId,targetWeight,targetReps,targetSets,sets[]}`, `Session{id?,routineId,date(ISO),entries[],note}`, `Settings{id?,defaultRestSeconds,goal,sex?,heightCm?,bodyWeightKg?,skeletalMuscleKg?,ageYears?}`.

### DB (db.ts) — `health-routine-db`
- 테이블: exercises/routines/sessions/settings.
- v1 인덱스: exercises `++id,name` / routines `++id,order` / sessions `++id,routineId,date` / settings `id`.
- v2: exercises `++id,name,muscle,equipment`로 확장. 업그레이드 시 구 레코드 `kind→equipment`(bodyweight/freeweight), `bodyPart→muscle`(하체/가슴) 매핑 후 구 필드 삭제, settings 구 increment 필드 삭제.

### 저장소 (repo.ts)
- 설정: `ensureSettings`(없으면 기본 put), `getSettings`(없으면 기본 반환·쓰기X), `saveSettings`(id 1 강제).
- 운동: **`ensureDefaultExercises`(이름기준 머지 시드)** — 빠진 운동만 bulkAdd, 이름 같고 isolation 비어있던 기존 운동만 isolation 보강(increment·커스텀 보존). `addExercise`/`listExercises`/`updateExercise`.
- 루틴: `saveRoutine`(upsert), `getRoutine`, `listRoutines`(order 정렬), `deleteRoutine`.
- 세션: `getLatestSession`, `listSessions`(최신순), `listAllSessions`, `addSession`, `countSessions`, `deleteSessionsForRoutine`.
- 백업: `exportAll`/`exportAllJson`(version 1, 4테이블), `importAll`/`importJson`(트랜잭션 내 4테이블 clear 후 bulkAdd = **전체 교체**).
- 루틴 가져오기(추가): `importRoutines`(운동 이름 소문자 매칭 재사용, 없으면 생성; order=기존수+i; 루틴 중복 체크 없이 추가), `importRoutinesJson`.

### 기본 운동 카탈로그 (defaultExercises.ts) — 총 81개
`Seed=[name,muscle,equipment,isolation]`, incrementKg=맨몸 0/그 외 `incrementForMuscle`.
| 부위 | 총 | 컴파운드 | 고립 |
|---|---|---|---|
| 가슴 | 15 | 10 | 5 |
| 등 | 17 | 14 | 3 |
| 어깨 | 14 | 7 | 7 |
| 이두 | 10 | 0 | 10 |
| 삼두 | 10 | 3 | 7 |
| 하체 | 15 | 11 | 4 |
| **합계** | **81** | **45** | **36** |
(개별 운동명은 코드 참조 — 벤치프레스·데드리프트·백스쿼트 등 한국 헬스장 상용 종목.)

### 추천 루틴 (recommendedRoutines.ts) — 11개
`RecommendedRoutine{bodybuilder, tagline, routine(ImportRoutine, weight 0 시드)}`. 아놀드/로니 콜먼/톰 플라츠/도리안 예이츠/제이 커틀러/필 히스/크리스 범스테드/프랭크 제인/리 헤이니/빅 라미/박재훈. 운동명은 카탈로그와 동일(테스트 검증).

---

## 6. 유틸·훅·부팅

### lib/sound.ts
AudioContext 싱글턴. `unlockAudio()`(사용자 제스처에서 언락, iOS 필수), `playBeep()`(880Hz 0.25s), `vibrate(400)`(iOS는 미지원). iOS `interrupted` 상태면 resume.

### lib/notify.ts
휴식 끝 시스템 알림. `requestNotifyPermission()`(default일 때만 요청), `notifyRestDone()`(권한·SW 있고 앱이 숨김일 때만 `휴식 끝! 💪`, tag로 중복방지/renotify), `clearRestNotification()`(복귀 시 잔류 정리). SW 3초 타임아웃, 알림 탭 복귀는 `public/sw-notify.js`.

### lib/demo.ts
체험. `DEMO_KEY`, `DEMO_WEIGHT=40`. `startDemo()`(동시호출 방지) → endDemo 후 체험 루틴(벤치 40kg×10×2, 휴식 30s) + 24시간 전 가짜 완료 세션 생성 + 플래그 저장. `getDemoRoutineId`, `endDemo()`(세션·루틴·플래그 흔적 삭제).

### lib/refresh.ts
`hardRefresh()`: SW 등록 해제 + 캐시 전부 삭제 후 `location.reload()`. IndexedDB(기록)는 보존.

### lib/tour.ts
`health:tour:{id}` 플래그. `isTourSeen`(localStorage 실패 시 true로 간주해 재노출 방지), `markTourSeen`, `resetAllTours`(전 투어 키 삭제).

### lib/persist.ts
`requestPersistentStorage()`: `navigator.storage.persist()` best-effort(이미 영속이면 스킵, 미지원/실패 조용히 무시). 저장소 임의 축출 방지.

### lib/backupStatus.ts
`health:lastBackupAt`(localStorage, 백업 JSON엔 미포함). `markBackedUp`, `getLastBackupAt`, `backupAgeLabel`(null/파싱실패→"아직 안 함", 0일→"오늘", 그 외 "N일 전").

### hooks/useRestTimer.ts
**종료 timestamp 기준** 휴식 타이머(백그라운드/재시작에도 정확). `start/resume/skip/addTime`, 0.5초 인터벌, `left<=0`이면 `onComplete`. `resume`은 미래 시각만 재개. `visibilitychange`로 복귀 시 보정(이미 지났으면 즉시 완료→비프). StrictMode 이중실행 안전.

### main.tsx
부팅: ensureSettings → ensureDefaultExercises → requestPersistentStorage(모두 void) → StrictMode + HashRouter + App.

---

## 부록: 핵심 동작 흐름 요약
- **루틴 따라 운동**: 홈 ▶운동시작/루틴 시작 → (변화 있으면)무게 제안 모달 → 세트 ✓체크(휴식 타이머 자동) → 종료 시 세션 저장 + 루틴 무게 갱신.
- **자유 운동**: 운동 하나씩 담기(검색·직접추가) → 기록 → 종료 시 "오늘 날짜 루틴"으로 자동 저장.
- **무게 제안 엔진**: 기록 우선(점진증량 2-for-2 / 디트레이닝 감량 / 유지), 기록 없으면 1RM 처방(수동>기록Epley>신체추정). 결정은 항상 사용자.
- **데이터 이동**: 설정 → 복사하기/파일 내보내기 → 새 폰에서 붙여넣기/파일로 전체 교체. 전부 폰 저장 + 영속 요청.
