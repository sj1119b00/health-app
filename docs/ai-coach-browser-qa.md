# Local browser QA — optional ChatGPT coach

Environment: visible Windows Chrome through named Browser Harness `gritset-coach-qa`, isolated Vite origin http://127.0.0.1:5186/. No production deployment, no existing user workout database accessed. Baseline original C:/health-app tests: 74 files / 617 tests passed with pre-existing act/canvas warnings.

## Real unlinked app behavior exercised
- Completed Korean language selection and skipped existing onboarding.
- Created `QA 미연동 보존 루틴` using ordinary RoutineEdit UI with bench press, 20kg, 10 reps, 3 sets.
- Saved, reloaded app, reopened routines: manual routine retained.
- Optional AI entry appeared alongside manual create/recommended/import actions.
- Real web /#/ai-coach correctly reported native subscription connection unavailable; connect/start disabled.
- Captured mobile viewport 390x844 and inspected screenshot: readable, no horizontal overflow. Found raw English unavailable-provider message on Korean UI; handed to implementer for correction.
- OpenAI/ChatGPT resource requests observed in unlinked page performance entries: 0. This is browser-page evidence, not native network instrumentation.

## Synthetic provider UI test — NOT real ChatGPT login/inference
Dedicated fixture `tests/fixtures/chatgpt-coach.html` visibly labels all output as fake QA data and is not imported by production entrypoints. The fixture injects the screen's Provider interface only for UI QA; no API key, OAuth or model call occurs.
- Before linking/consent: 0 fixture inference calls.
- After clicking connect but before transfer consent: 0 fixture inference calls.
- After consent, first question displayed.
- Answered first question; asked a clarification: meaningful-answer count stayed at 1 and original choices remained selectable.
- Completed four meaningful answers: routine draft displayed with schedule/reason/load/reps/sets/rest. Six fixture calls including initial question and clarification.
- Submitted draft revision request, then explicit Apply: button became Applied.
- Disconnected: connection unlinked; transfer consent false; draft retained.
- Reopened production app routines route: both original manual QA routine and newly applied `QA AI 전신 루틴` present. Existing routine not overwritten.

## Not established by these checks
- Real subscriber sign-in, permission grant, refresh, quota behavior or actual model-quality personalization.
- Android device lifecycle, loopback browser compatibility, protected credential behavior on physical phone.
- Commercial/mobile eligibility or distribution approval; production subscription activation stays gated.
- iOS implementation/support.

QA runner: C:/bmai/tmp/gritset_qa_runner.py (native Browser Harness stdin runner). Test-only fixture code remains editable for replay. Final build/tests and subsequent fixes are recorded separately.
