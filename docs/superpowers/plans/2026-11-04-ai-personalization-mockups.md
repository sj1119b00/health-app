# AI 개인화 디자인 목업 — 작업 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 스펙 §8 산출물 1~7을 `docs/design/ai/`에 실제 GritSet 토큰을 쓰는 고해상도 HTML 목업(폰 프레임)으로 만든다.

**Architecture:** 목업은 앱 코드가 아니라 정적 HTML이다. 모든 페이지가 `src/index.css`를 직접 링크해 실제 토큰·컴포넌트 클래스(`.card` `.sheet` `.chip` `.primary` `.tabbar`)를 그대로 쓰고, 목업 전용 스타일(폰 프레임·위젯 그리드)만 `assets/mockup.css`에 둔다. 위젯 그림은 `assets/widgets.js` 하나가 `종류 × 크기 × 데이터`로 SVG를 그려 카탈로그·홈·상세가 같은 코드를 공유한다 — 홈은 실제로 "홈 설계도(JSON)"를 읽어 그려서 스펙 §4.1의 구성 방식을 목업 자체로 보여 준다. 머메이드 위젯·흐름도는 Pretty-mermaid로 토큰 색 SVG를 렌더해 넣는다.

**Tech Stack:** 정적 HTML/CSS/바닐라 JS, Pretendard·Archivo(CDN, 앱 index.html과 동일), Pretty-mermaid(beautiful-mermaid, Node), browser-harness(검증 스크린샷).

**Spec:** `docs/superpowers/specs/2026-11-04-ai-personalization-ux-design.md`

## Global Constraints

- 색·폰트·그림자·모션은 `src/index.css` 토큰만 쓴다. 새 색 추가 금지(위젯 계열색도 accent/green/amber/slate 단계에서 고른다). 다크모드 목업 없음.
- 홈 카드·제안 행 **겉면에 AI 설명문 금지** — 제목·숫자 라벨·그림·짧은 상태 칩까지. AI 글은 상세보기 "AI 분석" 블록에만.
- `AI` 태그는 상세보기 분석 블록, 새 운동/새 루틴 칩에만. 홈 카드마다 붙이지 않음.
- 홈 "운동 시작" 버튼·진행 중 이어하기·그릿 카드는 AI 영역 밖 고정, 숨기기·고정 대상 아님.
- 시작 추천 시트: "그대로 시작" 한 번으로 운동 화면(탭 1회).
- 루틴 삭제는 루틴만, 기록 유지 — 확인은 `appConfirm` 시트 모양(시스템 confirm 금지).
- 고정 문구는 ko 기본 + en 긴 문구 변형 프레임을 홈·시작 시트·루틴 제안에 하나씩.
- 폰 프레임 내부 폭 390px 기준, 375px에서도 깨지지 않을 것. 차트 모션은 `prefers-reduced-motion`에서 끈다.
- 앱 코드(`src/`)는 수정하지 않는다. 커밋은 사용자 확인 후.

## Review Focus

1. en 긴 라벨("Weekly volume", "Personal best", "Hidden cards (3)")이 1칸 위젯에서 넘침 → 말줄임/줄바꿈으로 카드가 커지지 않아야 함. Task 3·5의 en 프레임으로 확인.
2. 큰 숫자 위젯에 4자리·소수 값(1,240kg, 72.5kg) → 1칸에서도 잘리지 않음. Task 3 카탈로그 데이터에 일부러 넣는다.
3. 기록 부족(신규) 데이터로 추이 위젯을 그리면 → 앱이 그 위젯을 뺀다는 스펙 §4.1. 신규 홈 프레임은 기본 배치만 보여야 함(Task 5).
4. AI 실패·지연 시 시작 시트가 기본 추천으로 내려가며 시작을 막지 않음 — Task 7 로딩·실패 프레임 모두 하단 두 버튼 활성.
5. 삭제된 루틴의 기록(이름 없음) → "날짜 + 운동 요약" + 이름 입력(Task 9).

---

### Task 1: 디자인 스킬 5개 등록

**Files:** Create `C:\Users\sj111\.claude\skills\{ui-ux-pro-max,impeccable,pretty-mermaid,stageshow,claude-design}\`

| 등록 이름 | 원본 |
|---|---|
| ui-ux-pro-max | `C:\Users\sj111\Downloads\design-skills\ui-ux-pro-max-skill\.claude\skills\ui-ux-pro-max` |
| impeccable | `C:\Users\sj111\Downloads\design-skills\impeccable\.claude\skills\impeccable` |
| pretty-mermaid | `C:\Users\sj111\Downloads\design-skills\Pretty-mermaid-skills` (`.git` 제외, node_modules 포함) |
| stageshow | `C:\Users\sj111\AppData\Local\hermes\skills\creative\stageshow` (Downloads 사본과 diff 없음 확인) |
| claude-design | `C:\Users\sj111\AppData\Local\hermes\skills\creative\claude-design` |

- [ ] 복사(기존 같은 이름 폴더 없음 확인 후).
- [ ] 검증: 각 폴더 `SKILL.md` frontmatter `name`이 폴더명과 일치. `node pretty-mermaid/scripts/themes.mjs` 실행 성공, `python ui-ux-pro-max/scripts/search.py "chart" --domain chart` 결과 출력.
- [ ] 검증: Skill 도구로 5개 호출 가능(안 되면 세션 재시작 필요 — 그동안 SKILL.md를 직접 읽어 적용).

### Task 2: 목업 기반(프레임·위젯 엔진)

**Files:** Create `docs/design/ai/assets/mockup.css`, `docs/design/ai/assets/widgets.js`, `docs/design/ai/assets/data.js`

**Interfaces — Produces:**
- `mockup.css`: `.stage`(페이지 배경·프레임 그리드), `.phone`(390×844, 라운드 46, 상태바), `.phone .app`(앱 `.app` 여백 재현), `.frame-label`, `.wgrid`(2열 그리드, `.w1` 1칸·`.w2` 2칸=전체폭·`.w3` 전체폭 큰 카드).
- `data.js`: `window.DEMO = { heavy, newbie }` — 운동별 세션·주간 볼륨·부위 세트·체중 등 가짜 데이터(heavy=6개월 주 4회, newbie=기록 2회).
- `widgets.js`: `GW.render(spec, data) -> string(HTML)`; `spec = { type, size: 's'|'m'|'l', config }`. `GW.TYPES`(카탈로그 목록: 키·분류·한/영 제목·지원 크기). `GW.renderHome(blueprint, data, opts) -> string` — 카탈로그에 없거나 데이터 부족 위젯은 빼고, 남은 게 3개 미만이면 기본 배치로 채움(스펙 §4.1).
- 위젯 키(스펙 §4.2 전부): `bigNumber, numberGroup, prBadge, lineEx, lineMulti, sparkline, bodyTrend, weeklyVolume, partSets, stackedParts, goalRing, heatGrass, weekDots, miniCalendar, dayHourHeat, donutParts, radarParts, bodyMap, tableRecent, tablePR, tableWeekCompare, beforeAfter, rankBars, mermaid`.

- [ ] ui-ux-pro-max 차트 가이드(`--domain chart`)와 dataviz 스킬로 위젯별 표현 규칙(축 생략 기준, 계열 최대 3색, 라벨 위치) 정하고 `widgets.js` 상단 주석에 적는다.
- [ ] stageshow 원칙으로 폰 프레임(실제 제품처럼, 단순화) 작성.
- [ ] 검증: 빈 테스트 페이지에서 `GW.TYPES` 전부 `s/m/l` 렌더 시 콘솔 에러 0.

### Task 3: 위젯 카탈로그 시트 (산출물 2)

**Files:** Create `docs/design/ai/02-widget-catalog.html`
- 분류별 섹션, 각 위젯 × 지원 크기 나란히. Review Focus 1·2 데이터(긴 en 제목, 1,240kg·72.5kg) 포함한 en 행 1줄.
- [ ] 검증: browser-harness 스크린샷, 겹침·잘림 0.

### Task 4: 머메이드 위젯 (산출물 2 일부)

**Files:** Create `docs/design/ai/mermaid/*.mmd`, `docs/design/ai/mermaid/*.svg`
- 후보 6종: 분할 루틴 순환(flowchart), 주간 타임라인(flowchart LR), 부위 균형(xychart 막대), 운동 흐름(state), 볼륨 추이(xychart 선), 루틴 구성(class 대신 flowchart TB).
- 토큰 색으로 커스텀 테마: `--bg #ffffff --fg #0f172a --line #cbd5e1 --accent #2563eb --muted #5b6878`, 폰트 Pretendard.
- [ ] Pretty-mermaid로 렌더 → 카탈로그 "머메이드" 섹션에 카드로 삽입.
- [ ] 결과로 허용 화이트리스트를 카탈로그 하단에 기록(beautiful-mermaid가 지원·예쁘게 나오는 것만 — 스펙의 timeline/quadrant/pie/mindmap 지원 여부 명시).

### Task 5: 홈 (산출물 1)

**Files:** Create `docs/design/ai/01-home.html`
- 프레임: ①데이터 많은 사용자(heavy 설계도) ②신규(기본 배치) ③배치 변경 직후("이번 주 배치 · 11/2" 라벨) ④카드 ⋯ 메뉴 시트(숨기기·고정/고정 해제) + 고정 핀 ⑤숨긴 카드 목록 ⑥en 긴 문구.
- 상단 고정 영역 = 현재 홈과 같은 GritSet 헤더·그릿 히어로·운동 시작 버튼, 그 아래 AI 영역 그리드, 맨 아래 "숨긴 카드 N개".
- [ ] 검증: 스크린샷 + 겉면에 AI 문장 없음(텍스트 검사), 운동 시작 버튼 전 프레임 존재.

### Task 6: 카드 상세보기 (산출물 3)

**Files:** Create `docs/design/ai/03-card-detail.html`
- 전체 높이 시트(기존 하단 시트 패턴): 큰 그래프(`size:'l'`) + 기간 칩(3개월/6개월/전체) + "AI 분석" 블록(AI 태그). 변형: 분석 있음 / AI 생각 중(스켈레톤) / AI 꺼짐(블록 숨김).

### Task 7: 운동 시작 추천 시트 (산출물 4)

**Files:** Create `docs/design/ai/04-start-suggest.html`
- 흐름 프레임: 홈 → 운동 시작(루틴 선택) → 시트.
- 시트 프레임: 기본 추천(현재 시트 그대로) / AI 추천-올리기 탭 / AI 추천-새 운동 탭(도감 밖 운동 `AI` 칩) / 직접 추가(검색+이름 입력) / AI 생각 중→기본 추천 전환 / AI 실패 → 기본 추천 / 행 상세(AI 이유) / en.
- [ ] 검증: 모든 시트 프레임에 [선택한 것 적용하고 시작]·[그대로 시작] 존재, 그대로 시작은 항상 활성.

### Task 8: 루틴 변경 (산출물 5)

**Files:** Create `docs/design/ai/05-routine-change.html`
- 프레임: 루틴 화면 "루틴 변경" 진입 / Q1(전부·직접 고르기·새 루틴 + 직접 입력) / Q1 직접 고르기 체크 목록 / Q2 / Q3(주 몇 회·1회 시간 — 기록으로 모르는 것만) / AI 생각 중 / 제안 목록(유지·수정·삭제·새 루틴 칩) / 루틴 상세 전후 비교(빨강 빠짐·초록 들어옴·무게 변화 + AI 이유 + 운동 바꿔 넣기) / 삭제 확인(appConfirm 모양, "기록은 남아요") / 완료 / AI 실패 재시도 / en.
- 진행 표시 "1 / 3", 뒤로, 건너뛰기(Q3부터).

### Task 9: 이전 기록에서 루틴 가져오기 (산출물 6)

**Files:** Create `docs/design/ai/06-import-from-history.html`
- 프레임: 진입(루틴 화면) / 날짜·루틴별 기록 목록(삭제된 루틴 = 날짜+운동 요약) / 기록 미리보기 / 덮어쓰기 vs 새 루틴 선택 + 이름 입력 / 완료.

### Task 10: 흐름도 (산출물 7)

**Files:** Create `docs/design/ai/flows/{home,start-suggest,routine-change}.mmd`, `.svg`, `docs/design/ai/07-flows.html`
- Pretty-mermaid flowchart 3장(같은 토큰 테마) + 각 노드 옆 해당 목업 파일 링크 표.

### Task 11: 허브·품질 감사·검증

**Files:** Create `docs/design/ai/index.html`(산출물 1~7 링크·썸네일·결정 요약)
- [ ] impeccable 감사(`audit`)를 전 페이지에 돌려 슬롭·위계·간격 지적 수정.
- [ ] browser-harness로 각 페이지 390px·375px 스크린샷, 콘솔 에러 0, 겹침 없음 확인.
- [ ] 메모리 `ai-personalization-design.md` 갱신, 사용자에게 확인 요청(완료 기준: 사용자 확인).
