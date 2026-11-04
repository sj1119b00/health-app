# Incremental pre-workout / three-role security review

Historical initial review context (superseded by the final verdict below): read-only source review against `docs/specs/ai-three-roles.md`. HEAD `70cac4353fecc0531318d76f039a0fda9dcb1c63`; dirty, actively changing working tree. Review window 2026-11-04 08:18–08:20 +09:00. Not final approval; no build, device run, commits, or source edits.

## Final focused independent re-review — PASS

Re-reviewed the actual current Java/TypeScript sources and targeted tests on 2026-11-04, final snapshot **08:38:36 +09:00**. **The three concrete blockers below are resolved in this snapshot.** The earlier findings and hashes are retained as historical evidence, not current failures. No reproducible remaining blocker was found in the requested focused scope. This is source/unit-fixture approval, not full-build, device, real subscription OAuth, or universal race-freedom certification.

### Closure of the three findings

1. **Consent/access generation — PASS.** `src/ai/storage.ts:50–77` maintains a persisted monotonic access revision separate from conversation saves, advances it on consent/model transitions, and processes storage-event old/new payloads so an observed revoke/regrant is not collapsed to the final boolean. `src/ai/preWorkout.ts:51–77` captures that revision and rechecks it after awaits and in the captured apply authorization. `src/components/PreWorkoutReview.tsx:14–38,53` observes coach/storage changes, reauthorizes previews on focus/visibility resume, and authorizes again before starting selected changes. Same-model revoke/regrant during discovery, after inference, and before Apply is covered by passing targeted tests. These checks use supported application saves/storage events; this is not a claim about arbitrary unobserved localStorage manipulation.
2. **Native registration identity and action binding — PASS.** Actual `ChatGPTClient.java:31–47,87–89,149–173,205–214` exposes an opaque `registrationId` only for a connected record, persists legacy migration, rotates it on successful authorization (including same-account reconnect/reauthorization), and preserves it through token refresh. `ChatGPTSecureStore.java:17–44` stores the whole record using AndroidKeyStore-backed AES-GCM and AtomicFile in no-backup storage. `ChatGPTPlugin.java:47–48` forwards the public connection object; `src/lib/chatgptNative.ts:24–35` explicitly retains registrationId while excluding credentials. `src/agent/actions.ts:79–137` requires nonempty account and registrationId, binds previews to both and the access revision, and rechecks capability within the transaction. Passing JS tests reject same-account registration replacement and revoke/regrant. Actual native `ChatGPTClientTest.java:56–103` exercises legacy migration without credential loss, relaunch persistence, migration during refresh, disconnect identity absence, same-account reconnect rotation, refresh stability, and explicit reauthorization rotation. These are in-memory store / local loopback / signed-token fixtures, **not actual OpenAI OAuth or AndroidKeyStore runtime evidence**. The retained real login was not disconnected and need not be disconnected to establish these unit results.
3. **AgentService pre-send identity/access checks — PASS.** `src/agent/service.ts:26–48` captures the access revision, rechecks it after asynchronous boundaries, rereads native connection after model lookup, compares account plus registrationId before `requestChatGPT`, and checks again after inference. Passing service tests explicitly replace identity during model lookup and assert no request was sent; revoke/regrant during lookup also prevents sending. This closes the reported model-lookup interval. The bridge request still carries input/model rather than an expected registrationId; no atomic identity-bound bridge dispatch or universal cross-thread race guarantee is claimed.

### Requested behavior and reason guard

- **no_change — PASS:** `PreWorkoutReview.tsx:29` starts baseline entries automatically without confirmation; Workout screen tests verify active-workout creation and nonblocking status. Identical targets are canonicalized to no_change.
- **Real changes today-only — PASS:** selected opt-in changes create active entries through `applyTrainerChanges`; they do not write saved routines/history. Screen test confirms selected active drafts change while saved routine weight stays unchanged. Apply remains authorization-gated; original-workout bypass ignores late responses.
- **HOME educational / no management execution — PASS:** `AgentService` accepts only view/question for home intent; `AgentHome.tsx:103–110,125–129,146` separately gates preparation, confirmation and preview on management mode. The focused RoleUX test supplies a malicious action reply to HOME and observes neither prepare nor execute, with no approval dialog. `/ai-routines` is a separate App route and HOME link.
- **Reason numeric-prose guard — PASS within its actual rule:** `preWorkout.ts:29` rejects Unicode numeric characters (`\\p{N}`), ASCII/fullwidth percent signs, markup delimiters and URL-like schemes; prompt line 68 requires numeric targets only in typed target fields. Passing cases cover `90%`, fullwidth digits, superscript numerals and percent-only prose. This lexical guard does **not** prove rejection of every spelled-out or otherwise unsupported qualitative claim.

### Executed evidence and limits

Raw output and final SHA-256 snapshot: `artifacts/preworkout/review-final.log`.

- `npx vitest run src/ai/preWorkout.test.ts src/ai/preWorkout.revision.test.ts src/components/PreWorkoutReview.revision.test.tsx src/screens/Workout.preWorkout.test.tsx src/agent/service.test.ts src/agent/actions.test.ts src/lib/chatgptNative.test.ts` — **7 files / 65 tests passed**, exit 0.
- `npx vitest run src/agent/RoleUX.test.tsx` — exit 0 (targeted HOME role separation regression).
- `python android/run-chatgpt-tests.py` — exit 0; javac and Security, Protocol, Client, Crypto, Transport helper tests plus native static wiring checks all passed. This compiles native helpers, not the full Android app; secure-store/plugin runtime execution remains device work.
- No source edits, full suite, app build, device run, actual OAuth reconnect, credential inspection, or commits performed. Parent owns final full build/device verification. Test runner refreshed its existing `android/test-build` generated outputs/helper log; review-owned deliverables are this report and the raw review log.

## Historical concrete blockers (resolved by final re-review)

1. **P1 — Consent revocation is not permanently invalidating a pre-workout request/preview.** `src/ai/preWorkout.ts:50,71` checks only current consent/model, not a consent revision. `PreWorkoutReview.tsx:14–25` does not subscribe to `gritset-coach`, storage, focus, or visibility events. Repro sequence: request/preview under consent=true; revoke consent; restore consent with the same model; resolve request or click Apply. Both checks now pass and the old result can start/apply. Reconnection/focus does not invalidate this component either. The new apply-time authorization fixes simple true→false, but not false→true during the same review. Spec line 16 requires results after consent/account changes to be discarded. Introduce a captured monotonic revision and invalidate on relevant changes, including native resume/account sync; do not rely solely on final boolean equality.

2. **P1 — Real native bridge cannot supply the registration identity that JS compares.** `src/lib/chatgptNative.ts:3–9,22–29` omits/strips `registrationId`; `ChatGPTClient.java:31–43` emits no registration generation and constructs account from email/subject + client ID. Consequently the comparisons in pre-workout (`:61,69,71`) compare undefined registration IDs. Disconnect/reconnect of the same account between preview and Apply is invisible, so an old review remains authorized. Management has the same issue: `src/agent/actions.ts:82–87` binds approvals only to `c.account`. Fix end-to-end native registration identity and include it in management capability, not just a mocked Provider field. Native request generation protects an in-flight native operation, but does not invalidate an already returned preview.

3. **P1 — Home/management context can be sent after identity changes during model lookup.** `src/agent/service.ts:35–42` reads connection once, awaits listModels, then sends without rereading connection. `check()` validates consent/model/epoch, not identity. Repro: getConnection returns account A; listModels is pending; connection changes to account B without a browser focus/storage event; listModels resolves; requestChatGPT sends A-context using B's native credentials. The after-send comparison at line 45 rejects the reply too late to prevent disclosure. Pre-workout already does a second connection read; apply the same pre-send protection here (prefer a native identity-bound request to close the bridge race).

## Observed corrections during review

Initial `PreWorkoutReview.tsx` directly applied changes without authorization. The first targeted screen run returned **3 passed / 1 failed**, at the consent test's disabled-button assertion. Writers then added `authorizeTrainerApply`, selected-count disabling, and pending-native locking. Re-read confirmed these changes; rerun returned **4 passed / 0 failed**. Do not treat the initial failure as still outstanding.

## Positive checks / evidence limits

- Current no_change path immediately starts baseline entries with nonblocking status; targeted mocked-native screen test passes.
- Strict exact-key parsing rejects unknown/protected fields and mixed no_change payloads; updates to drafted drop-set exercises are rejected; arbitrary code is not executed.
- Trainer changes are selected opt-in and affect active entries, not saved routine/history. Screen test verifies routine remains unchanged.
- Home requests use analyze/home intent and service rejects action/message replies; UI also refuses preparation outside management. Management uses a separate preview/confirm flow and archive writes only routines, not sessions.
- `npx vitest run src/ai/preWorkout.test.ts src/agent/service.test.ts`: **20 passed** across two files. `npx vitest run src/screens/Workout.preWorkout.test.tsx` final run: **4 passed**, start 08:20:21. These are unit/jsdom/mock-native evidence, not actual subscription/device evidence. No new test files created.

## Snapshot identification

SHA-256 captured at 08:19:35 +09:00:

| File | SHA-256 |
|---|---|
| src/ai/preWorkout.ts | d162eb8392b2301ddc3b435adef274dced36afed5a22ed90ab179461a5ae6211 |
| src/components/PreWorkoutReview.tsx | f5b50be117f2ab5654ecb8d0038de477c5fef34cc70f25de63f0cc9097609cfe |
| src/screens/Workout.tsx | 10eb75c84f8a413b424b89e0a5e2dc4be4a3ec9039019fb63ad7402d0d500c45 |
| src/agent/AgentHome.tsx | 6ce3e7b85107cc5cee5e1a4005cf4f1a20f14582d42b87f708f71de74a486353 |
| src/agent/service.ts | 90a4135a7f9b7767e556fa131c63b53c18a135598cdbf660b377b329ec5ff941 |
| src/agent/model.ts | b8cb9004674b54d2fae31bdfd3eeb7d83d01e1a47e4616e6e7e13fb16bac8a4d |
| src/agent/actions.ts | bb5a6cd46ad09969b546e83f7364757c397c681791d7a0033d8576b4f8254994 |
| src/lib/chatgptNative.ts | 22b067501f80a769f3b243331c45020a493107c9927898df1a896b670111ad06 |

At completion of the 08:19:58 targeted run, these three had changed; the other five hashes remained unchanged:

- preWorkout.ts: `8d8591fe52f7048465bdb0611640d2ef10ce6b5343824c41c27dad1b9c698d7a`
- PreWorkoutReview.tsx: `43b602ebec6ec67eacfdf64af0837211129348e32409381d46110d62b85e0170`
- Workout.tsx: `8c743a202e39aaf0bd4d383beeb1f3309baefff98d1b5666a1224911a5af8b52`

Remaining pre-workout findings above cite the second snapshot, re-read after that run. Native sources were read at 08:19–08:20. Final writer-complete re-review remains necessary.
