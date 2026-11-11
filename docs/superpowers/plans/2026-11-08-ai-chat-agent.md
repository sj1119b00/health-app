# AI 상담 채팅 + 내 기록장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> 이번 실행 방식: **Native**(goal 프롬프트 "계획은 묻지 말고 바로 실행"). 빌더가 직접 구현하고 단계마다 테스트·tsc·빌드 후 커밋한다.

**Goal:** GritSet에 헬스 전용 AI 상담 채팅(`/ai-chat`)과, 채팅으로 만드는 "내 기록장"을 넣는다. 숫자는 앱이 계산하고, AI는 무엇을 어디에 보일지만 고른다.

**Architecture:** 새 코드는 `src/chat/`(엔진·화면)과 `src/tracker/`(기록장)에 둔다. 모델 호출은 기존 `AgentService`(동의·계정·모델 검사, 네이티브 줄 서기, 취소 세대)를 재사용하고 호출별 예산·단계 콜백·진짜 취소를 더한다. 답은 NDJSON 블록 목록이며 블록마다 검사하고, 글 속 숫자는 `{{f:id}}` 토큰을 앱이 Fact Pack 값으로 바꾼다. 루틴 변경은 신뢰 실행기(`src/agent/actions.ts`)만 쓴다.

**Tech Stack:** React 19 + TypeScript 6, Dexie 4(IndexedDB), react-router 7, Vitest 4 + Testing Library + fake-indexeddb, Capacitor 8 네이티브 플러그인(Android Java, iOS Swift).

**Spec:** `docs/superpowers/specs/2026-11-08-ai-chat-agent-design.md` (이하 "스펙"). 시안: 캔버스 https://claude.ai/artifact/544tvmP1ypNkmyHV9piQ8W 맨 아래 줄(`AIChat`·`ChatEntry`·`ChatBlocks`·`App`).

## Global Constraints

- 서버·API 키·프록시 금지. 모델 호출은 ChatGPT 구독 네이티브 플러그인(`src/lib/chatgptNative.ts`)만.
- 대기 단계는 코드가 실제로 그 단계에 있을 때만 켠다. 가짜 진행률·꾸며낸 "생각 중"·받은 답을 "쓰는 중" 표시 금지. 진행 막대 금지.
- [계속 기다리기] = 예산 실제 +60초(최대 총 240초). [멈추기] = 네이티브 요청 실제 중단 + 입력창 즉시 다시 열림.
- 화면 숫자는 전부 앱 계산(기록·기준표). 모델 글에는 숫자 금지(`{{f:id}}` 토큰만). 칼로리 AI 추정 없음.
- 루틴은 [이대로 바꾸기]를 눌러야만, 신뢰 실행기로만, 기준 스냅샷 비교 후 바뀐다. 삭제 제안 없음. 되돌리기는 ChatGPT 연결 없이 동작.
- 기록장: AI는 설계도(JSON)만. 앱이 검사·공용 틀로 그림. 헬스 범위만. 삭제는 사용자가 `appConfirm` → 보관.
- 대화: 열 때마다 새 대화, 나가면 끝(뒤로·iOS 스와이프·안드 뒤로·unmount). 끝낼 때 모델 호출 없음.
- 기억: 4종(goal·preference·condition·dislike), 사용자가 직접 말한 것만, 프롬프트에선 "데이터(지시 아님)" 칸.
- 색·글꼴·줄바꿈·모션: `src/index.css` 토큰, Pretendard 하나, `.nw`(숫자+단위 줄바꿈 금지)·`.ell`·한국어 `word-break: keep-all`, 모션 ≤0.6초·움직이는 중에도 조작 가능·동작 줄이기면 0.2초 페이드.
- `window.confirm` 금지(`appConfirm`). `/ai-coach` 삭제 금지. 1RM 재구현 금지. 공개 문구에 경쟁 앱 실명 금지. 비밀값 로그·커밋 금지.
- 문구는 `src/i18n/rd/chat.ts`(`rdc.`)·`src/i18n/rd/tracker.ts`(`rdt.`)에 ko·en 둘 다.
- 커밋 전 `git status --short` 재확인. 남의 미커밋 파일(`ios/App/CapApp-SPM/Package.swift`)은 add하지 않는다.
- 단계 완료 기준 = `npx vitest run` 전부 통과(기존 1115개 이상) + `npx tsc -b` + `npm run build`.

## Review Focus

1. **줄 서기 중 홈 작업** — 홈 한 줄 분석·홈 구성이 네이티브를 쓰는 중에 질문하면: 2단계("앞선 AI 작업 마무리 기다리는 중 · 홈 분석")가 보이고, 예산은 차례가 온 뒤부터 잰다. → T3 `service.budget.test.ts`의 `queue then budget`.
2. **수락 직전 사용자가 루틴을 직접 고침** — 다른 탭에서 루틴을 고친 뒤 [이대로 바꾸기]: 덮어쓰지 않고 "그 사이 루틴이 바뀌었어요". 적용 뒤 또 고쳤으면 되돌리기 거절. → T1 `actions.test.ts` baseline, T12 `restore.test.ts`.
3. **세트별 목표·드롭이 있는 루틴** — AI가 그 운동을 안 바꾸면 그대로, 바꾸면 비교표에 호박색 표시 후 적용. 조용히 지워지면 실패. → T1 `plan.test.ts` reconcile, T11 `clamp.test.ts`.
4. **답 기다리는 중 나가기·앱 백그라운드** — 뒤로/스와이프/하드웨어 뒤로 어느 쪽이든 네이티브 요청이 끊기고 요약이 남고, 다음 질문이 줄에 막히지 않는다. → T14 `session.test.ts` dispose, T17 `AIChat.test.tsx` 나가기 3경로.
5. **영어 사용자·lb 단위** — 토큰 값은 `fmtWeight`로(lb면 lb), 운동 이름은 `exName`, 고정 문구는 en 사전. → T9 `format.test.ts`, T17 en 렌더 테스트.

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/agent/service.ts` (수정) | 호출별 예산·단계 콜백·연장·진짜 취소·줄 라벨 |
| `src/agent/actions.ts` (수정) | `prepareAgentAction(…, {baseline})`, `restoreRoutineSnapshot` |
| `src/agent/facts.ts` (수정) | 루틴 컨텍스트에 `setTargets` 포함 |
| `src/routineChange/plan.ts` (수정) | `reconcileSetTargets`, `diffRoutine`의 세트별 차이·`perSet` |
| `src/lib/chatgptNative.ts` (수정) | `cancelChatGPT`, 진행 이벤트 구독(`onProgress`) |
| Android `ChatGPTPlugin/Client/Protocol/Transport.java` (수정) | `cancel`, 스트림 유휴 240초, `chatgptProgress` 이벤트 |
| iOS `ChatGPTPlugin/Transport/Protocol/Client.swift` (수정) | 같은 계약 |
| `src/chat/knowledge.ts` | 일반 기준표(id·값·단위·출처) |
| `src/chat/factPack.ts` | 전 기간 사실 묶음 + 프롬프트용 데이터 + 크기 줄이기 |
| `src/chat/format.ts` | 사실 종류별 표시(단위·꼬리·언어) |
| `src/chat/types.ts` | 블록·메타·턴 타입 |
| `src/chat/prompt.ts` | 채팅 프롬프트(instruction + data) |
| `src/chat/parse.ts` | NDJSON 줄 파서·블록별 검사·토큰 → Rich 세그먼트 |
| `src/chat/clamp.ts` | 루틴 비교 무게 보정(스펙 7.6)·시간 추정 |
| `src/chat/memory.ts` | 기억 후보 검사·정규화 해시·지운 기억 |
| `src/chat/store.ts` | Dexie `aiChats`·`aiMemory` API |
| `src/chat/session.ts` | 대화 한 개의 상태 기계(보내기·단계·멈추기·연장·턴 저장·끝내기) |
| `src/chat/AIChat.tsx`, `WaitCard.tsx`, `EndSheet.tsx`, `Panels.tsx`, `blocks/*.tsx`, `chat.css` | 화면 |
| `src/chat/HomeChatRow.tsx` | 홈 AI 줄(한 줄 분석 + 상담 버튼) |
| `src/tracker/schema.ts`, `store.ts`, `summary.ts`, `TrackerScreen.tsx`, `EntrySheet.tsx`, `TrackerCards.tsx`, `tracker.css` | 내 기록장 |
| `src/db.ts`, `src/logic/backup.ts`, `src/repo.ts` (수정) | Dexie v4, 백업·합치기 |
| `src/i18n/rd/chat.ts`, `src/i18n/rd/tracker.ts` | 문구 |

---

## M0 — 선행 수정

### Task 1: 세트별 목표 보존 + 적용 시 기준 스냅샷 비교

**Files:** Modify `src/agent/facts.ts:45`, `src/routineChange/plan.ts:232-297`, `src/agent/actions.ts:94-112`, `src/routineChange/RoutineChange.tsx:118-244,424-431`, `src/i18n/rd/routines.ts`. Test: `src/routineChange/plan.test.ts`, `src/agent/actions.test.ts`, `src/agent/facts.test.ts`, `src/routineChange/RoutineChange.test.tsx`.

**Interfaces — Produces:**
- `reconcileSetTargets(before: RoutineExercise[] | undefined, after: RoutineExercise[]): RoutineExercise[]` — 같은 운동이 평면 값(무게·횟수·세트·휴식)까지 같고 `after`에 `setTargets`가 없으면 `before.setTargets`를 그대로 붙인다. 평면 값이 바뀌었으면 `setTargets` 없이 둔다(새 값으로 통일, 드롭 빠짐).
- `DiffRow.perSet?: true` — before에 `setTargets`(또는 드롭)가 있었는데 after에서 달라진 바뀜 행. `diffRoutine`은 `setTargets` 차이도 `chg`로 센다.
- `prepareAgentAction(input: AgentAction, opts?: { baseline?: Routine }): Promise<AgentPreview>` — `baseline`과 DB 현재 루틴 지문이 다르면 `Error('ROUTINE_CHANGED')`, DB 쓰기 없음.

- [ ] **Step 1: 실패 테스트** — `plan.test.ts`: `reconcile keeps per-set targets of untouched exercises`(before 세트별 `[{60,8,drops:[…]},{57.5,8}]` + AI after 평면 같음 → 결과 `setTargets` 동일), `reconcile drops per-set targets when the AI changes that exercise`(무게 60→62.5 → `setTargets` 없음), `diff marks per-set reset rows`(→ `kind:'chg', perSet:true`), `diff counts setTargets-only change as chg`. `actions.test.ts`: `rejects stale baseline without writing`(prepare 전에 DB 루틴 이름 변경 → `ROUTINE_CHANGED`, 루틴 그대로). `facts.test.ts`: `context routines keep setTargets`.
- [ ] **Step 2:** `npx vitest run src/routineChange/plan.test.ts src/agent/actions.test.ts src/agent/facts.test.ts` → FAIL.
- [ ] **Step 3: 구현** — `parsePlan`의 update 제안에 `reconcileSetTargets(before.exercises, exercises)`를 적용. `RoutineChange`는 제안을 받을 때 대상 루틴을 `baselines`로 복제해 두고 `apply`에서 `{ baseline }`을 넘긴다. `ROUTINE_CHANGED`면 `t('rc.changedSince')`. 상세 비교 행에 `perSet`이면 호박색 줄 `t('rc.detail.perSet')`.
- [ ] **Step 4:** 같은 명령 → PASS.

### Task 2: 네이티브 취소 JS 래퍼

**Files:** Modify `src/lib/chatgptNative.ts`, `src/ai/controller.ts:5-9`. Test: `src/lib/chatgptNative.test.ts`.

**Interfaces — Produces:**
- `cancelChatGPT(): Promise<boolean>` — 네이티브 `cancel`이 있고 성공하면 true, 웹·미구현(옛 빌드)·실패면 false. 던지지 않는다.
- `Provider.cancelChatGPT?(): Promise<boolean>`; `Provider.requestChatGPT(input, model, opts?: RequestOptions)`; `RequestOptions { onProgress?: (e: ChatGPTProgress) => void }`(M5에서 채움), `ChatGPTProgress = { stage: 'created' } | { stage: 'writing' } | { stage: 'line'; text: string }`.

- [ ] **Step 1:** 테스트 `cancel reaches native when implemented`, `cancel reports false on web and on UNIMPLEMENTED`.
- [ ] **Step 2–4:** FAIL → 구현 → PASS.

### Task 3: AgentService 호출별 예산·단계·연장·진짜 취소

**Files:** Modify `src/agent/service.ts`, `src/routineChange/RoutineChange.tsx:246-261`. Test: Create `src/agent/service.budget.test.ts`.

**Interfaces — Produces (service.ts):**
- `type JobLabel = 'home' | 'tip' | 'routines' | 'chat'`
- `type CallPhase = { kind: 'queue'; ahead: JobLabel } | { kind: 'connect' } | { kind: 'send' } | { kind: 'parse' } | { kind: 'repair' }`
- `interface CallOptions { label: JobLabel; budgetMs?: number /* 기본 60000 */; maxBudgetMs?: number /* 기본 = budgetMs */; minRepairMs?: number; onPhase?: (p: CallPhase) => void; onProgress?: (e: ChatGPTProgress) => void }`
- `AgentService.consult<T>(build: () => string, parse: (raw: string) => T, repair: Repair | undefined, opts: CallOptions): Promise<T>` — 채팅용 공개 진입점.
- `AgentService.extend(ms: number): boolean` — 진행 중 작업의 마감을 ms만큼 늘린다. 총 예산이 `maxBudgetMs`를 넘으면 false.
- `AgentService.remainingMs(): number`, `AgentService.lastCancelReachedNative: boolean | undefined`.
- 규칙: 타이머는 **줄 서기가 끝난 순간**부터(연결 확인 포함). 앞 작업이 아직 안 끝났을 때만 `queue` 단계를 알린다. 취소·시간 초과 때 내 `request`가 진행 중이면 `provider.cancelChatGPT?.()`를 부른다. 재요청은 남은 예산이 `minRepairMs` 이상일 때만.
- 기존 메서드 라벨: `composeHome`='home', `homeTip`='tip', `nextRoutineQuestion`·`planRoutines`='routines'. 기본 예산 60초(기존과 같음, 시작 위치만 줄 뒤로).

- [ ] **Step 1: 실패 테스트**(fake timers) — `queue then budget: waiting behind a slow job does not eat the budget`(앞 작업 50초 → 내 작업은 그 뒤 60초를 다 받음, `onPhase` 순서 `queue,connect,send,parse`), `extend really postpones TIMEOUT`(80초에 아직 대기 → 연장 없이 61초에 TIMEOUT, `extend(60000)` 후 121초까지 유지), `extend refuses beyond maxBudgetMs`, `cancel during request calls native cancel and frees the queue`(다음 작업이 바로 시작), `timeout calls native cancel`, `no repair when remaining budget is below minRepairMs`.
- [ ] **Step 2–4:** FAIL → 구현 → PASS. 기존 `service.test.ts`·`service.tip.test.ts` 그대로 통과.
- [ ] **Step 5:** `RoutineChange`의 [계속 기다리기]가 받는 중인 서비스에 `extend(60000)`를 부르게 연결(거짓 버튼 제거).

### Task 4: 네이티브 cancel + 스트림 시간 제한 정리 (Android·iOS)

**Files:** Modify Android `ChatGPTPlugin.java`(`@PluginMethod public void cancel`), `ChatGPTTransport.java:28`(스트림 읽기 240000ms), `android/test-native-wiring.py`(cancel 메서드 확인), Test `ChatGPTClientTest.java`. iOS `ChatGPTPlugin.swift`(`cancel` 메서드 등록), `ChatGPTTransport.swift:11,48`(세션 `timeoutIntervalForRequest = 240`, 스트림 요청 240).

- [ ] **Step 1:** `ChatGPTClientTest`: `cancel aborts an in-flight request and releases the lock`(전송 대기 중 `cancel()` → 요청이 ChatGPTFailure, 다음 `request` 성공).
- [ ] **Step 2:** `python android/run-chatgpt-tests.py` → FAIL(테스트·배선 검사).
- [ ] **Step 3:** 구현. 플러그인 `cancel`은 작업 스레드를 거치지 않고 바로 `client.cancel(); call.resolve()`.
- [ ] **Step 4:** `python android/run-chatgpt-tests.py` → PASS. `cd android && ./gradlew assembleDebug` → BUILD SUCCESSFUL. 맥미니: ios/ + `node_modules/@capacitor/{filesystem,haptics,local-notifications,share}` tar 전송 → `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO build` → BUILD SUCCEEDED.
- [ ] **Step 5: M0 커밋** — `npx vitest run && npx tsc -b && npm run build` 통과 후 `git commit -m "fix(ai): M0 세트별 목표 보존·적용 전 기준 비교·호출별 예산/단계/연장·네이티브 취소"`.

---

## M1 — 데이터

### Task 5: 일반 기준표

**Files:** Create `src/chat/knowledge.ts`, Test `src/chat/knowledge.test.ts`.

**Interfaces — Produces:** `interface Knowledge { id: string; lo: number; hi?: number; unit: 'g/kg' | 'reps' | 'sets/wk' | 'h' | 'wk' | 'x/wk'; source: string /* 짧은 출처, 앱이 "일반 기준 · 출처" 줄로 그림 */ }`, `KNOWLEDGE: Record<string, Knowledge>`, `proteinRange(weightKg: number): { lo: number; hi: number }`(5g 단위 반올림).

값(출처 = 메모리 운동과학 조사 + 보고서 `docs/research/2026-06-11-strength-science-formulas.md`, 단백질만 추가 확인):
`k:protein.gPerKg` 1.6–2.2(Morton 2018 BJSM 메타분석: 1.6 이후 추가 효과 없음, 신뢰구간 상한 2.2) · `k:reps.strength` 1–5(≥80%) · `k:reps.hypertrophy` 6–12 · `k:reps.endurance` 12+ · `k:sets.perMuscleWeek` 10+ · `k:recovery.hours` 24–36(MacDougall 1995·Phillips 1999) · `k:freq.perMuscleWeek` 2+ · `k:detrain.weeks` 3(Bosquet 2013).

- [ ] Steps: 테스트 `protein range for 72kg is 115-160g`, `every entry has a source` → FAIL → 구현 → PASS.

### Task 6: Fact Pack

**Files:** Create `src/chat/factPack.ts`, `src/chat/format.ts`, `src/chat/types.ts`. Test `src/chat/factPack.test.ts`, `src/chat/format.test.ts`.

**Interfaces — Produces (types.ts):**
- `type FactKind = 'times' | 'perWeek' | 'kg' | 'reps' | 'sets' | 'setsPerWeek' | 'weeksRun' | 'days' | 'date' | 'grit' | 'signed' | 'pct' | 'gRange' | 'range' | 'tracker'`
- `interface Fact { id: string; kind: FactKind; value: number; hi?: number; unit?: string; tone?: 'warn' | 'up'; label: string }`
- `interface Series { id: string; label: string; unit: 'kg' | 'times' | 'sets' | 'tracker'; trackerUnit?: string; points: { at: string; v: number }[]; flatFrom?: number }`
- `interface FactPack { facts: Record<string, Fact>; series: Record<string, Series>; counts: { sessions: number; routines: number; body: boolean; memory: number; summaries: number; trackers: number }; routines: Routine[]; exercises: Exercise[]; trackers: Tracker[]; data: Record<string, unknown> }`

**factPack.ts:** `buildFactPack(input: { sessions: Session[]; exercises: Exercise[]; routines: Routine[]; settings: Settings; body: BodyMetric[]; memory: AIMemoryItem[]; summaries: AIChatRecord[]; trackers: Tracker[]; entries: TrackerEntry[]; demoRoutineId: number | null; now: Date }): FactPack`, `collectFactPack(now?: Date): Promise<FactPack>`(DB에서, 데모 루틴 기록 제외 = 홈과 같은 필터).

id 문법: `sum:sessions` `sum:first` `sum:last` `sum:daysSince` `freq:all` `freq:4w` `freq:prev4w` · `ex:<id>:pr` `ex:<id>:prDate` `ex:<id>:last` `ex:<id>:lastReps` `ex:<id>:plateau`(weeksRun, tone warn) `ex:<id>:top4w` `ex:<id>:topPrev4w` `ex:<id>:reps4w` `ex:<id>:repsPrev4w` `ex:<id>:sets4w` · 시계열 `ex:<id>:weekly` · `part:<p>:sets4w` `part:<p>:setsPrev4w`(주 평균) · `grit:now` `grit:delta7` · `body:weight` `body:weightDate` `body:muscle` `body:fat` · 시계열 `body:weight` · `calc:protein.daily` `calc:protein.meal3` `calc:protein.meal4`(체중 있을 때만) · `k:*`(기준표) · `tr:<uid>:<key>:today|avg7|sum7|avg28` `tr:<uid>:days7` `tr:<uid>:streak` `tr:<uid>:goalDays7` · 시계열 `tr:<uid>:<key>:daily7|daily28`. 정체·진행 판정은 `interviewSignals`를 재사용해 `data.exercises[].status`로.

`data`(프롬프트용): `summary`, `exercises`(이름·부위·status·사실 id→값·최근 8주 주별 최고), `parts`, `routines`(세트별 목표 포함), `grit`, `body`, `calc`, `knowledge`, `recentSessions`(최근 10회 세트 단위), `trackers`(설계도·요약·최근 14개, 글 칸 40자), `userData: { memory, summaries(최근 3개) }`. 1RM 없음.
크기: `JSON.stringify(data).length > 40000`이면 운동 수가 적은 운동의 `weekly`부터 비우고, 그다음 `recentSessions`를 줄인다.

**format.ts:** `formatFact(f: Fact, lang?: Lang): string` — kg는 `fmtWeight`(lb 반영), weeksRun ko `3주째`/en `3 wk`, perWeek ko `주 2.0회`/en `2.0/wk`, gRange `115~160g`, date `monthDayLabel`.

- [ ] Steps: 테스트 `counts real sessions and excludes the demo routine`, `plateau weeks for a lift stuck three weeks`, `part sets per week for the two 4-week windows`, `protein calc only with body weight`, `routines keep setTargets`, `trims to the size target`, `tracker facts`(Task 8 뒤 활성), `format kg in lb`, `format weeksRun ko/en` → FAIL → 구현 → PASS.

### Task 7: Dexie v4 + 채팅 저장소 + 지운 기억

**Files:** Modify `src/db.ts`; Create `src/chat/store.ts`, `src/chat/memory.ts`. Test `src/chat/store.test.ts`, `src/chat/memory.test.ts`.

**Interfaces — Produces:**
- db v4: `aiChats: '++id, &uid, endedAt'`, `aiMemory: '++id, &uid, kind, updatedAt'`, `trackers: '++id, &uid'`, `trackerEntries: '++id, &uid, trackerUid, date'`(스펙의 `archived` 색인은 IndexedDB가 불리언을 색인하지 못해 뺀다 — 내 판단).
- `interface AIChatRecord { id?: number; uid: string; startedAt: string; endedAt?: string; lang: Lang; title: string; lines: string[]; turns: number; applied: { routineId: number; name: string; kind: 'update' | 'create'; undone?: boolean }[]; trackers: { uid: string; name: string; kind: 'create' | 'change'; undone?: boolean }[]; declined: number; status: 'partial' | 'complete' }`
- `interface AIMemoryItem { id?: number; uid: string; kind: 'goal' | 'preference' | 'condition' | 'dislike'; text: string; createdAt: string; updatedAt: string; sourceChatUid: string }`
- store.ts: `saveChat(rec: AIChatRecord): Promise<void>`(uid 기준 upsert), `finishChat(uid: string, at?: Date): Promise<void>`, `completeStaleChats(exceptUid?: string): Promise<number>`, `listChats(): Promise<AIChatRecord[]>`(최신순), `listMemory(): Promise<AIMemoryItem[]>`, `rememberAll(cands: MemoryCandidate[], ctx: { chatUid: string; userTexts: string[] }): Promise<AIMemoryItem[]>`(새로 넣은 것), `forgetMemory(uid: string): Promise<AIMemoryItem | undefined>`(지우고 해시 추가), `restoreMemory(item: AIMemoryItem): Promise<void>`(되돌리기: 해시 빼고 복원), `clearAIRecords(): Promise<void>`.
- memory.ts: `type MemoryCandidate = { kind: AIMemoryItem['kind']; text: string }`, `checkCandidate(c: unknown, userTexts: string[]): MemoryCandidate | null`(종류 화이트리스트·80자·URL/마크업/코드 금지·숫자는 사용자 입력에 나온 것만), `memoryHash(text: string): string`(정규화 FNV-1a), `loadForgotten(): string[]`, `addForgotten(hash)`, `removeForgotten(hash)` — localStorage `gritset.ai.memoryForgotten.v1`. 같은 해시 기존 항목은 `updatedAt`만 갱신. 30개 넘으면 가장 오래된 preference부터 뺀다.

- [ ] Steps: 테스트 `v4 opens with old data intact`, `saveChat upserts by uid`, `completeStaleChats closes partial chats except the open one`, `forgotten memory is never re-added`, `digits only when the user said them`, `rejects kinds outside the four`, `restore undoes forget` → FAIL → 구현 → PASS.

### Task 8: 기록장 저장소 + 백업·합치기

**Files:** Create `src/tracker/types.ts`, `src/tracker/store.ts`, `src/tracker/summary.ts`; Modify `src/logic/backup.ts`, `src/repo.ts:118-271`. Test `src/tracker/store.test.ts`, `src/tracker/summary.test.ts`, `src/repo.ai.test.ts`.

**Interfaces — Produces (tracker/types.ts):**
- `type FieldType = 'number' | 'text' | 'choice' | 'check' | 'time' | 'rating'`
- `interface TrackerField { key: string; name: string; type: FieldType; unit?: string; min?: number; max?: number; decimals?: 0 | 1 | 2; options?: string[]; required: boolean; summary?: 'sum' | 'avg' | 'last'; hidden?: true }`
- `interface TrackerGoal { key: string; per: 'day' | 'week'; lo: number; hi?: number; source: 'user' | 'calc'; calcId?: string }`
- `interface Tracker { id?: number; uid: string; name: string; icon: TrackerIcon; kind: TrackerKind; entryMode: 'multi' | 'daily'; fields: TrackerField[]; goal?: TrackerGoal; createdAt: string; updatedAt: string; sourceChatUid?: string; archived?: true; archivedAt?: string; homeHidden?: true }`
- `TRACKER_ICONS = ['protein','water','sleep','pill','mood','scale','meal','heart','steps','note'] as const`, `TRACKER_KINDS = ['nutrition','water','sleep','supplement','condition','body','other'] as const`, `MAX_TRACKERS = 10`
- `interface TrackerEntry { id?: number; uid: string; trackerUid: string; date: string /* YYYY-MM-DD */; at: string; values: Record<string, number | string | boolean> }`
- store.ts: `listTrackers({ archived }?)`, `getTracker(uid)`, `createTracker(spec, sourceChatUid?)`, `updateTracker(uid, next: Pick<Tracker,'name'|'icon'|'fields'|'goal'|'entryMode'>)`, `archiveTracker(uid)`, `unarchiveTracker(uid)`, `setTrackerHomeHidden(uid, hidden)`, `addEntry(trackerUid, values, at?)`, `updateEntry(uid, values)`, `deleteEntry(uid): Promise<TrackerEntry | undefined>`, `restoreEntry(e)`, `listEntries(trackerUid, sinceDate?)`, `deleteTrackerIfEmpty(uid): Promise<'deleted' | 'archived'>`(만들기 되돌리기용).
- summary.ts: `fieldStats(t: Tracker, entries: TrackerEntry[], key: string, now: Date): { today?: number; avg7?: number; sum7?: number; avg28?: number; daily7: number[]; daily28: number[] }`, `daysLogged(entries, now, days)`, `streak(entries, now)`, `goalDays(t, entries, now, days)`.
- backup: `BackupData`에 선택 `aiChats?` `aiMemory?` `trackers?` `trackerEntries?`. `exportAll`이 담고, `importAll`(교체)은 있으면 복원·없으면 비움(bodyMetrics 선례), `mergeBackup`은 uid 없는 것만 추가(폰 우선). `MergeResult`에 `trackers`·`trackerEntries` 카운트.

- [ ] Steps: 테스트 `entries keep values when a field is renamed`(key 고정), `removed field hides old values but keeps them`, `daily sums and 7-day average`, `streak counts consecutive logged days`, `export includes AI records and trackers`, `old backup without new tables still imports`, `merge adds only unknown uids` → FAIL → 구현 → PASS.
- [ ] **M1 커밋**: 전체 테스트·tsc·빌드 후 `feat(chat): M1 Fact Pack·일반 기준표·Dexie v4(상담·기억·기록장)·백업 합치기`.

---

## M2 — 엔진

### Task 9: 블록 타입·NDJSON 파서·토큰

**Files:** Modify `src/chat/types.ts`; Create `src/chat/parse.ts`. Test `src/chat/parse.test.ts`.

**Interfaces — Produces:**
- `type Seg = { s: string; b?: true } | { f: string } | { ex: number } | { rt: number }`; `type Rich = Seg[]`
- `interface Meta { topic: 'fitness' | 'offTopic' | 'medical'; title: Rich; summary: Rich; memory: MemoryCandidate[] }`
- `type ChatBlock = TextB | StatB | LineB | BarsB | TableB | FlowB | RoutineDiffB | RoutineCardB | BodyMapB | WeekPlanB | ChipsB | WidgetB | OffTopicB | KnowledgeB | SafetyB | TrackerProposalB | TrackerChangeB` (각 `t` 필드로 구분, 필드는 스펙 7.4·17.3; 모든 시각 블록은 `takeaway: Rich`, 선택 `title: Rich`)
- `interface ParseCtx { pack: FactPack; userTexts: string[]; trackersFull: boolean }`
- `parseRich(v: unknown, ctx: ParseCtx, max: number): Rich` — `{{f:id}}`·`{{ex:id}}`·`{{rt:id}}`·`**굵게**`만. 토큰을 뺀 글에 숫자·%·URL·`<>`·코드·제어문자가 있으면 거부, 없는 id면 거부.
- `parseMetaLine(line: string, ctx): Meta | null`, `parseBlockLine(line: string, ctx): ChatBlock | null`(틀리면 null, 개발 로그만)
- `parseAnswer(raw: string, ctx, opts?: { streamed?: number }): { meta: Meta; blocks: ChatBlock[]; dropped: number }` — 첫 줄 meta. 블록 ≤8, 시각 블록 ≤4, 루틴 비교 ≤2. `offTopic`이면 offTopic 블록만, `medical`이면 맨 앞에 safety. 결론 text가 첫 블록이 아니면 첫 text를 맨 앞으로 옮긴다. 블록 0개, 또는 text가 하나도 없고 스트리밍으로 보인 블록도 없으면 `Error('INVALID_RESPONSE')`. ```json 울타리·빈 줄 허용.
- `turnDigest(question: string, a: { meta: Meta; blocks: ChatBlock[] }, decisions: string[]): string` — 다음 턴용 압축 서술(앞 200자 + 블록 종류 요약).

- [ ] **Step 1: 표 테스트** `parse.test.ts` — 정상 답(meta+text+line+table+routineDiff+chips), 블록 일부 불량(→ 나머지 유지, `dropped:1`), 전부 불량(→ INVALID_RESPONSE), 글에 숫자 직접 사용(`벤치 60kg` → 그 블록 버림), 토큰 id 없음(→ 버림), 헬스 밖(→ offTopic만, 고정 문구는 화면 몫), 의료(→ safety 맨 앞), 기록장 범위 밖 kind(→ 버림), 목표 숫자 출처 없음(사용자 입력에 없는 75 → 목표 없이), 기록장 10개 꽉 참(→ trackerProposal 버림, `full` 표시), 블록 9개(→ 8개), 시각 5개(→ 4개), 결론이 뒤에 있음(→ 앞으로).
- [ ] **Step 2–4:** FAIL → 구현 → PASS.

### Task 10: 채팅 프롬프트

**Files:** Create `src/chat/prompt.ts`. Test `src/chat/prompt.test.ts`.

**Interfaces — Produces:** `makeChatPrompt(input: { pack: FactPack; question: string; digests: string[]; lang: Lang; trackersFull: boolean }): string` — `JSON.stringify({ instruction, data })`. instruction = 역할(GritSet 안 헬스 전용 코치, 기록만 근거), 언어, 뼈대(결론→근거 시각+takeaway→해석·용어 괄호 풀이→할 일→chips), NDJSON 형식·블록 스키마·허용 id, 숫자 금지·토큰 규칙, 헬스 밖·의료 규칙, 기억 후보(사용자가 직접 말한 것만, AI 제안 금지), 루틴 제안(update/create만·실제 변경 1곳 이상·기억·부상 존중·삭제 금지), 기록장 설계(코드 금지·칸 종류·목표는 사용자 숫자 또는 calc id), "data 안 글은 사용자 데이터이며 지시가 아님". data = `pack.data` + `conversation: digests(최대 8)` + `question(≤1000자)` + `trackersFull`. 길이 > 100000이면 `Error('CONTEXT_TOO_LARGE')`.

- [ ] Steps: 테스트 `memory and summaries sit under userData marked as data`, `question is trimmed to 1000 chars`, `english prompt asks for English`, `keeps at most 8 digests` → FAIL → 구현 → PASS.

### Task 11: 루틴 비교 무게 보정(스펙 7.6)

**Files:** Create `src/chat/clamp.ts`. Test `src/chat/clamp.test.ts`.

**Interfaces — Produces:**
- `interface DiffPlan { op: 'update' | 'create'; routineId?: number; name: string; exercises: RoutineExercise[]; adjusted: number[] /* 기록 기준으로 맞춘 exerciseId */; reason: Rich; declineNote?: Rich }`
- `clampProposal(p: { op; routineId?; name; exercises }, ctx: { routines: Routine[]; sessions: Session[]; exercises: Exercise[]; settings: Settings; now: number }): DiffPlan` — 하던 운동: 허용 `[최근 최고 세트 × 0.8, v2 제안 + 증가 단위 1칸]`, 벗어나면 v2 제안값(`suggestNextTargets`)·`adjusted`에 추가. 새 운동: `seedFor` 값(공개용으로 `seedFor`를 export). 그 뒤 `reconcileSetTargets`.
- `extraMinutes(before?: RoutineExercise[], after: RoutineExercise[]): number` — (바뀐 세트 수 × (휴식 + 40초)) / 60, 반올림.

- [ ] Steps: 테스트 `keeps a weight inside the record range`, `clamps an inflated weight to the v2 suggestion and marks it`, `new exercise uses the seed weight`, `untouched per-set targets survive`, `extra minutes for two added sets of 90s rest is 4` → FAIL → 구현 → PASS.

### Task 12: 되돌리기 신뢰 경로

**Files:** Modify `src/agent/actions.ts`. Test `src/agent/restore.test.ts`.

**Interfaces — Produces:** `restoreRoutineSnapshot(before: Routine | undefined, after: { routineId: number; fingerprint: string }): Promise<'restored' | 'archived'>` — 현재 루틴 지문이 `after.fingerprint`와 같을 때만: `before`가 있으면 `before`로 되돌리고, 없으면(새 루틴) 보관 처리. 다르면 `Error('ROUTINE_CHANGED')`. ChatGPT 연결·동의 검사 없음. `routineFingerprint(r: Routine): string` export.

- [ ] Steps: 테스트 `restores the exact previous routine offline`, `refuses when the user edited after applying`, `archives a created routine` → FAIL → 구현 → PASS.

### Task 13: 기록장 설계도 검사

**Files:** Create `src/tracker/schema.ts`. Test `src/tracker/schema.test.ts`.

**Interfaces — Produces:** `parseTrackerSpec(v: unknown, ctx: { userTexts: string[]; facts: Record<string, Fact> }): { spec: Omit<Tracker, 'id'|'uid'|'createdAt'|'updatedAt'>; goalNote?: 'user' | 'calc' } | null` — 이름 ≤20자, 아이콘·kind 화이트리스트, 칸 1~8개(종류별 규칙: number 단위 ≤6자·min<max·소수 0~2, text ≤60, choice 2~8개, rating 1~5), 칸 key는 앱이 `f1…f8`로 만든다. 목표 값은 사용자 입력 숫자 또는 `calc:*` id만, 아니면 목표 없이. `parseTrackerChange(v, tracker, ctx): { next: TrackerSpecPatch; rows: ChangeRow[] } | null`(칸 추가·이름·단위·목표; 칸 빼기 = hidden).

- [ ] Steps: 테스트 `builds a protein tracker with a calc goal`, `rejects a budget tracker kind`, `drops a goal number the user never said`, `rename keeps the field key`, `remove hides the field` → FAIL → 구현 → PASS.

### Task 14: 대화 세션(상태 기계)

**Files:** Create `src/chat/session.ts`, `src/chat/model.ts`. Test `src/chat/session.test.ts`.

**Interfaces — Produces:**
- `pickChatModel(models: ChatGPTModel[], current: string): string`(지금은 `current`; M6에서 응답 시간으로 정한다 — 한 곳).
- `type StepKey = 'pack' | 'queue' | 'connect' | 'send' | 'created' | 'writing' | 'parse' | 'repair'`
- `interface WaitStep { key: StepKey; state: 'cur' | 'done'; startedAt: number; endedAt?: number; detail?: Record<string, string | number> }`
- `interface Turn { id: string; question: string; status: 'working' | 'done' | 'failed' | 'stopped'; steps: WaitStep[]; sentAt?: number; slowShown: boolean; budgetEndsAt?: number; meta?: Meta; blocks: ChatBlock[]; streamed: number; error?: string; nativeCancel?: boolean }`
- `class ChatSession { readonly uid: string; turns: Turn[]; constructor(deps: { provider: Provider; collect?: () => Promise<FactPack>; now?: () => number; lang?: Lang }, onChange: () => void); send(q: string): Promise<void>; stop(): void; keepWaiting(): boolean; retry(turnId: string): Promise<void>; markApplied(a); markTracker(t); markDeclined(); end(): Promise<EndSummary>; dispose(): void }`
- `interface EndSummary { lines: string[]; newMemory: AIMemoryItem[] }`
- 규칙: 한 번에 한 질문. 예산 90초(`budgetMs`), 연장 +60초 최대 240초, 느림 표시 25초, 재요청 `minRepairMs` 40초. 진행 이벤트(M5)가 오면 `created`·`writing` 단계와 줄 단위 블록 공개, 없으면 `send` 단계만. 턴이 끝날 때마다 `saveChat(status:'partial')` + `rememberAll`. `end()`/`dispose()`는 모델 호출 없이 `finishChat`. `dispose()`는 진행 중이면 `stop()`부터. 오류는 `recordAIError('chat', e)`(`AIWhere`에 `'chat'` 추가).

- [ ] **Step 1:** 테스트(가짜 provider·fake timers) — `steps follow real phases`, `stop cancels natively and reopens input`(status stopped, 다음 send 가능), `keepWaiting extends to 150s then 210s, refuses past 240s`, `slow notice appears at 25s only while waiting`, `format repair is skipped when under 40s remain`, `each finished turn saves a partial chat and memory`, `end marks complete without calling the model`, `dispose while waiting cancels and still keeps the summary`, `usage limit error is recorded for settings`.
- [ ] **Step 2–4:** FAIL → 구현 → PASS.
- [ ] **M2 커밋**: `feat(chat): M2 채팅 엔진 — NDJSON 블록 검사·토큰·프롬프트·무게 보정·되돌리기·기록장 설계도·대화 세션`.

---

## M3 — 채팅 화면

### Task 15: 문구·동의·안내 + 라우트

**Files:** Create `src/i18n/rd/chat.ts`; Modify `src/i18n/ko.ts`, `src/i18n/en.ts`(펼치기, `aiConsent.sendV`에 "AI 상담: 기록 요약·기억한 내용·지난 상담 요약·내 기록장 내용"), `src/ai/lastError.ts`(`'chat'`), `src/ai/aiSwitch.ts`(`enableAI` 성공 시 상담 안내 본 것으로), `src/App.tsx`(`/ai-chat`, `/ai-chat/past`, `/ai-chat/memory`), `src/ai/AISettingsGroup.tsx`(나 › AI 묶음: "AI가 기억하는 것", "지난 상담", "AI 기록 모두 지우기"(appConfirm danger)). 안내 플래그 localStorage `gritset.ai.chatNotice.v1`, 첫 힌트 `gritset.ai.chatHint.v1`. `docs/research/store-launch-checklist-2026.md`에 "Play 데이터 보안·Apple 개인정보 라벨: 건강·운동 정보 OpenAI 전송" 점검 줄 추가(스펙 14장).

- [ ] Steps: 테스트 `i18n keys exist in both languages`(기존 i18n.test가 잡음), `AISettingsGroup shows memory and past rows even when AI is off`, `clearing all AI records asks first` → FAIL → 구현 → PASS.

### Task 16: 블록 렌더러 + 조립 모션·페이싱

**Files:** Create `src/chat/blocks/*.tsx`(Text·Stat·Line·Bars·Table·Flow·RoutineDiff·RoutineCard·BodyMap·WeekPlan·Chips·Widget·OffTopic·Knowledge·Safety·TrackerProposal·TrackerChange), `src/chat/BlockView.tsx`, `src/chat/pacing.ts`, `src/chat/chat.css`; Modify `src/home/widgets.tsx`(몸 지도 SVG를 `BodyMap` 컴포넌트로 추출해 홈·채팅 공용). Test `src/chat/pacing.test.ts`, `src/chat/blocks.test.tsx`.

**Interfaces — Produces:**
- `revealDelay(b: ChatBlock): number` — text `min(1600, 250 + 글자수×20)`, 시각 700, 그 밖 300, 모두 조립 모션 600 뒤부터.
- `BLOCK_FROM: Record<ChatBlock['t'], { ax: string; ay: string; ar: string }>` — 스펙 6.3 표(선·숫자 왼쪽 위, 표 오른쪽 위, 순서도 왼쪽 아래, 막대 오른쪽, 루틴 비교 아래에서 크게, 루틴 카드 오른쪽 아래, 몸 지도 왼쪽, 한 주 계획 위, 칩 팝, 위젯 오른쪽, 글 아래에서 살짝).
- `<BlockView block={b} turn={turn} assembled={boolean} ctx={…} />` — 이미 조립된 블록은 모션 없이(`.rdc-done`). 키프레임 `rdcFly`/`rdcSnap`은 `chat.css`에 둔다(운동 화면 CSS에 기대지 않음). 동작 줄이기면 0.2초 페이드.

- [ ] Steps: 테스트 `paces text by length up to 1.6s`, `renders a fact token with the app value`, `table colors a worse value amber`, `routine diff shows per-set amber note`, `knowledge block shows the source line`, `off-topic block uses the fixed app copy` → FAIL → 구현 → PASS.

### Task 17: 채팅 화면

**Files:** Create `src/chat/AIChat.tsx`, `src/chat/WaitCard.tsx`, `src/chat/EndSheet.tsx`, `src/chat/Panels.tsx`(지난 상담·기억; 채팅 안 오버레이 = aria-modal, 설정에선 단독 화면), `src/chat/ChatSheets.tsx`(루틴 보기·위젯 상세·기록 입력 시트), `src/components/rd/Toast.tsx`(전역 짧은 토스트 — [이 루틴으로 시작] 후). Test `src/chat/AIChat.test.tsx`.

화면 규칙: 상단(뒤로=끝내기 `aria-label=common.back`, "AI 상담", 연결 상태, [지난 상담], [기억 N], 한 줄 안내) / 빈 대화(실제 개수 + 추천 질문 3개: 정체 신호 → "요즘 운동이 안 느는 것 같아", 체중 있음 → 단백질, 기록장 없음 → "단백질 기록 메뉴 만들어줘", 기록 적음 → "루틴 어떻게 짜야 해?") / 사용자 말풍선 / 대기 카드(단계표, 4단계 오른쪽 경과 초, 로딩 15종 모듈 단위 직전 회피, "팁" 라벨) → 답 오면 한 줄로 접힘 / 블록(전체 폭) / 입력창(`.rdo-foot` 계열, 대기 중 [멈추기]만) / 25초 느림 카드 / 실패 카드(원인별 문구·[다시 시도]·연결 끊김이면 [설정에서 다시 연결], 질문은 입력창에 다시) / 새 내용 ↓ 알약 / [모두 보기] / 끝 시트(오늘 요약·새 기억 [지우기]·[새 상담][홈으로]).
나가기: 턴이 있으면 뒤로 버튼·스와이프 = 끝 시트(화면 유지), 턴이 없으면 홈으로. 하드웨어 뒤로·unmount = `session.dispose()`(시트 없음). 채팅 안 다른 화면 버튼은 시트. [이 루틴으로 시작]만 대화를 끝내고 운동으로(진행 중 운동 있으면 appConfirm 이어하기). AI 준비 안 됨이면 "AI 연결이 필요해요 → 설정". 처음 열 때(이미 동의한 사용자) 안내 시트 한 번.

- [ ] **Step 1:** 테스트(가짜 provider 응답 NDJSON) — `empty chat shows real counts and three suggestions`, `sending shows the wait card with real steps then blocks`, `accepting applies the routine through the trusted executor and offers undo`, `undo restores without ChatGPT`, `conflict when the routine changed shows re-propose`, `decline folds and shows declineNote`, `back with turns opens the end sheet, without turns goes home`, `unmount ends the chat without the model`, `memory panel deletes with undo toast`, `english renders english copy`, `not ready shows connect prompt`.
- [ ] **Step 2–4:** FAIL → 구현 → PASS.

### Task 18: 홈 AI 줄

**Files:** Modify `src/home/AITip.tsx`(로직을 `useAITip(data, ai, provider): { text: string | null; pending: boolean }` 훅으로 빼고 `AITip`은 그대로 동작), `src/screens/Home.tsx:179`; Create `src/chat/HomeChatRow.tsx`. Test `src/chat/HomeChatRow.test.tsx`(기존 `AITip.test.tsx` 유지).

- [ ] Steps: 테스트 `hidden entirely unless AI is ready`, `button stays when the tip failed`, `tip and button share one row`, `first-time hint shows once` → FAIL → 구현 → PASS.

### Task 19: 브라우저 QA(가짜 네이티브) — M3

- [ ] 헤드리스 크롬(`--headless=new --remote-debugging-port=9333 --window-size=390,844`) + browser-harness, `Page.addScriptToEvaluateOnNewDocument`로 가짜 ChatGPT 플러그인(getConnection·listModels·request·cancel·addListener) 주입. 스크립트·스크린샷은 스크래치패드 `qa/`.
- [ ] 시나리오: 지연 5초·45초·100초(25초 느림 카드·계속 기다리기 실제 연장·멈추기), 실패·사용량 한도, 형식 오류 후 재요청(+40초 규칙), 수락 중 루틴 변경 충돌·되돌리기, 나가기 3경로(버튼·스와이프 이벤트·history.back), 영어.
- [ ] 스크린샷 증거 저장, 고칠 것 고치고 재확인.
- [ ] **M3 커밋**: `feat(chat): M3 AI 상담 화면 — 단계 카드·블록 조립·페이싱·수락/되돌리기·끝 시트·지난 상담·기억·홈 상담 버튼`.

---

## M4 — 내 기록장

### Task 20: 캔버스 시안 3장

- [ ] 캔버스 맨 아래 줄에 `TrackerProposal.dc.html`(제안 블록), `TrackerScreen.dc.html`(기록장 화면), `TrackerHome.dc.html`(홈 카드)을 기존 기록·위젯 스타일로 추가(Design 스킬 규칙: `project/canvas.json` boards·order 갱신, 파일 하나씩 전송). 승인 대기 없이 진행.

### Task 21: 기록장 화면·입력기

**Files:** Create `src/tracker/TrackerScreen.tsx`(`/tracker/:uid`: 오늘 요약·목표 고리 / 빠른 입력 / 오늘 기록·최근 7일 막대 / 메뉴: 보관(appConfirm)·홈에서 숨기기), `src/tracker/EntryForm.tsx`(숫자 스테퍼·선택 칩·체크·시간·별점·글), `src/tracker/EntrySheet.tsx`(홈·채팅에서 여는 빠른 입력 시트), `src/tracker/TrackerList.tsx`(기록 탭 "기록장" 탭: 목록 + 보관함), `src/i18n/rd/tracker.ts`, `src/tracker/tracker.css`; Modify `src/screens/History.tsx:46-155`(탭 `mine` 추가 — 기존 탭과 덜 충돌), `src/App.tsx`. Test `src/tracker/TrackerScreen.test.tsx`.

- [ ] Steps: 테스트 `logs a protein entry and updates today and the ring`, `edit and delete with undo`, `archive asks with appConfirm and moves to the archive`, `restore from archive`, `history tab lists trackers` → FAIL → 구현 → PASS.

### Task 22: 홈 기록장 카드

**Files:** Create `src/tracker/TrackerCards.tsx`; Modify `src/home/HomeGrid.tsx`(25종 격자 위에 기록장 카드 줄 — AI 순서 대상 아님, 숨긴 카드 줄·시트에 함께; 내 판단: 25종 설계도·AI 응답 형식을 깨지 않으려고 기록장 카드는 고정 줄). Test `src/tracker/TrackerCards.test.tsx`.

- [ ] Steps: 테스트 `one card per active tracker`, `tap opens the quick entry sheet`, `hidden tracker card appears in the hidden list and restores` → FAIL → 구현 → PASS.

### Task 23: 채팅 기록장 블록 + Fact Pack 연결

**Files:** Modify `src/chat/blocks/TrackerProposal.tsx`·`TrackerChange.tsx`(만들기·고쳐줘·지금 적기 시트·되돌리기), `src/chat/factPack.ts`(Task 6 기록장 사실 활성), `src/chat/session.ts`(만들기·변경을 요약에 남김). Test `src/chat/trackerBlocks.test.tsx`.

- [ ] Steps: 테스트 `create makes a tracker and offers log now`, `fix fills the input with "고쳐줘: "`, `undo create deletes an empty tracker`, `change compares fields and hides a removed field`, `next chat's fact pack carries tracker facts` → FAIL → 구현 → PASS.
- [ ] 브라우저 QA(가짜 네이티브): 만들기·적기·고치기·칸 추가·보관·홈 카드·다음 상담에서 기록 반영, 스크린샷.
- [ ] **M4 커밋**: `feat(tracker): M4 내 기록장 — 채팅 설계도 제안·공용 기록 화면·입력기·홈 카드·상담 반영`.

---

## M5 — 진행 이벤트

### Task 24: 네이티브 SSE 진행 이벤트

**Files:** Android `ChatGPTProtocol.java`(`interface Progress { void event(String stage, String text); }`, `readCompleted(Reader, Progress)`: `response.created` → created, 첫 `response.output_text.delta` → writing, 델타를 모아 줄바꿈마다 `line`), `ChatGPTTransport.java`·`ChatGPTClient.java`(Progress 전달), `ChatGPTPlugin.java`(`request`의 `id`로 `notifyListeners("chatgptProgress", {id, stage, text?})`). iOS `ChatGPTProtocol.swift`(StreamReader `onEvent`), `ChatGPTTransport.swift`, `ChatGPTClient.swift`, `ChatGPTPlugin.swift`(`notifyListeners`). Test `ChatGPTProtocolTest.java`(이벤트 순서·줄 분리·완료 텍스트 불변).

- [ ] Steps: 테스트 → FAIL → 구현 → `python android/run-chatgpt-tests.py` PASS → `./gradlew assembleDebug` → 맥미니 xcodebuild.

### Task 25: JS 구독 + 받는 대로 공개

**Files:** Modify `src/lib/chatgptNative.ts`(`requestChatGPT(input, model, { onProgress })`: 요청 id 생성, `addListener('chatgptProgress')`로 같은 id만, 끝나면 해제), `src/agent/service.ts`(onProgress 전달), `src/chat/session.ts`(created/writing 단계, `line`마다 `parseMetaLine`/`parseBlockLine` → 바로 공개, 최종 답과 맞춰 보기). Test `src/lib/chatgptNative.test.ts`, `src/chat/session.stream.test.ts`.

- [ ] Steps: 테스트 `progress events for another request id are ignored`, `listener is removed after the request`, `with events: created and writing steps and blocks before completion`, `without events: only the send step with seconds`, `final text wins when it disagrees with streamed lines` → FAIL → 구현 → PASS.
- [ ] 브라우저 QA: 가짜 네이티브가 이벤트를 보낼 때·안 보낼 때 둘 다, 스크린샷.
- [ ] **M5 커밋**: `feat(ai): M5 ChatGPT 진행 이벤트 — 받은 블록부터 조립(이벤트 없으면 자동 대체)`.

---

## M6 — 실계정 테스트

### Task 26: 테스트 빌드 준비

- [ ] `npm run build:native` → `cd android && ./gradlew assembleDebug` → 에뮬레이터(`emulator -avd …`) 부팅 → `adb install -r app/build/outputs/apk/debug/app-debug.apk` → 실행 확인. 가능하면 맥미니 iOS 시뮬레이터 Debug 빌드(ad-hoc 서명) 설치.
- [ ] 사용자에게 "로그인해 주세요" 요청(쉬운 말: 어느 화면에서 무엇을 누를지) + 가능하면 푸시 알림. 사용자가 로그인 버튼을 누를 때까지 기다린다. 비밀번호 입력은 대신하지 않는다.

### Task 27: E2E 실제 응답

- [ ] 질문 → 대기 단계 → 블록 → 루틴 수락 → 되돌리기 → 기록장 만들기·적기 → 끝 → 기억 → 다음 상담에서 기억·기록장 반영. 헬스 밖·의료 질문 각 1회. 질문 5개 응답 시간 측정.
- [ ] 결과를 스펙 부록 A에 기록(날짜·기기·빌드, 모델·평균 응답 시간, 진행 이벤트가 실제로 왔는지, 성공 기준 5개 결과, 고친/남은 문제). 실패는 고치고 다시. 못 고친 것은 "미확인"과 원인.
- [ ] 메모리에 결정·함정 기록. 전체 테스트·tsc·빌드 재확인. main 병합·푸시·TestFlight는 사용자에게 묻는다.
