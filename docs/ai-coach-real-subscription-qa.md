# Real ChatGPT subscription and Android routine acceptance

## Proven on actual installed development APK
- App com.lumomate.gritset.coachdebug on task AVD GritSetCoachLiveQA, emulator-5584, task ADB server5041.
- Native Connect generated official authorization URL. Used existing visible desktop ChatGPT browser session through normal account chooser and GritSet subscription consent. No password/cookie/token copying; one-time authorization URL held only in runner memory. Temporary exact-port adb forwarding returned the original native PKCE callback to its owning Android listener.
- Desktop callback page returned `Return to GritSet to finish connecting. You can close this browser tab.`
- Actual native app displayed Connected + subscription enabled +8models. Selected actual catalog model gpt-6.1-sol.
- Explicit transfer consent enabled on disposable empty test app. Only synthetic fitness information used:175cm75kg adult30years,6months experience, known example training loads. These are not the user's measurements or workout history.
- Real model asked4adaptive questions: body/experience, actual exercise loads/reps, goal/schedule, injury/limitations. Answer count4/5 when plan generated.
- Real clarification explained sets/one-dumbbell load and preserved meaningful answer count1/5.
- First real plan generated A/B full-body alternating Monday/Wednesday/Friday,50minutes; known loads preserved and new exercise loads marked unknown instead of guessed.
- Real revision removed unknown-load exercises and renamed plans with `[실연동 QA]`;4known exercises per plan. Actual new-only Apply succeeded (`applied:true`). Routines page showed both newly saved plans. Screenshot `artifacts/live-qa/real-routines-saved.png` visually inspected.
- Force-stopped and relaunched actual Android app. Re-forwarded live WebView PID. Both saved routines survived; native Connected true; model catalog8; consultation4/5 retained; Applied true. No re-login performed. Opened saved routine1 after relaunch: persisted input triples were12kg×12×3,30kg×10×3,30kg×12×3,5kg×10×2, matching the real revised plan.

## Additional daily recommendation acceptance
- Reproduced real INVALID_RESPONSE: generic4–5question prompt returned a fifth readiness question to daily request. Added intent-specific plan-only contract + actual local date. Further real rest-day output used empty exercises, rejected by schema; regression added RED then GREEN, and daily prompt now keeps next scheduled valid routines clearly labelled NOT for today while reason/schedule recommend rest.
- Hydration/StrictMode auto-start cancellation was separately reproduced and fixed by deferring the connection/auto-refresh effect until initial fitness-context fingerprint is loaded.
- Rebuilt/copy/assembled and installed updated APK with install-r, preserving actual linked session and workout data. Verified APK contains new contract; initial WebView served cached old JS across update, so bounded task-owned CDP service-worker+HTTP cache bypass loaded actual latest index-DC2zdkyc.js. Restored bypass/cache settings afterward; no credential/fitness storage cleared.
- Real manual daily response succeeded. On Tuesday2026-11-03 it recommended rest under Monday/Wednesday/Friday schedule, explained missing session/readiness evidence, retained known loads, and labelled upcoming A/B routines not to perform today. Full safe response and inspected screenshot: artifacts/live-qa/real-daily-result.txt/.png.
- Real automatic daily response succeeded with no Refresh button click. To exercise an uncached startup deterministically without faking system date, removed ONLY derived daily cache and lastDailyAttempt from disposable QA coach state, preserving consultation/routines/credentials. Entering Home triggered actual native inference and displayed valid rest/next-workout recommendation. Evidence real-daily-auto-result.txt/.png. This is uncached automatic-start evidence, not a real overnight rollover test.
- Re-entered Home with same date/data: actual native request interception counted0additional inference calls while cached recommendation remained shown. Restored hook immediately.
- Rapid navigation from AI-coach while its native model-list request is still active can surface `Another ChatGPT operation is already in progress`; retry from settled routines/Home succeeded. Keep this native concurrency UX residual documented, not a fully solved lifecycle claim.
- Final full-suite rerun after all fixes:82files/660tests passed/0failed, raw C:/bmai/gritset-live-qa-tests-final.json. Focused post-fix tests22passed in3files; scoped ESLint, TypeScript/Vite and Android debug assembly succeeded. New final artifact artifacts/GritSet-AI-coach-dev.apk bytes5755806 SHA2564a6772409f93b11473add50f457eb3f7cf1888c447b2ca5a6a57efc40d699a16.

## Still unverified / limited
- Long-duration token expiry/refresh, signing in from a physical Android phone, production eligibility and iOS/web app OAuth implementation are separate acceptance criteria.
- This desktop browser handoff was QA routing for the Android native app, not implementation of a web-native subscription bridge.
- Original/Play app untouched. No store upload or production deployment. Existing654test receipt predates any subsequent daily-fix regression; record updated totals separately.
