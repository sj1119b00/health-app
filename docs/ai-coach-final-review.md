# AI coach final review

## 1. SPEC — PASS (implementation-level acceptance)

The previously identified gap is fixed: `src/ai/controller.ts:74-80` now fingerprints the full fitness context **and consultation messages and draft**, together with the local date. A changed limitation or draft no longer reuses the old daily cache key. The regression at `src/ai/controller.test.ts:80-90` verifies regeneration without new workout records and subsequent automatic deduplication.

No further essential journey gap was identified in this bounded review: optional/manual use remains separate; transfer requires consent and explicit data allowlists; interview/clarification, validated drafts, revisions, local resume, confirmed-load/new-only application, daily opt-in, complete suggestion display, and review-before-apply are wired. Relevant boundaries: `src/ai/domain.ts:9-17,21-45`, `src/ai/controller.ts:25-80`, `src/ai/storage.ts:10-57`, `src/screens/AICoach.tsx:65-98`, `src/components/AIDailyCard.tsx:19-42`.

## 2. CODE QUALITY + SECURITY — PASS, bounded; no confirmed serious finding

Reviewed production `src/ai/**`, AICoach/AIDailyCard, the TypeScript bridge, and all native ChatGPT Java classes. No confirmed serious runtime, destructive-write, or credential-disclosure flaw was found.

- Apply validates against the actual catalog and appends transactionally, rejects unknown loads, and guards duplicate concurrent application (`src/ai/storage.ts:51-57`; `src/ai/controller.ts:61-70`).
- Completed results are checked against cancellation/consent/current account before persistence (`src/ai/controller.ts:35-45`). Native generations additionally invalidate disconnected operations (`android/app/src/main/java/com/lumomate/gritset/ChatGPTClient.java:179-200`).
- Credentials remain native, AES-GCM/Keystore-protected in no-backup atomic storage; bridge results are allowlisted (`ChatGPTSecureStore.java:17-44`, `ChatGPTCrypto.java:10-20`, under the same Java directory; `src/lib/chatgptNative.ts:21-29`).
- Native callback state/PKCE/nonce/JWKS validation, exact HTTPS endpoint restrictions, redirect rejection, sanitized failures, `store=false`, and completed-only stream consumption are present (`ChatGPTClient.java:55-83,128-141,178-181`; `ChatGPTSecurity.java:19-45`; `ChatGPTProtocol.java:29-103`; `ChatGPTTransport.java:20-59`, same Java directory).

### Non-blocking follow-up / acceptance risks

- Automatic daily refresh still needs a component-level deferred-provider test. The fingerprint effect cancels on dependency changes (`src/components/AIDailyCard.tsx:20,26-34`), while the attempt key is persisted before completion (`src/ai/controller.ts:78-80`). Initial fingerprint resolution or an interrupted request can therefore suppress an automatic retry for that same key. Manual retry is available. This is a race-risk identified statically, not a reproduced failure in this review.
- An already mounted, otherwise idle Home has no midnight timer (`src/components/AIDailyCard.tsx:26-34`); date changes are recognized when daily evaluation next runs. Do not claim continuous background/scheduled refresh.

## Verification and limits

Executed only the focused command `npx vitest run src/ai/controller.test.ts src/components/AIDailyCard.test.tsx`: **2 files, 13 tests passed**. No full suite, authentication, deployment, native build, or Android runtime was run by this reviewer. Prior browser/native evidence was read, not independently reenacted.

This is not acceptance of real subscriber OAuth/inference, Android browser/background/Keystore lifecycle, actual recommendation safety/personalization, mobile/commercial eligibility, or store readiness. The intentional debug-only release gate and lack of real login are acceptance limits, not implementation defects. Parent must rerun the full suite for the final candidate. Only this review artifact was written; no source/auth/deployment changes were made.
