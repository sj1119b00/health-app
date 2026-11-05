# Native ChatGPTClient lock regressions

Run on macOS with Xcode Command Line Tools (no package installation):

```sh
python3 scripts/ios-client-regression.py
python3 scripts/ios-client-regression.py --case request --case busy
python3 scripts/ios-client-regression.py --output /path/to/results.json
```

The runner compiles the **actual** `ChatGPTClient.swift`, `ChatGPTSecurity.swift`, and
`ChatGPTProtocol.swift` in Swift language mode 5. Each case executes in a fresh native
process. A Python watchdog kills a case after five seconds and returns failure; an
in-process Swift timeout cannot reliably interrupt a thread blocked on `NSLock`.
`--timeout` can increase this deadline on slower CI machines. Build files live in a
temporary directory under `TMPDIR` and are removed after the run.

Only the storage, transport, browser, and loopback boundaries are synthetic. The
suite cannot contact a remote service: the transport adapter has no network code,
and no actual Keychain store or browser/loopback implementation is compiled. Login
callbacks still run the production validator. Login persistence cases use an
in-memory, nonpersistent RSA key to sign synthetic ID tokens and exercise the real
signature/nonce/account verification. No real tokens are accessed or logged.

## Coverage

- Models and inference return synthetic results; inference request schema is checked.
- Refresh persists rotated credentials, preserving scope/registration as required.
- Model and inference expiration remove credentials without deadlocking.
- Login reaches token exchange and persists only a verified synthetic session.
- Sixteen concurrent contenders are rejected while another operation is held at an
  explicit asynchronous barrier; the busy flag is released after completion.
- Reset/cancel reject late model, inference, refresh, and login results, including
  both registration and final token persistence boundaries.
- A late expiration must not erase a replacement account's credentials.
- Disconnect clears local credentials before synthetic revocation and rejects a
  late response.
- Release gate, missing plan, invalid refreshed token type, wrong ID-token nonce,
  and changed account remain rejected.

No timing sleeps are used to arrange races. One-shot actor barriers wait for the
relevant transport boundary, perform reset/cancel, then deliberately deliver the
late response despite cancellation.

## Fix contract and TDD evidence

Keep `NSLock`. `checkLocked` requires the caller to hold `stateLock` and checks the
stored generation directly. The public-to-the-class `check` wrapper acquires that
lock. A generation check and its protected store read/write must stay in the same
critical section; do not move the check before the lock or replace the lock with a
recursive lock merely to silence the hang.

The fix was developed in five independently observed RED → GREEN steps:

1. `models`: timeout before store/HTTP access → credentials lock-held check fixed.
2. `refresh`: timeout after refresh reply → refresh persistence check fixed.
3. `expiration`: timeout after reconnect failure → expiration check fixed.
4. `login-exchange`: timeout after validated callback/browser close → registration
   persistence check fixed.
5. `login-persist`: timeout after discovery/JWKS → final credential persistence
   check fixed.

Evidence reports were written outside the repository under
`qa-current/fix/red-*.json` and `green-*.json`. Each report includes source hashes,
compiler information, per-case markers, exit code, and external timeout status.
The additional safety/concurrency cases characterize existing intended behavior;
they did not introduce more production changes.

These are native macOS isolation tests, **not** simulator/UI tests or proof of a
working live AI account, live OAuth exchange, signed-device Keychain, or remote
service availability.
