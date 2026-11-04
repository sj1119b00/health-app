# Optional AI coach app evidence

## Completed scope
- Preserved the interrupted implementation rather than replacing it. Production still uses only the native subscription bridge; no runtime demo/fake provider, API-key fallback, deployment, push or live authentication was added.
- Home now actually renders the optional daily card; default unlinked state performs no connection/inference calls.
- Failed daily automatic attempts stay deduplicated; a deliberate manual retry can retry the same date/data. Successful same-key results stay cached.
- Applying has a synchronous in-flight guard and disabled UI; the captured draft is appended transactionally as new routines, preserving existing ones.
- Consent/epoch are rechecked after asynchronous full-context collection before dispatch. Completion rechecks consent, supported, connected, planEnabled, account and optional native registrationId.
- Persisted state validates booleans, bounded message roles/text/intents/count, model, answer count, question choices, draft/daily structure and numerical ranges before display. Corrupt data is not displayed/applied; original storage is not deleted. Catalog membership is rechecked against the actual database transaction on apply.
- All draft loads remain editable after entering the first digit; clearing restores null, never an implicit 0. Unknown loads block application. Explicitly confirmed loads allow beginner application.
- Daily cards show the complete schedule, routine names, exercises, sets/reps/load/rest and load notes. “오늘 제안을 초안으로 검토” copies exactly that daily plan into the existing full draft-review screen; the user must still explicitly apply it as NEW routines.
- First-link welcome is persisted and does not repeat on reconnect. Using ChatGPT plan badge is conditional on actual plan entitlement; usage-management link retained. Known web/native unavailable and release-gate statuses have Korean/English explanations instead of raw native English.

## TDD / execution
All commands executed in C:/bmai/gritset-chatgpt-subscription with --maxWorkers=2.
- RED `npx vitest run src/ai/controller.test.ts --maxWorkers=2`: same-data manual retry failed (1 request instead of 2); fixed and GREEN 4/4.
- RED concurrent apply: two fulfilled applications; guard added. Follow-up exposed pre-existing test isolation (routines were not cleared between cases); corrected beforeEach, then GREEN.
- RED consent-in-flight + supported/plan entitlement revocation: provider dispatched after revoked consent and stale response wrote messages; after guards GREEN 8/8. Optional registration replacement regression added and passing.
- RED `src/ai/storage.test.ts`: seven malformed persisted-state variants were accepted. After validation GREEN 9/9.
- RED `src/screens/AICoach.test.tsx`: starting-load input disappeared after first digit; unsupported message remained English. After edits GREEN. First-link welcome/entitlement test subsequently failed and was fixed; corrected its disabled-initial-button wait and view cleanup (test harness issues), all four UI cases pass.
- RED `src/components/AIDailyCard.test.tsx`: no exercise/full daily plan or review control rendered. Full details and explicit review path added; three card tests pass.
- Final `npx vitest run src/ai src/screens/AICoach.test.tsx src/screens/AIEntry.test.tsx src/components/AIDailyCard.test.tsx --maxWorkers=2`: **6 files / 29 tests passed**. These include mocked external provider journeys, not genuine inference.
- `npm run build`: **passed** (TypeScript + Vite + PWA). Existing large-chunk warning remains; no build error. Replaced controller TypeScript parameter properties to satisfy erasableSyntaxOnly. Parent owns unrelated baseline tsconfig fix.

## Actual Chrome check after fixes
Used visible Windows Chrome via Browser Harness at http://127.0.0.1:5186/?qa=coach-finish#/ai-coach, 390×844 CSS px. Existing parent-owned synthetic QA data retained, not modified or deleted.
- Readback: innerWidth390 / document scrollWidth390, zero OpenAI/ChatGPT performance resource entries.
- Korean unsupported explanation displayed; connection disabled. No false plan badge on the disconnected persisted draft.
- Screenshot visually inspected: Korean text readable, cards within viewport, localized unsupported message and consent label visible. Saved `docs/ai-coach-mobile-ko.png`.
- Parent's separate real manual-routine + synthetic linked consultation/revision/apply/disconnect evidence is `docs/ai-coach-browser-qa.md`; fixture files are parent-owned and unchanged by this worker.

## Boundaries
No real subscriber auth/inference, Android hardware, native token security, commercial eligibility, iOS support or deployment is claimed. Full-suite execution is delegated to the parent after source stabilization. No android/**, native bridge or package manifests were modified by this worker. Native may supply registrationId later; app guard is forward-compatible but native registration delivery is not claimed here.
