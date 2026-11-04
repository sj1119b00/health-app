# Android ChatGPT subscription native implementation

## Status / limits
Native debug implementation compiled and debug APK assembled. Release Java compiled with subscription activation hard-disabled by BuildConfig.DEBUG. Commercial and Android-mobile eligibility remain unverified; this is NOT store-ready activation. No API keys, paid API fallback, deployment, account authentication, device installation or production signing was performed.

## Native boundaries
- Capacitor plugin `ChatGPT`, registered in MainActivity, matches src/lib/chatgptNative.ts. Implements getConnection/connect/disconnect/listModels/request. Only account/connection status, model choices and completed text cross the bridge; no credentials.
- ChatGPTSecureStore persists AES-256-GCM ciphertext with an AndroidKeyStore nonexportable key, randomized IV and authenticated versioned payload. AtomicFile is inside getNoBackupFilesDir(). Legacy backup, cloud-backup and device-transfer XML additionally exclude native root/files/preferences/external directories. AndroidKeyStore runtime and restore behavior still require device instrumentation; JVM crypto tests are not device evidence.
- System browser opens the official OAuth URL; native listener binds only 127.0.0.1 with ephemeral port. PKCE/state/nonce, callback Host/path/client binding and RSA/JWKS identity validation are native. Issued client ID is persisted before token exchange, but credentials activate only after identity validation.
- Native HttpURLConnection transport uses exact endpoint allowlist, default platform TLS validation, disabled redirects, finite connection/read timeouts and bounded responses. Authorization headers remain native. Token/revoke use form encoding; Responses uses public endpoint, input array, store=false and stream=true. SSE resolves only response.completed, never partial deltas/EOF/DONE/failure/incomplete.
- invalid_grant or HTTP 401 invalidates stale local session. Disconnect clears local tokens first, verifies discovery revocation endpoint and retries at most twice; unconfirmed remote revocation returns a visible actionable warning. No raw provider descriptions/exceptions are passed to JS or logged.
- Destroy cancels listener/transport, interrupts workers and rejects pending bridge calls. Java core library desugaring supports java.util.Base64 on minSdk 24.

## Isolated debug APK
- Debug application ID: `com.lumomate.gritset.coachdebug`; label: `GritSet AI 개발`.
- Release ID remains `com.lumomate.gritset`. No uninstall or installed Play database changes are required or performed.
- Export: `artifacts/gritset-coachdebug-provisional.apk` (5,754,713 bytes).
- SHA-256: `b212d0d3b0406f769be67d23c5d86cfe1990c9c1c49094869424e77e7a7c48b3`.
- aapt verified application ID and both application/activity labels. All current dist files byte-match their packaged assets/public entries. Parent may still change web sources: APK is provisional and must be recopied/rebuilt after final parent web build.

## Executed verification
From repository root:
```bash
python android/run-chatgpt-tests.py
node node_modules/vitest/vitest.mjs run src/lib/chatgptNative.test.ts
node node_modules/@capacitor/cli/bin/capacitor copy android
JAVA_HOME='C:/Program Files/Android/Android Studio/jbr' ANDROID_HOME='C:/Users/sj111/AppData/Local/Android/Sdk' android/gradlew -p android :app:assembleDebug :app:compileReleaseJavaWithJavac --console=plain
```
- Helper runner: five executable Java main suites plus native wiring guard all exit 0. Covers PKCE/callback attacks, real RSA signatures/claims, completed-only SSE, real loopback fixture OAuth, refresh rotation/invalid refresh, local-first disconnect warning, release gate, authenticated AES-GCM tampering/wrong key and actual local HTTP fixture headers/forms/JSON/SSE/401/invalid_grant/redirect rejection. No OpenAI network calls in these fixtures.
- TypeScript bridge: 3 tests passed, 1 file.
- Final native build: BUILD SUCCESSFUL in 34s; 245 actionable tasks (11 executed, 234 up-to-date).
- Raw logs: android/test-build/helper-tests.log and android/test-build/native-build.log.
- Native wiring guard is source-structure coverage, NOT an instrumented plugin/Keystore lifecycle test.

## Continuation TDD evidence
1. Transport fixture initially failed javac because ChatGPTTransport was missing; implementation added, fixture passed using actual localhost HTTP.
2. Bridge test failed `Native plugin name must be ChatGPT` against interrupted ChatGPTSubscription registration; TS/native name unified, 3 tests passed.
3. Wiring guard initially failed missing ChatGPTPlugin; implementation/registration/storage/backup/lifecycle wiring added and guard passed.
4. Isolated debug package guard failed missing .coachdebug; debug Gradle suffix and manifest overlay added, guard and aapt passed.
5. API24 guard failed missing coreLibraryDesugaring; enabled desugar_jdk_libs 2.1.5, guard and assemble passed.

## Encountered / resolved
Capacitor update initially lacked generated assets/Cordova variables. Generated web output then cap update restored them. Earlier npm run build exposed parent-owned TS errors; no UI/tsconfig/package files were edited here. Parent subsequently supplied passing web build and dist; final cap copy used that output. BuildConfig was initially not generated by AGP; enabled buildFeatures.buildConfig. Dependency flatDir/deprecation warnings remain nonfatal.

## Remaining acceptance
Real Android browser callback/background lifecycle, AndroidKeyStore invalidation/restore, real plan eligibility and provider account flows are unverified. No real account testing was authorized. Parent must finalize web candidate and rebuild/export final APK before device QA. Keep release activation gated.
