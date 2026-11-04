# Independent agent integration security / code-quality review

## Verdict: APPROVED

Focused independent re-review confirms the concrete G1 numerical-copy defect is resolved. The original counterexamples and additional Unicode/percent variants are rejected by the actual updated parser; valid nonnumeric view copy still parses with trusted numeric facts. No remaining reproducible important blocker was established in this review. This is scoped security review approval, not a release certification, native OAuth audit, or proof of model-authored health advice.

Source scope: `src/agent/{actions,types,facts,model,service,AgentHome}.ts[x]`, their tests, `src/lib/chatgptNative.ts`, coach storage, repo/types/History changes and the native public account identity construction. Source was read-only; only this report was created. No release, commit, full suite, build, real account mutation, or device operation was performed.

## Resolved finding G1 — numerical Home copy rejected

**Current references:** `src/agent/model.ts:9-14,38-41,67`.

The prior parser accepted unsupported numerical health claims using digit membership from fact labels/dates and left headlines unchecked. The replacement `viewCopy()` rejects Unicode Number-category characters (`\p{N}`) and ASCII/fullwidth percent signs. Every view headline and card title/text, including question-card copy, now uses this validator. The former membership scheme is removed. Prompt instructions explicitly require number-free view prose. Numeric fact values/units, chart points, allowlisted action targets and input choices are not treated as model-authored measurement prose.

Independently transpiled the actual updated `model.ts` with installed TypeScript and imported it as an in-memory data-URL ESM module. Invoked `parseAgentReply(JSON.stringify(reply), context)` using date `2026-11-03`, empty catalog/routines/sessions/consultation and only this fact:

```json
{"id":"week","type":"adherence","label":"최근 7일 기록","detail":"최근 일주일 운동 기록 수","value":2,"unit":"회","sourceSessionIds":[1,2]}
```

Both original G1 payloads now throw `INVALID_RESPONSE`: card text `근력이 7% 증가했어요` and headline `회복도 99% 완료`. A title `2x 근력` also fails. Additional fullwidth `７％`, superscript `²`, Roman numeral `Ⅶ`, mathematical digit `𝟡`, Arabic-Indic `٧`, and isolated `%` / `％` cases fail. All ten counterexamples were rejected, exit 0. A nonnumeric view using the same fact was accepted; context fact value remained 2. This verifies the narrow parser boundary, not the truth of arbitrary natural-language advice or actual model emission of any adversarial example.

## Verified security boundaries / quality strengths

- Model output is parsed from bounded JSON into fixed semantic variants, never rendered as arbitrary HTML/JS. Home uses React text nodes and trusted components. Text regexes are defense-in-depth, not the execution boundary (`model.ts:12-59`, `AgentHome.tsx:124-139`).
- Executor independently validates strict own-key plain objects, data descriptors, array density/prototype, bounds, duplicates, per-set alignment and catalog membership (`actions.ts:15-66,88-100`). JSON keys such as `__proto__` are not an assignment gadget here: unknown own keys are rejected, with no model-driven merging into application globals.
- Model action proposals only prepare registry entries. The trusted dialog displays concrete before/after sets/drops; only its confirmation handler invokes execution (`AgentHome.tsx:98-101,115-121,135-139`). Returned preview mutation cannot change the internally cloned payload (`actions.ts:106-109`; passing immutable-preview test).
- Registry entries expire, are synchronously consumed before the first await, and are removed on failure; cancel/invalidation and epoch checks reject stale approvals. The target routine and current exercise catalog are compared transactionally (`actions.ts:111-140`). Duplicate clicks/replay cannot reuse an approval by inspection of the synchronous consumption path; replay regression passed.
- Native capability and consent are rechecked before and inside the transaction, with Dexie `waitFor` keeping the native check within its lifetime (`actions.ts:82-86,118-127`). Public native `account` includes email/subject plus client registration ID (`android/app/src/main/java/com/lumomate/gritset/ChatGPTClient.java:38-39`), so the executor's exact account comparison binds the actual bridge registration too; the JS bridge has no separate registration field (`chatgptNative.ts:3-9,22-29`).
- Agent writes are limited to routines in a transaction listing routines/exercises, with exercise access used for reads. Delete archives the existing routine rather than calling cascading repo deletion (`actions.ts:120-135`). Tests verify sessions/body metrics/exercises/settings remain byte-identical. Existing manually operated History deletion remains outside agent execution.
- Service checks consent/model before transmitting, serializes native inference, rejects changed identities and revoked consent, and discards cancelled/timed-out work (`service.ts:23-50`). Home rejects action/message variants independently of the prompt (`service.ts:46-47`).
- Context projection explicitly excludes credentials/body metrics; prompt composition allowlists its serialized fields (`facts.ts:23-33`, `model.ts:63`). Unlinked/unconsented UI fallback and concrete confirmation tests passed. Active-workout card navigation resumes `/workout` rather than directly starting a replacement routine (`AgentHome.tsx:123,130-131`); agent routine mutation never writes active-workout state.

## Independent verification

Earlier independent review commands (historical results, not rerun in this focused pass):

```text
npm test -- src/agent/actions.test.ts src/agent/model.test.ts src/agent/service.test.ts src/agent/facts.test.ts --maxWorkers=1
Test Files 4 passed (4); Tests 49 passed (49); exit 0

npm test -- src/agent/AgentHome.test.tsx src/repo.archive.test.ts src/screens/Home.agent.test.tsx --maxWorkers=1
Test Files 3 passed (3); Tests 19 passed (19); exit 0
```

Current focused re-review execution:

```text
npm test -- src/agent/model.test.ts --maxWorkers=1
Test Files 1 passed (1); Tests 20 passed (20); exit 0

Actual parser, TypeScript transpileModule + in-memory ESM import:
10/10 numerical/percent counterexamples rejected with INVALID_RESPONSE;
nonnumeric view accepted with fact value 2 preserved; exit 0.
```

The earlier G1 payloads no longer return accepted views. No source changes, full-suite/build reruns, database writes or native operations were performed in this re-review. The report is the only intentionally modified file.

## Residual risks / limits

- Prompt instructions do not guarantee resistance to misleading advice, symptom assumptions, prompt injection, or nonnumeric false claims. Trusted evidence charts and constrained actions reduce impact but do not prove factual prose. Written-out quantities can still appear as ordinary natural language; this is not a semantic quantity-verification system. G1's concrete digit-membership/headline bypass is closed by the narrower no-numeric-character policy.
- Native cancellation cannot undo already transmitted data. Service retains its native-pending lock until the bridge call settles; this is deliberate and tested, not an assertion of native request abortion.
- No claim of atomicity with arbitrary external account changes after a final native check; checks establish the observed capability at the checked boundaries, not a cross-native/IndexedDB distributed transaction.
- Mock/fixture tests do not replace the parent's real subscription/native negative testing, installed APK checks, or full-suite/build evidence. Those reported parent results were not rerun here.
- G1 is resolved and both original counterexamples are rejected. No remaining critical/important reproducible security blocker was established in this focused pass. APPROVED within the stated scope and residual limits.
