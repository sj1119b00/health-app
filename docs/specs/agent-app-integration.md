# Actual app integration — agent home (authorized)

Latest user request: 앱통합해서 한번 제대로 만들어봐 머메이드 기능을 최대한 활용해서 해보고 실제로 ai가 잘 그리는지랑 잘나오는지 테스트까지 해봐 지금시연처럼

## Outcome and limits
Integrate approved docs/design-agent-motion-v3 into the existing React/Capacitor app in C:/bmai/gritset-chatgpt-subscription only. Original C:/health-app and production unchanged. Android .coachdebug package only, no publishing, no API-key fallback. Actual model must choose grounded card types/order/content and adaptive question/action based on records; local deterministic facts/charts and safe React renderer, never arbitrary model HTML/JS. Existing four tabs and original manual functions stay working. Unlinked or not consented -> original basic Home. Keep real ChatGPT native bridge and credentials outside JS.

## Parallel ownership
1. Core execution owner: ONLY src/agent/actions.ts + actions.test.ts, src/types.ts, src/repo.ts + targeted new repo tests, src/screens/History.tsx (archive name reads ONLY) and any other archive consumer fixes by coordination. No UI or model files.
2. Model owner: ONLY src/agent/types.ts, facts.ts, facts.test.ts, model.ts, model.test.ts, service.ts, service.test.ts. No actions.ts or React files.
3. UI owner: ONLY src/agent/AgentHome.tsx, AgentHome.test.tsx, agent-home.css, src/screens/Home.tsx (+ own Home integration tests if new), src/screens/AICoach.tsx only if necessary to link back home, and source i18n keys if essential. Do not alter repo/types/AI old domain/controller.
Parent owns builds, device, final QA, any integration-only fixes after worker ownership release.

## Shared data/API contract (implement exactly; coordinate before changing)
Existing Provider imported from src/ai/controller.ts has getChatGPTConnection/requestChatGPT etc. Existing loadCoach/saveCoach from src/ai/storage.ts has consent, model, autoDaily, messages, draft; native module exports matching functions. Keep old consultation as accessible optional /ai-coach fallback but not new home centerpiece.

src/agent/types.ts exports:
```
import type { Exercise, Routine, Session } from '../types'
export interface AgentFact { id:string; type:'summary'|'trend'|'routine'|'recovery'|'adherence'|'empty'; label:string; detail:string; value?:number; unit?:string; points?:{label:string;value:number;sessionId?:number}[]; routineId?:number; exerciseId?:number; sourceSessionIds:number[] }
export interface AgentContext { date:string; facts:AgentFact[]; catalog:Exercise[]; routines:Routine[]; sessions:Session[]; consultation:string[] }
export type AgentCardType='today'|'trend'|'recovery'|'adherence'|'insight'|'question'
export interface AgentCard { id:string; type:AgentCardType; title:string; text:string; factIds:string[]; routineId?:number; exerciseId?:number; choices?:string[] }
export interface AgentView { kind:'view'; headline:string; cards:AgentCard[] }
export type AgentAction = {kind:'action';operation:'create'|'update'|'delete';routineId?:number;name?:string;exercises?:import('../types').RoutineExercise[]}
export type AgentReply = AgentView | AgentAction | {kind:'message';text:string} | {kind:'question';text:string;choices:string[]}
export interface AgentPreview { id:string; action:AgentAction; title:string; before?:Routine; after?:Routine; expiresAt:number }
```
AgentContext is transient fitness-only allowlisted data, not stored DB/settings/credentials; sessions bounded history with notes untrusted. Add any optional types by backward-compatible extension only.

facts.ts exports `collectAgentContext():Promise<AgentContext>` and `buildAgentFacts(catalog:Exercise[], routines:Routine[], sessions:Session[], now?:Date):AgentFact[]`. Facts contain actual computed values; chart values come from facts, not model claims. Respect skipped sets and existing units; no fabricated fatigue/recovery score. Empty/thin data -> questions, not invented trends.

model.ts exports `makeAgentPrompt(context:AgentContext,history:{role:'user'|'assistant';text:string}[],intent:'home'|'chat'):string`, `parseAgentReply(raw:string,context:AgentContext):AgentReply`. Strict JSON schema/field allowlists, bounded brief Korean text, known fact/catalog/routine IDs, only known card types. Model selects 1..5 cards using existing factIds. Never allows raw HTML/JS/CSS/URL/tools, no permission overrides. Home intent must yield view or adaptive question, not action. Chat can propose action but never execute. Model summaries are not trusted numerical measurements; all numerical chart values rendered from fact references.

service.ts exports:
```
class AgentService {
 constructor(provider:Provider)
 analyze(context:AgentContext,history?:{role:'user'|'assistant';text:string}[]):Promise<AgentReply>
 chat(context:AgentContext,text:string,history?:{role:'user'|'assistant';text:string}[]):Promise<AgentReply>
 cancel():void
 dispose():void
}
```
Use stored consent+chosen model, check live native connection both before/after inference (account/registration binding), timeout, sequence/lifecycle cancellation, default deny unsupported or no consent. No silent provider fixtures or fallback model data. Service should bound histories and prompt size, do not dispatch competing calls. Does not execute actions. Public failures throw clear error codes for UI. No mandatory consulted flag for agent-home; existing records are enough; ask only missing facts. Preserve old consultation and storage.

actions.ts exports async `prepareAgentAction(action:AgentAction):Promise<AgentPreview>`, `executeAgentAction(previewId:string):Promise<number|undefined>`, `cancelAgentAction(previewId:string):void`, `invalidateAgentActions():void`. Executor must require current consent+native connection identity and trusted UI explicit confirmation: prepare must not mutate; execute is called only trusted confirm control, never model. Registry binds immutable action/target snapshot, session/account, TTL, consumed one-use. Recheck current native identity and routine/catalog in DB transaction before write. Store/routine edits between preview and confirm -> stale error. Operations ONLY create/update/archive routine, no history/body/exercise/settings writes/import/restore/etc, no general tools. Runtime validate even if TypeScript cast hostile object; payload exact narrow key allowlist. Direct/indirect history mutations rejected. Concurrency/replay/cancel/expiry and target confusion tested. Do NOT require model text 'approved' or accept it. Native identity check injectable ONLY via dependency setter for tests? Prefer factory `createAgentActionExecutor(provider=...)` for tests plus exported default functions; extra API allowed.
- For delete, optional `Routine.aiArchived` and `aiArchivedAt` fields (nonindexed fields can be stored without destructively migrating existing rows). `listRoutines()` returns active only, `getRoutine(id)` may still return archived for historical reads, add `listRoutinesIncludingArchived()` for History labels. No cascading delete or session rewrite. UI manual users still retain existing explicit record editing/deletion; AI restrictions not global restriction of manual features. Audit other name consumers and document any gap. preserve all prior sessions byte-identical.

AgentHome component owner can import above APIs as they land. Component should get connection+consent before taking over basic home. `AgentHomeBoundary({fallback:ReactNode})` chooses BasicHome fallback for unsupported/unlinked/not consented or user-selected basic view, subscribes gritset-coach and DB live changes, keeps four existing tabs. Modify original Home default into boundary + preserved BasicHome. Respect existing language/guide gating BEFORE AI home.
- When linked show data-grounded local facts while waiting, visibly distinguish them from actual model-composed cards; status/refresh button, optional automatic inference from autoDaily setting, preserve cached response only if data/account/date current. Do not use deterministic demos as AI response. Show source evidence and chart details; animate side-entering cards and chart growth, expand analysis, reduced-motion.
- Chat available from home, concise ongoing message/question, visible choices, meaningful follow-up composition from actual provider; no massive transcript.
- Action preview displays concrete trusted before/after and target name from executor, delete impact records retained, buttons confirm/cancel; after successful edit/archive/create requery real DB and recompose. Reject denied/invalid response with short readable fallback. Questions answer via actual chat with conversation context.
- Maintain all original routable menus, routine workout start uses existing active workout guard; do not overwrite or delete existing user's active workout. Reuse start route /session/:routineId or /workout consistent original app.

## Tests / proof
TDD: record actual initial failing targeted test before implementation and green output. Each worker runs own targeted tests/build if safe, saves raw logs under artifacts/agent-integration/<lane>/; final full suite/build parent only. No commits or git cleanup of pre-existing dirty files. No fixtures against personal records; actual tests use isolated DB or retained QA development app and explicitly labelled synthetic input records. Don't copy tokens/auth files. Core tests must deny history erase aliases/nested payload/injection, ambiguous/stale target, expired/cancel/replay, routine archive preserves sessions/body. Model tests malicious/unknown schema, grounded IDs, existing data and empty data, cancellation/account changes. UI tests gating, four-menu preservation, short view/questions, confirm/cancel/blocked feedback, reduced motion contract.
Final acceptance parent: independent spec review then security/code review, whole tests + web/Android build, install update (no app clear/uninstall), verify packaged+live JS identity including ordinary service-worker upgrade, actual ChatGPT model-selected view on real native app, chat edit/delete on QA routines only with UI confirmations, protected history attempts, cold relaunch, original tabs/manual records, real screen recording with actual model responses. No claim Android real = iOS ready (no iOS subscription implementation in scope).
