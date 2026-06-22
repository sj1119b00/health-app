# FitMate UI/UX 리디자인 설계 (화면 지도 기준)

작성일: 2026-06-22

## 1. 목표와 원칙

`docs/design/FitMate-Screen-Map.html`(화면 지도)에 담긴 새 디자인에 앱 전체 UI/UX를 **거의 똑같이** 맞춘다. 단:

- **기능은 바꾸지 않는다.** 시각/정보구조(IA) 리스타일이 원칙. (예외: 화면 지도에 있으나 앱에 없던 `진행 통계`·`운동별 추이` 두 화면은 신규 구현 — 사용자 승인됨.)
- **휴식 타이머**는 동작·안드로이드 오버레이·알림·사운드 로직을 그대로 유지하고, 시각만 **큰 원형 링** 카드로 맞춘다.
- 검증 최우선: **화면마다 스크린샷을 찍어 타깃 PNG와 대조**하고, 깨지거나 다르면 다시 작업한다.
- 외과적 변경(surgical). 무관한 리팩터링·데드코드 정리는 하지 않는다. 기존 코드 스타일을 따른다.

### 진실의 출처 (Source of truth)
1. **화면 지도 스크린샷** — `docs/design/screens/01..21_*.png` (지도에서 추출, 화면별 정답).
2. **proto HTML** — `proto/fitmate-flow-final.html`, `proto/fitmate-workout-final.html` (정확한 CSS 값·링 타이머. 지도와 충돌하면 **지도가 우선**).
3. **현재 토큰** — `src/index.css` (이미 같은 디자인 토큰. 2026-06-18 핸드오프).

> PNG는 저해상도(~282px)라 텍스트 줄바꿈/잘림 아티팩트가 있다(예: "운동 종료"→"운동 종"). **잘림은 버그로 보고 피한다.** 절대 따라 만들지 않는다.

## 2. 확정된 의사결정

| # | 주제 | 결정 |
|---|---|---|
| 1 | 휴식 타이머 | **큰 원형 링**으로 리스타일(동작·오버레이·알림 로직 유지). 분석상 `RestTimerBar`가 이미 링일 가능성 — 구현 시 확인. |
| 2 | 내비게이션 | **하단 탭 4개**(홈·루틴·기록·설정)만 탭바 표시. 상세/흐름 화면은 **뒤로가기 버튼 + 탭바 없음**. |
| 3 | 홈 | **새 지도대로 재구성.** 단 '지난주 대비 무게 변화' 카드는 **홈에 유지**(확정 기능). |
| 4 | 지도 밖 화면 | 같은 디자인 언어로 통일. |
| 5 | 진행 통계·운동별 추이 | **둘 다 신규 구현.** |
| 6 | 설정 구조 | **현재 3단 구조(개인/데이터/앱) 유지, 시각만 리스타일.** PNG-20의 평탄화는 구조적으로 채택하지 않음. 루틴 관리·AI 가져오기·신체정보·체성분 기록은 현 위치 유지. |
| 7 | 루틴 편집 카드 | 무게/횟수/세트는 크게, 고급(휴식·세트별·드롭세트·종목변경)은 **'세부 설정' 펼치기**로. |

## 3. 디자인 토큰 (index.css)

proto에 맞춰 미세 정렬(전 화면 영향 — 스크린샷으로 검증):

- `.card` border-radius **16 → 18px**
- `--border` `#e2e8f0 → #e6eaf0`
- `--bg` `#f8fafc → #f4f6f9`
- `--surface-50` `#f1f5f9 → #eef2f7`
- `--accent #2563eb` 유지
- 신규 토큰 `--tabbar-h: 56px` (탭바 높이·콘텐츠 패딩 공용 참조)

나머지 토큰·컴포넌트 클래스는 유지. 신규 클래스는 §4·§5 참조.

## 4. 내비게이션 아키텍처

`App.tsx`에 **레이아웃 라우트**를 도입한다.

```
<Routes>
  <Route element={<TabLayout/>}>      // <Outlet/> + <TabBar/>
    <Route path="/"          element={<Home/>}/>
    <Route path="/routines"  element={<Routines/>}/>
    <Route path="/history"   element={<History/>}/>
    <Route path="/settings"  element={<Settings/>}/>   // 설정 root(탭바 O)
  </Route>
  // 이하 전부 standalone(뒤로가기, 탭바 X):
  <Route path="/settings/:section" element={<Settings/>}/>  // 설정 하위(탭바 X)
  <Route path="/routine/new"/> <Route path="/routine/:id"/>
  <Route path="/recommended"/> <Route path="/workout"/> <Route path="/session/:routineId"/>
  <Route path="/one-rm"/> <Route path="/body"/> <Route path="/body-log"/> <Route path="/import"/> <Route path="/guide"/>
  <Route path="/stats"/>        // NEW 진행 통계
  <Route path="/trend/:exerciseId"/>  // NEW 운동별 추이
</Routes>
```

- **신규 `src/components/TabBar.tsx`**: `position:fixed; bottom:0; left:0; right:0; max-width:480px; margin:0 auto`, 높이 `var(--tabbar-h)` + `env(safe-area-inset-bottom)`, 상단 보더, 흰 배경. 4칸 flex, 각 칸 = 인라인 SVG 라인 아이콘(집·덤벨·달력·슬라이더, `stroke=currentColor`) 위 10–11px 라벨. 활성 탭 = 아이콘+라벨 모두 `--accent`, 비활성 `--slate-400`. `NavLink`(홈은 `end`)로 활성 판정.
- **`.app` 하단 여백**: 탭 화면만 `--tabbar-h + 16px + safe-area`만큼 확보(예: `.has-tabbar`). standalone 화면은 현재 값 유지(불필요한 여백 금지).
- 경로 문자열·딥링크(`/history?date=`, `/session/:routineId`, `/settings/:section`)는 **변경 금지**.
- 라우트 이동: Home 헤더의 기록/설정 칩 제거(탭바가 대체), History의 ‹ 뒤로가기 제거, 설정 root의 홈 칩 제거. 설정 하위(`:section`)의 ‹ 뒤로가기는 유지(탭바 없음).
- CoachMarks의 `data-tour="history"|"settings"` 타깃이 사라지므로 해당 투어 타깃을 탭바로 재지정하거나 정리.

## 5. 화면별 작업 (타깃 → 현재 파일)

각 항목의 상세 변경/보존 목록은 `docs/design/gap-reports/*.json` 참조.

### 탭 화면
- **홈** (`04`, `Home.tsx`): 로고+날짜 헤더(칩 제거) · 맨 위 '운동 시작' 히어로 · **밝은** '이번 주' 요약 카드(+추이 보기→`/stats`, 요일 점) · **'최근 기록'** 최근 세션 목록(날짜·루틴·"N개 운동·M세트"·chevron, +전체 보기→`/history`). '지난주 대비 무게 변화' 카드 **유지**. '내 루틴' 목록은 **루틴 탭**으로 이전. 진행 중 운동 이어하기/데모/`/guide` 첫실행 리다이렉트 로직 보존.
- **루틴** (`05`, `Routines.tsx`): 제목 '루틴' + 부제 · 큰 버튼 2개(어두운 '＋ 루틴 만들기', tint '⭐ 추천 가져오기') · '내 루틴' 카드(좌측 파란 accent bar, 이름, "N개 운동", '편집' tint 칩+chevron). 현재 '루틴 관리'·'닫기' 칩 제거. 삭제 흐름(`09`)은 RoutineEdit 소관과 조율.
- **기록** (`17`, `History.tsx`): 제목 '기록'(뒤로가기 제거) · 월 네비(◀ 2026년 6월 ▶) · 요일 헤더 · 날짜별 루틴 태그 · 선택일 강조 · 'M월 D일·요일' + 기록 카드(시간·N개 운동 badge·세트칩 green·메모·운동별 '추이'→`/trend/:id`). 달력/날짜선택/기록 렌더·삭제·메모 로직 보존.
- **설정 root** (`20`, `Settings.tsx`): 탭바 표시(버그 수정). **현 3단 구조 유지**, 시각만 리스타일(훈련목표 세그먼트·측정/휴식·데이터·도움말 + 하위 진입 menurow). 홈 칩 제거. 모든 설정 로직 보존.

### 상세/흐름 화면 (뒤로가기, 탭바 X)
- **루틴 편집** (`08`, `RoutineEdit.tsx`): 제목+취소(폼 취소이므로 칩 유지) · '이름' 입력 · '이 루틴의 운동 (N)' · 운동 카드(이름·부제·↑↓·**무게/횟수/세트 라벨 스테퍼**·삭제). 고급(휴식·세트별·드롭세트·종목변경)은 **'세부 설정' 펼치기**. add/reorder/per-set/drop-set 로직 전부 보존.
- **운동 고르기** (`07`, `ExercisePicker.tsx`): 검색 필드 + 부위(+장비) 필터 칩 + 결과 행. 검색/필터/추가 로직·테스트 셀렉터 보존.
- **추천 루틴** (`10`, `Recommended.tsx`): 뒤로가기 헤더 + 추천 루틴 카드. import 로직 보존. 뒤로 = `navigate(-1)`.
- **운동 시작(픽)+운동 중** (`11`,`14`, `Workout.tsx`): 픽=루틴 카드(accent bar+큰 파란 ▶ 원형 버튼)+점선 '＋ 루틴 없이 시작'. 운동 중=뒤로+제목+경과시간·운동 종료·진행바·운동 아코디언(green done·스테퍼·세트 추가). 세트 기록(자동저장·✓완료·세트별 목표·드롭·메모·이어하기) 전부 보존. 헤더는 뒤로가기 버튼으로.
- **무게 제안(`12`)+시작 확인(`13`)** (`StartSuggestModal.tsx`, `Session.tsx`): 바텀시트 리스타일. 제안 로직·"제안만, 결정은 사용자" 보존. `13`은 데모 전용(Session) — 일관성 위해 리스타일, 편집 가능 유지.
- **휴식 타이머** (`15`, `RestTimerBar.tsx`): 큰 원형 링(`.timercard/.ring` conic-gradient, +30초/건너뛰기). 타이머/오버레이/알림/사운드 로직 100% 보존. (이미 링이면 no-op 또는 토큰 정렬만.)
- **완료** (`16`, `FinishCard.tsx`): 중앙 큰 초록 체크 · '잘했어요!' · 부제 '<루틴> 기록을 저장했어요' · 스탯 타일 3(운동 시간 mm:ss / 완료 세트 / 볼륨 kg, 볼륨 blue) · 어두운 '홈으로' · '기록에서 보기' 링크. finalize/저장 로직·수치 보존.
- **1RM 관리** (`21`, `OneRmManage.tsx`): 뒤로가기 + 5대 운동 1RM 입력/자동추정 행. **추정 1RM 헬퍼 라인 유지**(이 화면의 핵심). 5종목 유지.
- **사용 설명서** (`01–03`, `Guide.tsx`): 3단계 캐러셀=첫실행 인트로. 아코디언 매뉴얼은 유지(설정 '처음 사용 안내 다시 보기'에서 접근). 첫실행 1회 로직 보존. 기존 '✕ 닫기' 라벨 유지(테스트 보호).
- **지도 밖** (`BodyInfo`/`BodyLog`/`ImportRoutine`): 같은 카드·헤더·스테퍼 언어로 통일. 뒤로 타깃은 현행 유지.

### 신규 화면
- **진행 통계** `/stats` (`18`, `src/screens/Stats.tsx` 신규): 세그먼트(이번 주/이번 달) · 스탯 타일 3(운동한 날/완료 세트/볼륨, 볼륨 blue 강조) · '주간 볼륨 추이' 막대(최근 6주, 월요일 시작 `homeStats.mondayOf`) · '부위별 비중' 가로 막대 · '연속 운동일'. 진입 = 홈 '추이 보기'. 데이터: `homeStats`/`calendar`/`setVolume`(데모 제외).
- **운동별 추이** `/trend/:exerciseId` (`19`, `src/screens/Trend.tsx` 신규): 운동별 무게 추이(최근 N회, 탑세트 무게) + 추정 1RM(`oneRepMax`) + 증감 badge. 진입 = 기록 일자 상세의 운동 '추이' 링크.
- 빈/저데이터 상태: 세션 0–1개, 추이 데이터 <6개일 때 안내 문구 표시(은근히, 사용자 추적 철학).

## 6. 검증 방법 (스크린샷 루프)

- 개발 서버: `npm run dev`(vite, HashRouter → `#/...`). HMR로 변경 즉시 반영.
- 시드: `repo.importAll(BackupData)`로 타깃과 비슷한 더미 데이터(루틴 가슴/등·이두/하체, 최근 세션 다수, 달력 분포, 설정 goal=hypertrophy·rest=90, bodyMetrics 일부) 주입. DEV 한정 `window` 노출 훅(임시, 커밋 전 제거) 또는 Dexie 직접 주입.
- 스크린샷: gstack browse(이미 셋업됨)로 iPhone 폭(예: 390px)에서 각 화면 캡처 → `docs/design/screens/NN_*.png`와 대조 → 차이/깨짐 수정 → 재캡처. 캡처는 `docs/design/shots/`에 보관.
- 휴식 타이머는 동작 검증(카운트다운·+30초·건너뛰기·종료 시 정지) 포함.

## 7. 테스트·리스크

- 단위 테스트(현 231개) 유지. 마크업/문구 변경이 셀렉터를 깨면 **테스트도 함께 갱신**(특히 duration `N분`→`mm:ss`로 바꾸는 Finish/History, Guide 라벨, Home/Settings 칩 제거).
- 토큰 전역 변경(radius 18·쿨톤 bg)은 모든 화면에 영향 → 스크린샷으로 회귀 확인.
- 탭바 도입 시 `.app` 하단 여백 누락하면 콘텐츠 가려짐 — `.has-tabbar`로 처리.
- 신규 통계/추이 화면은 계산은 재사용하되 **새 표시 로직**이므로 단위 테스트 추가.
- 네이티브(Capacitor) 빌드: 탭바 `env(safe-area-inset-bottom)` 고려.

## 8. 범위 밖 (이번 작업 제외)

- 운동 도감/움짤 탭(별도 기획), 서버 동기화, 게이미피케이션, 새 기능 추가.
- 휴식 타이머의 동작/로직 변경(시각만).
- 설정 IA 평탄화(사용자가 현 구조 유지 선택).

## 9. 구현 순서(요약)

1. 토큰 + TabLayout + TabBar (셸) → 4탭 골격·스크린샷
2. 홈 → 루틴 탭 → 기록 탭 → 설정 root
3. 루틴 편집/운동 고르기/추천
4. 운동 시작·운동 중 / 휴식 링 / 무게 제안·시작 확인 / 완료
5. 진행 통계 / 운동별 추이 (신규)
6. 1RM / 사용 설명서 / 지도 밖 화면
7. 전체 스크린샷 회귀 + 테스트 + 정리(임시 시드 훅 제거)

각 단계: 구현 → 스크린샷 → 타깃 대조 → 수정 → 다음. 애매하면 즉시 질문.
