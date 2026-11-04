# Actual agent integration — independent spec re-review

## Verdict: PASS — all five original spec gaps repaired

Scope: actual source in `C:/BMAI/gritset-chatgpt-subscription`, against `docs/specs/agent-app-integration.md` and the original five findings. This verdict supersedes the previous NOT PASS. Source remained read-only; this report is the only file intentionally modified. Review covers the released working tree, not a frozen commit. PASS clears the source/spec gate for downstream independent security review; it is not device, live-model, or release certification.

## Original findings — verified resolved

### 1. Trusted confirmation discloses per-set/drop targets — PASS
- `src/agent/AgentHome.tsx:135` renders trusted before and after snapshots and explicitly displays the cleared-target notice when granular targets disappear. Delete still discloses retained records.
- `AgentHome.tsx:138-139` renders every `setTargets` element, every nested drop weight/reps, and numbered aggregate-derived sets when granular targets are absent. The explicit `SetTarget` generic/import (`:11,139`) supports both paths.
- `src/agent/model.ts:48-55` still accepts bounded per-set/drop proposals and checks target count/duplicate exercises; the preview now exposes these executable differences rather than only first-set totals.
- Regression test: `src/agent/AgentHome.test.tsx:34-43` checks later-set `37 kg × 11`, drop `23 kg × 13`, and the cleared notice in the trusted dialog.

### 2. Dated context recollection and response invalidation — PASS
- `AgentHome.tsx:49-50` returns `{context, revision}` from the live query and only exposes a context matching the requested reload revision.
- `:52-58` recollects on visible focus, visibility changes, and a 60-second visible-page interval. `:127` explicit refresh requests a new collection, not analysis of the old captured context.
- `:59-60` fingerprints the latest collected snapshot, not the temporary undefined context during recollection. `:79-85` cancels prior inference/approvals and clears cards/history when that actual fingerprint changes; `:106-112` waits for current context before inference.
- This also fixes the identical-clock recollection regression: an unchanged snapshot does not erase a valid view merely because collection is in flight.
- Tests: `AgentHome.test.tsx:15-29` covers focus/visibility/date changes, minute recollection, and retention for identical snapshots; `:52-54` checks refresh analyzes the freshly collected date. These cases run with `autoDaily:false` (`:6`), so resume does not silently transfer data automatically.

### 3. Evidence links select the exact older record — PASS
- `AgentHome.tsx:44` emits `/history?session=<id>`.
- `src/screens/History.tsx:72-90` now validates the session query, waits for its asynchronous source record, selects that record's local day/calendar month, switches to the date tab, and opens its exact detail sheet. `:133,189` resolves and renders that sheet's selected record, not the latest one.
- `src/screens/AgentHistoryLinks.test.tsx:14-23` exercises an older source with a newer record present and verifies its evidence is opened. The targeted test file passed.

### 4. Basic Home preserves archived historical names without reactivating workouts — PASS
- `src/screens/Home.tsx:52` still obtains active routines for workout/demo choices; `:54` separately obtains routines including archives.
- `Home.tsx:93-94` uses only the archive-inclusive lookup for historical names/statistics; recent history uses that same resolver at `:218`.
- `src/screens/History.tsx:58` retains its archive-inclusive name lookup.
- `src/screens/AgentHomeArchiveNames.test.tsx:15` explicitly tests archived names in recent records and weekly statistics without making archived routines selectable. The targeted test file passed.

### 5. Confirmed changes requery and recompose with autoDaily disabled — PASS
- `AgentHome.tsx:115-121` awaits successful execution, then sets `forceRefresh.current = true` and requests a new context revision. Failed execution does not set this flag.
- `:106-112` permits that explicit forced analysis independently of `autoDaily`, consumes the flag at kickoff, and supplies the newly collected context. It does not enable automatic daily inference globally.
- `AgentHome.test.tsx:55` checks explicit confirm-only execution, another collection, and exactly one resulting analysis, with `autoDaily:false` from `:6`.

## Additional changed requirement checked

- `src/agent/model.ts:65-66` appends `DAILY_DECISION_REQUIRED` for Home: an actionable today/recovery/question card must precede secondary analytics, explicitly rejecting analytics-only Home. It specifies known routine selection, rest-day recovery, targeted questions for unknown availability/pain/readiness, and no recovery inference from elapsed time alone. This is verified prompt behavior, not a claim that every live model response has already been observed to comply.

## Verification

Independently executed against the current working tree:

```text
npm test -- src/agent/AgentHome.test.tsx src/screens/AgentHistoryLinks.test.tsx src/screens/AgentHomeArchiveNames.test.tsx --maxWorkers=1

Test Files  3 passed (3)
     Tests  20 passed (20)
Exit code: 0
```

Also read the parent's existing `artifacts/agent-integration/ui-recollection-green.log`, which records 15 passing AgentHome tests; the independent execution above includes those tests plus History/archive-name regression coverage. Reviewed the actual implementation and test assertions, not only the prior report or repair description.

## Remaining must-fix findings

None identified in the five repaired gaps or their directly changed integration paths. No concrete material new regression found in this focused source review and targeted execution.

## Limits / remaining acceptance owned by parent

- No source edits, full suite, web/Android build, device install, app-data changes, or live model requests performed by this reviewer.
- Downstream independent security/code review remains required; this report does not certify executor/provider/native security.
- Final Android build/tests and installed actual-model Home/chat/QA-routine confirmations, protected-history attempts, cold relaunch, original tabs/manual functions, service-worker upgrade, and recording remain parent-owned acceptance under spec line 58.
- Tests use mocks/isolated fixtures and establish regression behavior, not a live provider or installed-device demonstration. Unsupported iOS is outside the Android `.coachdebug` scope, not a defect here.
