# FitMate 다음 작업 스펙 — ⏱ 운동 시간 + 운동별 메모 + 홈 루틴행 '편집'

작성 2026-06-21. **다음 세션에서 이 문서만 보고 바로 구현할 수 있게** 정리함.
(이번 세션은 "디자인 시안만" 단계 — 코드 미변경. 시안 파일은 아래 §6.)

---

## 0. 컨텍스트 (현재 상태)

- 앱: FitMate. React 19 + Vite + TypeScript + Dexie(IndexedDB) PWA. 기기=아이폰 PWA(+안드로이드 네이티브 Capacitor 빌드 진행 중).
- 라이브: https://health-app-coral-six.vercel.app (main 푸시 시 Vercel 자동배포).
- 브랜치/배포: 직전 8웨이브(피드백 트리아지)가 **main에 머지·배포 완료**. 테스트 209 통과·tsc 클린.
- 핵심 철학(메모리 [[fitmate-feedback-triage-decisions]], [[fitmate-differentiation-weapon]] 등): 죄책감 없는 완주 체크리스트 / 기록 유실 방지 / "추천만, 안 덮어씀" / 조용한 노출 / 아이폰 PWA 제약.
- 관련 파일:
  - `src/screens/Workout.tsx` (운동 중 화면 — 자유·루틴 공통. ⚠️ 동시 작업으로 `useRestOverlay`·`OverlayPermissionBanner` 네이티브 배선 들어가 있음, 건드리지 말 것)
  - `src/screens/Home.tsx`, `src/screens/History.tsx`, `src/components/FinishCard.tsx`
  - `src/lib/activeWorkout.ts` (ActiveWorkout 타입·localStorage `health:freeWorkout`)
  - `src/types.ts` (Session/SessionEntry/SetRecord), `src/repo.ts`, `src/logic/finalize.ts`
  - `src/logic/backup.ts` (BackupData), `src/db.ts`

---

## 1. 이번에 만들 것 (3가지)

1. **⏱ 총 운동 시간** — 운동 시작(세션 시작)부터 종료까지. 운동 중 상단바에 실시간, 완료 화면·기록 상세에 총합.
2. **운동별 메모** — 각 운동 카드에서 "지난번 기록" 줄 아래 `＋ 메모`(눌러 펼치는 입력). 세션 단위 메모(맨 아래 칸)는 **삭제**.
3. **홈 내 루틴 행: '시작' → '편집'** — 홈의 내 루틴 목록 행을 누르면 **루틴 편집**으로. (루틴 시작은 큰 "운동 시작" 버튼 → 루틴 고르기 흐름으로 일원화.)

### 선행 결정 (구현 시작 전 1개만 정하기)
- **A. 기능만 추가(추천)**: 지금 앱 UI 유지하고 위 3개만. 작고 위험 적음. **이걸 기본으로 진행.**
- **B. 폴리시 리디자인 + 기능**: 시안(§6)의 큰 원형 휴식타이머·−/+ 스텝퍼·카드 리스타일까지. 운동 중 화면 전반 재작성이라 큼. → A 검증 후 별도 단계.

아래 구현 명세는 **A 기준**. (B는 §7.)

---

## 2. 기능 1 — ⏱ 총 운동 시간

### 데이터
- `src/lib/activeWorkout.ts` → `ActiveWorkout`에 `startedAt?: number`(ms epoch) 추가.
- `src/types.ts` → `Session`에 `durationSec?: number` 추가(선택; 옛 기록엔 없음).

### 동작
- **시작 시점**: 진행 중 운동이 처음 생길 때(work가 빈→비어있지 않게 되는 첫 순간, 또는 루틴 시작/첫 운동 담기) `startedAt = Date.now()`. 이미 `startedAt`이 있으면(=이어하기) 유지.
  - 구현 위치: `Workout.tsx`의 saveActiveWorkout effect 또는 commitStart/onPickExercise/createAndAdd 시. 가장 단순: work 길이가 0→1 되는 곳에서 `startedAtRef`가 없으면 세팅. resume(loadActiveWorkout) 시 `saved.startedAt` 복원.
- **표시(상단바)**: `상체 루틴` 제목 아래 작은 `⏱ mm:ss`. 1초마다 갱신(`setInterval` 또는 기존 휴식 타이머 틱 재사용해 `Date.now()-startedAt` 계산). 백그라운드 갔다 와도 `Date.now()` 기준이라 정확(아이폰 복귀 시 자동 맞음).
- **종료**: finish()에서 `durationSec = Math.round((Date.now()-startedAt)/1000)`. `addSession({..., durationSec})`. FinishedSummary에 duration 추가 → FinishCard에 "⏱ N분".
- **나갔다 와도**: startedAt이 localStorage(ActiveWorkout)에 있으니 이어서 측정.

### 표시 포맷
- 상단바: `mm:ss` (예 24:31). 완료/기록: `N분`(60초↑) 또는 `N분 M초`. 헬퍼 `formatDuration(sec)` 새로(테스트).

### 표시 위치
- 상단바(`Workout.tsx` topbar): 제목 아래 `⏱` 한 줄. (사용자 확정: 상단바)
- 완료(`FinishCard.tsx`): doneSets·totalVolume 옆에 `⏱`.
- 기록(`History.tsx`) 세션 상세: 기존 "N세트 · 총 NkN kg" 줄에 `· ⏱ N분` 추가.

### 테스트
- `formatDuration` 단위 테스트.
- Workout: 운동 담고 종료하면 `db.sessions`의 durationSec ≥ 0 저장(시간은 mock 어려우니 ≥0 또는 startedAt→finish 경로 존재 확인).
- History: durationSec 있으면 "⏱"가 상세에 보임.

---

## 3. 기능 2 — 운동별 메모

### 데이터
- `src/types.ts` → `SessionEntry`에 `note?: string` 추가.
- `src/lib/activeWorkout.ts` → `ActiveWorkEntry`에 `note?: string` 추가(진행 중 자동저장).
- **세션 단위 메모 제거**: 현재 `Workout.tsx` 맨 아래 `<textarea aria-label="운동 메모">`와 `note`/`setNote` state(세션 메모, W1에서 추가)는 **삭제**. (Session.note는 스키마에 남겨두되 새로 쓰지 않음 — 옛 기록 호환. History의 기존 Session.note 렌더는 유지해도 무방.)

### 동작
- 각 운동 카드에서 "지난번 N kg · M회"(lastPerf) 줄 **아래**에:
  - 메모 없으면 `＋ 메모` 버튼(작은 파란 링크). 누르면 그 운동의 입력 textarea 펼침.
  - 메모 있으면 textarea(또는 박스) 표시. 입력 즉시 `work[ei].note`에 자동저장(기존 saveActiveWorkout effect로 영속).
- 펼침/접힘 상태는 로컬 state(예 `memoOpen: Set<number>` 또는 entry.note!=='' 이면 펼침). 간단히: note가 비어있지 않거나 사용자가 펼치면 textarea, 아니면 `＋ 메모`.
- finish()에서 각 `entry.note?.trim()` → `SessionEntry.note`.

### 표시
- `History.tsx` 세션 상세: 각 운동(SessionEntry) 아래 `📝 {note}` 태그(있을 때만).
- `History.tsx` SessionEditor(기록 수정): 운동별 note 편집 입력 추가(세션 note 대신).

### 백업
- SessionEntry.note·ActiveWorkEntry.note 둘 다 기존 export/import에 자동 포함(별도 작업 없음).

### 테스트
- Workout: 운동 카드 `＋ 메모` → 입력 → 종료 → `db.sessions`의 `entries[i].note` 저장 확인.
- 맨 아래 세션 메모칸이 더는 없음 확인(쿼리 부재).
- History: entry.note 렌더.

---

## 4. 변경 3 — 홈 내 루틴 행: '시작' → '편집'

### 동작
- `src/screens/Home.tsx` 내 루틴 목록 `routine-row`:
  - 현재: `onClick={() => startGuarded(`/workout?routine=${r.id}`)}` + 우측 `▶ 시작`.
  - 변경: `onClick={() => navigate(`/routine/${r.id}`)}` + 우측 `✎ 편집`(시작보다 덜 강조 — 슬레이트/연한 스타일).
- 루틴 **시작**은 큰 "운동 시작" 버튼 → 운동 시작 화면의 "내 루틴으로 시작" 목록으로 일원화(이미 존재: `Workout.tsx` work.length===0 화면이 routines 시작 행 제공).
- `startGuarded`는 큰 운동 시작 버튼에서 계속 사용(진행 중 운동 가드 유지). 루틴 행은 편집이라 가드 불필요.

### 주의
- Home.test.tsx에 루틴 행 클릭/`▶ 시작` 관련 단언 있으면 갱신.
- 홈에서 빠른 루틴 시작이 사라지는 UX 변화 — 사용자 확정 사항.

### 테스트
- Home: 루틴 행에 "편집" 보이고 클릭 시 `/routine/:id`로 이동(네비 mock).

---

## 5. 구현 순서 / 검증 / 배포

1. types/activeWorkout 필드 추가 → tsc.
2. 기능1(시간) → 테스트 → 기능2(메모, 맨아래칸 제거) → 테스트 → 변경3(홈 편집) → 테스트.
3. `npx vitest run` 전체 통과 + `npx tsc -b` 클린.
4. 각 기능 단위로 커밋(메시지 한국어, 트레일러 포함).
5. 원하면 main 머지·푸시(자동배포). ⚠️ Workout.tsx에 네이티브 오버레이 배선 동반됨 — 커밋 시 그대로 둘 것.

---

## 6. 디자인 시안 파일 (이번 세션 산출, 폴리시 톤)

레포 `proto/`에 저장됨. 다음 세션에서 열어보면 됨:
- `proto/fitmate-workout-final.html` / `.png` — **운동 중 최종 시안**(레퍼런스 IMG_5004 톤): 상단바 ⏱, 큰 원형 휴식타이머, 스쿼트(완료+📝), 벤치(메모 펼침·−/+ 스텝퍼·"지난주 같은 세트"·"눌러서 완료 ✓"), 예정(＋메모 접힘).
- `proto/fitmate-flow-final.html` / `.png` — **전체 흐름 최종 시안**: 1 홈 / 2 운동 시작 / 3 운동 중 / 4 완료 / 5 기록. (파란 NEW = 새 기능)
- `proto/fitmate-flow.html` / `.png`, `proto/fitmate-mockup.html` / `.png` — 초기(현 앱 톤) 시안.
- 사용자 레퍼런스 원본: `~/.claude/uploads/.../7499fd86-IMG_5004.png`(폴리시 운동 중 화면).

### 화면별 시안 요지 (텍스트)
- **홈**: FitMate 헤더 / 이번 주 카드(운동한 날·세트 + **지난주 대비 +N** + 요일 도트 + 한 운동 이름 목록) / **지난주 대비 무게 변화** 카드 / 큰 "운동 시작" / 내 루틴 행(**이제 '편집'**, 마지막 수행일).
- **운동 시작**: 내 루틴으로 시작 행 + "또는" + **최근 한 운동** 칩 + "루틴 없이 시작" 카드.
- **운동 중**: 상단바 `상체 루틴` + `⏱ 24:31` / 전체 진행 바 / (휴식 중이면)휴식 타이머 / 운동 카드들: [번호/완료체크] 이름·목표, "지난번/지난주 같은 세트", **메모(＋메모 접힘 또는 펼침)**, 세트행(−무게+ ×−횟수+ 또는 입력), 완료(✓/눌러서 완료), '...' 메뉴(드롭세트/삭제) / "＋ 운동 추가" / "나중에 이어하기". (맨 아래 세션 메모칸 없음)
- **완료**: 💪 잘했어요 + `⏱ N분 · N세트 · N kg` + [홈으로][기록 보기].
- **기록**: 달력(운동한 날 루틴명 태그, 날짜 선택) + 상세 카드(`N세트 · 총 NkN kg · ⏱ N분` + 운동별 세트칩 + `📝 메모`).

---

## 7. (선택) 옵션 B — 폴리시 리디자인 메모

시안의 운동 중 화면을 그대로 가려면 추가로:
- 휴식 타이머를 작은 sticky 바 → **큰 원형 카운트다운**(conic-gradient 링 + 큰 mm:ss + 남음). `RestTimerBar.tsx` 재작성.
- 세트 입력 `NumberField` → **−/+ 스텝퍼**(빠른 증감). `setrow-active` 재디자인.
- 완료 액션을 작은 ✓ → **"눌러서 완료 ✓" 큰 버튼**(활성 세트 강조).
- 운동 카드: 번호 배지/완료 초록 체크박스/3-4 카운트 배지/"지난주 같은 세트" 줄.
- index.css 토큰은 그대로(파랑 #2563eb, ink #0f172a 등). 시안 HTML의 클래스 참고.
- 분량 큼 → 별도 웨이브로. 회귀 테스트 다수 갱신 필요.

---

## 8. 확정/철학 체크
- ⏱·메모는 "기록용 앱"·"조용한 노출"과 정합(분석 대시보드 아님).
- 메모는 선택·강요 없음(빈 값 허용). 시간은 자동(사용자 입력 없음).
- 홈 '편집' 변경은 사용자 명시 결정(시작은 운동 시작 버튼으로).
