# 네이티브 전환 Phase A+B (Capacitor 래핑 + 휴식 끝 알림) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 React/Vite PWA를 Capacitor로 감싸 안드로이드 네이티브 앱으로 실행하고, 휴식 타이머가 끝나면 앱을 나가 있어도 로컬 알림 + 진동이 울리게 한다.

**Architecture:** 웹 코드는 그대로 두고 Capacitor 8로 래핑. 네이티브 빌드에선 서비스워커를 끈다(iOS WKWebView 미지원·캐시 충돌). 휴식 시작 시 `endsAt`(끝나는 시각)에 로컬 알림을 예약 → JS가 죽어도 OS가 정시에 발화. 모든 네이티브 호출은 `Capacitor.isNativePlatform()` 뒤에 두어 웹 동작·기존 테스트에 영향 없음.

**Tech Stack:** Capacitor 8, @capacitor/local-notifications, @capacitor/haptics, Vite 8, vite-plugin-pwa, vitest. 빌드/실행은 이 Phase에선 **Android(Windows)** 기준. iOS는 Phase C(맥)에서.

## Global Constraints

- Capacitor 메이저: **8** (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android` 모두 8.x).
- Android: `minSdkVersion 24`, `compileSdk/targetSdk 36`.
- appId(번들 ID): **`com.lumomate.fitmate`** (영구 고정, 변경 불가). appName: **`FitMate`**. webDir: **`dist`**.
- 모든 네이티브 플러그인 호출은 `Capacitor.isNativePlatform()` 가드 뒤에서만. 웹(Vercel) 빌드는 PWA(서비스워커) 유지.
- 라우터는 HashRouter 유지, vite `base: './'` 유지.
- 기존 173개 vitest 테스트는 계속 통과해야 한다.

---

## File Structure

- **Create** `capacitor.config.ts` — Capacitor 앱 설정(appId/appName/webDir).
- **Create** `src/lib/restTimerNative.ts` — 휴식 알림/햅틱 네이티브 어댑터(플랫폼 가드 + 순수 결정 함수 + React 훅).
- **Create** `src/lib/restTimerNative.test.ts` — 순수 결정 함수 + 웹 no-op 테스트.
- **Modify** `vite.config.ts` — `CAPACITOR_BUILD` env로 VitePWA 분기.
- **Modify** `package.json` — `build:native` 스크립트 + Capacitor/cross-env 의존성.
- **Modify** `src/screens/Workout.tsx` — `useRestEndNotification(timer.endsAt)` + 완료 시 `restEndHaptic()`.
- **Modify** `src/screens/Session.tsx` — 동일(데모 화면도 일관).
- **Modify** `android/app/src/main/AndroidManifest.xml` — 알림/정확알람 권한(Task에서 cap add 후 생성됨).
- **Generated & committed** `android/` — `npx cap add android` 산출물.

---

## Phase A — Capacitor 래핑

### Task A1: Capacitor 코어/CLI 설치 + 설정 파일

**Files:**
- Create: `capacitor.config.ts`
- Modify: `package.json` (의존성)

> 스캐폴딩 작업(설정 파일). TDD 대신 명령 + 검증.

- [ ] **Step 1: Capacitor 코어/CLI 설치**

Run:
```bash
npm install @capacitor/core@^8
npm install -D @capacitor/cli@^8
```
Expected: `package.json`에 `@capacitor/core`, `@capacitor/cli` 8.x 추가.

- [ ] **Step 2: capacitor.config.ts 작성** (대화형 `cap init` 대신 직접 작성)

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lumomate.fitmate',
  appName: 'FitMate',
  webDir: 'dist',
};

export default config;
```

- [ ] **Step 3: 버전 확인**

Run: `npx cap --version`
Expected: `8.` 로 시작하는 버전 출력.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json capacitor.config.ts
git commit -m "feat(native): Capacitor 코어/CLI 추가 + 설정"
```

---

### Task A2: 네이티브 빌드에서 서비스워커 끄기

**Files:**
- Modify: `vite.config.ts`
- Modify: `package.json` (scripts, cross-env)

**Interfaces:**
- Produces: `npm run build:native` — `CAPACITOR_BUILD=true`로 dist를 SW 없이 빌드.

> SW 등록은 vite-plugin-pwa가 자동 주입하므로, 네이티브에선 플러그인 자체를 제외한다.

- [ ] **Step 1: cross-env 설치** (윈도우/POSIX 양쪽에서 env 주입)

Run: `npm install -D cross-env`

- [ ] **Step 2: vite.config.ts 수정 — CAPACITOR_BUILD 분기**

`vite.config.ts` 전체를 다음으로 교체:
```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// 네이티브(Capacitor) 빌드에선 서비스워커를 끈다(iOS WKWebView 미지원·캐시 충돌).
const isNative = process.env.CAPACITOR_BUILD === 'true'

export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
  plugins: [
    react(),
    ...(isNative
      ? []
      : [VitePWA({
          registerType: 'autoUpdate',
          workbox: {
            importScripts: ['sw-notify.js'], // 알림 탭 → 앱 복귀 핸들러
          },
          manifest: {
            name: 'FitMate',
            short_name: 'FitMate',
            start_url: './',
            display: 'standalone',
            background_color: '#f4f5f7',
            theme_color: '#2563eb',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
            ],
          },
        })]),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
})
```

- [ ] **Step 3: package.json 스크립트 추가**

`scripts`에 `build:native` 추가(기존 `build`는 웹용으로 유지):
```json
"build": "tsc -b && vite build",
"build:native": "tsc -b && cross-env CAPACITOR_BUILD=true vite build && cap sync",
```

- [ ] **Step 4: 웹 빌드엔 SW가 그대로 있는지 확인**

Run: `npm run build`
그다음: `ls dist`
Expected: `sw.js`, `registerSW.js`, `manifest.webmanifest` **있음**.

- [ ] **Step 5: 네이티브 빌드엔 SW가 없는지 확인** (platform 아직 없으니 `cap sync`는 실패해도 무방 — dist만 확인)

Run: `cross-env CAPACITOR_BUILD=true vite build`
그다음: `ls dist`
Expected: `sw.js` / `registerSW.js` **없음**. `index.html`, `assets/` 있음.

- [ ] **Step 6: 기존 테스트 통과 확인**

Run: `npx vitest run`
Expected: 173 passed.

- [ ] **Step 7: Commit**

```bash
git add vite.config.ts package.json package-lock.json
git commit -m "feat(native): 네이티브 빌드 시 서비스워커 비활성화 + build:native 스크립트"
```

---

### Task A3: 안드로이드 플랫폼 추가 + 에뮬레이터 실행 확인

**Files:**
- Create (generated): `android/` (전체)
- Modify: `package.json` (의존성)

> 스캐폴딩 + 수동 검증 작업. Android Studio + 에뮬레이터/실기기 필요(Windows 가능).

- [ ] **Step 1: 안드로이드 플랫폼 패키지 설치**

Run: `npm install @capacitor/android@^8`

- [ ] **Step 2: 웹 자산 빌드(네이티브용)**

Run: `cross-env CAPACITOR_BUILD=true vite build`
Expected: `dist/` 생성(SW 없음).

- [ ] **Step 3: 안드로이드 프로젝트 생성**

Run: `npx cap add android`
Expected: `android/` 폴더 생성, "Sync finished" 메시지.

- [ ] **Step 4: 자산 동기화**

Run: `npx cap sync android`
Expected: 웹 자산이 `android/app/src/main/assets/public`로 복사됨.

- [ ] **Step 5: Android Studio에서 실행** (수동)

Run: `npx cap open android`
Android Studio에서 에뮬레이터(또는 USB 실기기) 선택 → Run.
Expected: 앱이 뜨고 **FitMate 홈 화면**이 보임. 운동 시작·세트 기록 등 기존 동작이 네이티브 셸 안에서 정상.
(브라우저 주소창/크롬 UI가 보이면 안 됨 — WebView 풀스크린이어야 함.)

- [ ] **Step 6: Commit** (생성된 네이티브 프로젝트 포함)

```bash
git add package.json package-lock.json android .gitignore
git commit -m "feat(native): 안드로이드 플랫폼 추가(Capacitor)"
```

---

## Phase B — 휴식 끝 로컬 알림 + 진동

### Task B1: 알림/햅틱 플러그인 설치 + 안드로이드 권한

**Files:**
- Modify: `package.json` (의존성)
- Modify: `android/app/src/main/AndroidManifest.xml`

- [ ] **Step 1: 플러그인 설치**

Run: `npm install @capacitor/local-notifications@^8 @capacitor/haptics@^8`

- [ ] **Step 2: 동기화**

Run: `cross-env CAPACITOR_BUILD=true vite build && npx cap sync android`
Expected: 플러그인이 안드로이드 프로젝트에 반영됨.

- [ ] **Step 3: AndroidManifest.xml에 권한 추가**

`android/app/src/main/AndroidManifest.xml`의 `<manifest ...>` 바로 안, `<application>` 위에 추가:
```xml
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>
```
(이미 플러그인이 일부 권한을 넣었으면 중복만 피해서 둘 다 존재하게 한다.)

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json android
git commit -m "feat(native): 로컬알림·햅틱 플러그인 + 안드로이드 권한"
```

---

### Task B2: 휴식 알림 어댑터(순수 결정 함수 + 가드 래퍼) — TDD

**Files:**
- Create: `src/lib/restTimerNative.ts`
- Test: `src/lib/restTimerNative.test.ts`

**Interfaces:**
- Produces:
  - `restNotificationSchedule(endsAt: number | null, now: number): { at: Date } | null` — 순수.
  - `scheduleRestEndNotification(endsAt: number): Promise<void>`
  - `cancelRestEndNotification(): Promise<void>`
  - `restEndHaptic(): Promise<void>`
  - `useRestEndNotification(endsAt: number | null): void` — React 훅.

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/restTimerNative.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import {
  restNotificationSchedule,
  scheduleRestEndNotification,
  cancelRestEndNotification,
  restEndHaptic,
} from './restTimerNative'

describe('restNotificationSchedule (순수)', () => {
  it('미래 시각이면 그 시각의 Date를 돌려준다', () => {
    const now = 1_000_000
    const r = restNotificationSchedule(now + 90_000, now)
    expect(r).not.toBeNull()
    expect(r!.at.getTime()).toBe(now + 90_000)
  })
  it('과거/같은 시각이면 null', () => {
    const now = 1_000_000
    expect(restNotificationSchedule(now, now)).toBeNull()
    expect(restNotificationSchedule(now - 1, now)).toBeNull()
  })
  it('endsAt이 null이면 null', () => {
    expect(restNotificationSchedule(null, 1_000_000)).toBeNull()
  })
})

describe('네이티브 래퍼 (웹 환경에선 no-op)', () => {
  it('웹(jsdom)에선 예약/취소/햅틱이 예외 없이 resolve된다', async () => {
    await expect(scheduleRestEndNotification(Date.now() + 60_000)).resolves.toBeUndefined()
    await expect(cancelRestEndNotification()).resolves.toBeUndefined()
    await expect(restEndHaptic()).resolves.toBeUndefined()
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/lib/restTimerNative.test.ts`
Expected: FAIL — `restTimerNative`에서 export를 찾을 수 없음(모듈/함수 없음).

- [ ] **Step 3: 어댑터 구현**

`src/lib/restTimerNative.ts`:
```ts
import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

const REST_NOTIF_ID = 1

/** 휴식 끝 알림을 언제 띄울지 결정(순수). 미래면 {at}, 과거/무효면 null. */
export function restNotificationSchedule(
  endsAt: number | null,
  now: number,
): { at: Date } | null {
  if (!endsAt || endsAt <= now) return null
  return { at: new Date(endsAt) }
}

/** 휴식 시작 시 endsAt에 로컬 알림 예약. 웹에선 no-op(기존 웹 알림이 담당). */
export async function scheduleRestEndNotification(endsAt: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const sched = restNotificationSchedule(endsAt, Date.now())
  if (!sched) return
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions()
    if (req.display !== 'granted') return
  }
  await LocalNotifications.schedule({
    notifications: [{
      id: REST_NOTIF_ID,
      title: '휴식 끝! 💪',
      body: '다음 세트를 시작하세요.',
      schedule: { at: sched.at, allowWhileIdle: true },
    }],
  })
}

/** 예약된 휴식 끝 알림 취소(완료/건너뛰기/+30초 재예약 전). */
export async function cancelRestEndNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIF_ID }] })
}

/** 포그라운드에서 휴식이 끝났을 때의 진동(네이티브). 웹에선 no-op(sound.ts vibrate가 담당). */
export async function restEndHaptic(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await Haptics.impact({ style: ImpactStyle.Medium })
}

/** endsAt 변화에 따라 알림을 예약/취소한다(휴식 시작=예약, 끝/건너뛰기=취소, +30초=재예약). */
export function useRestEndNotification(endsAt: number | null): void {
  useEffect(() => {
    if (endsAt && endsAt > Date.now()) void scheduleRestEndNotification(endsAt)
    else void cancelRestEndNotification()
  }, [endsAt])
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/lib/restTimerNative.test.ts`
Expected: PASS (모두).
> 만약 `@capacitor/*` import로 jsdom에서 에러가 나면, `src/test-setup.ts`에 모듈 모킹을 추가한다:
> ```ts
> import { vi } from 'vitest'
> vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }))
> vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: {} }))
> vi.mock('@capacitor/haptics', () => ({ Haptics: {}, ImpactStyle: { Medium: 'MEDIUM' } }))
> ```

- [ ] **Step 5: 전체 테스트 통과 확인**

Run: `npx vitest run`
Expected: 176 passed (기존 173 + 신규 3 그룹).

- [ ] **Step 6: Commit**

```bash
git add src/lib/restTimerNative.ts src/lib/restTimerNative.test.ts src/test-setup.ts
git commit -m "feat(native): 휴식 끝 알림/햅틱 어댑터(플랫폼 가드 + 순수 결정 함수)"
```

---

### Task B3: 앱에 연결 (알림 예약 훅 + 완료 시 햅틱)

**Files:**
- Modify: `src/screens/Workout.tsx`
- Modify: `src/screens/Session.tsx`

**Interfaces:**
- Consumes: `useRestEndNotification`, `restEndHaptic` (Task B2).

- [ ] **Step 1: Workout.tsx — import 추가**

`src/screens/Workout.tsx` 상단 import 블록에 추가:
```ts
import { useRestEndNotification, restEndHaptic } from '../lib/restTimerNative'
```

- [ ] **Step 2: Workout.tsx — 타이머 콜백에 햅틱 추가**

`const timer = useRestTimer(() => { ... })` 콜백 안, `vibrate()` 다음 줄에 추가:
```ts
    void restEndHaptic()
```
(결과: `playBeep(); vibrate(); void restEndHaptic(); if (document.visibilityState === 'hidden') void notifyRestDone()`)

- [ ] **Step 3: Workout.tsx — 알림 예약 훅 연결**

`const timer = useRestTimer(...)` 선언 바로 다음 줄에 추가:
```ts
  useRestEndNotification(timer.endsAt)
```

- [ ] **Step 4: Session.tsx — 동일 적용**

`src/screens/Session.tsx`에 같은 import 추가, `useRestTimer` 콜백에 `void restEndHaptic()` 추가, `const timer = useRestTimer(...)` 다음에 `useRestEndNotification(timer.endsAt)` 추가.

- [ ] **Step 5: 기존 테스트가 깨지지 않는지 확인** (웹에선 훅이 no-op)

Run: `npx vitest run`
Expected: 176 passed (전부). 웹 환경에선 `useRestEndNotification`이 cancel(no-op)만 호출하므로 렌더/동작 영향 없음.

- [ ] **Step 6: 타입체크 + 네이티브 빌드 확인**

Run: `npm run build:native`
Expected: tsc 통과, vite 빌드 성공, `cap sync` "Sync finished".

- [ ] **Step 7: Commit**

```bash
git add src/screens/Workout.tsx src/screens/Session.tsx
git commit -m "feat(native): 휴식 시작 시 알림 예약 + 완료 시 햅틱 연결"
```

---

### Task B4: 실기기/에뮬레이터 수동 QA

> 네이티브 알림 발화는 단위 테스트 불가 → 안드로이드 실기기(또는 에뮬레이터, Android 13+ 권장)에서 수동 확인.

- [ ] **Step 1: 네이티브 빌드 + 실행**

```bash
npm run build:native
npx cap open android
```
Android Studio에서 Run.

- [ ] **Step 2: 알림 권한 프롬프트**

운동 시작 → 첫 세트 ✓ → (Android 13+) **알림 권한 요청**이 뜨면 허용.
Expected: 허용 후 진행.

- [ ] **Step 3: 백그라운드 알림 발화**

세트 ✓로 휴식 시작(예: 기본 90초 또는 설정값) → **홈 버튼으로 앱을 백그라운드로** → 휴식 시간이 끝나는 시각에 **알림 + 소리/진동** 발생.
Expected: endsAt 시각(±몇 초)에 "휴식 끝! 💪" 알림.

- [ ] **Step 4: 포그라운드 완료(중복 없음)**

다시 세트 ✓ → 앱을 **계속 보고 있는 상태**로 휴식 종료까지 대기 → **비프 + 진동(햅틱)** 발생, 그리고 **알림은 뜨지 않음**(endsAt→null로 예약 취소됨).
Expected: 포그라운드에선 알림 배너 없이 비프/햅틱만.

- [ ] **Step 5: 건너뛰기/＋30초**

휴식 중 "건너뛰기" → 대기해도 알림 안 옴(취소됨). 다시 휴식 시작 후 "+30초" → 알림이 30초 뒤로 밀려 발화.
Expected: 취소·재예약 정상.

- [ ] **Step 6: 결과 기록**

QA 결과(통과/이슈)를 PR 또는 커밋 메시지에 기록. 이슈가 있으면 systematic-debugging으로 처리.

---

## Self-Review (작성자 점검 결과)

- **스펙 커버리지**: 스펙 §4-A(래핑·SW 분기)=A1~A3, §4-B(알림·햅틱)=B1~B4. §4-C/D/E(라이브액티비티·오버레이·스토어)는 의도적으로 이 계획 범위 밖(후속 계획). ✓
- **플레이스홀더**: 신규 파일은 전체 코드, 수정은 정확한 위치·코드 제시. 네이티브 발화는 단위테스트 불가라 B4 수동 QA로 명시(스캐폴딩/네이티브 예외). ✓
- **타입 일관성**: `restNotificationSchedule`/`scheduleRestEndNotification`/`cancelRestEndNotification`/`restEndHaptic`/`useRestEndNotification` 시그니처가 B2 정의와 B3 사용에서 일치. `timer.endsAt: number | null`(useRestTimer)과 `useRestEndNotification(endsAt: number | null)` 일치. ✓

## 후속 (이 계획 밖)
- Phase D1: Android 포그라운드 서비스 알림 카운트다운.
- Phase C: iOS 라이브 액티비티(맥/Xcode 26).
- Phase D2: Android 플로팅 오버레이.
- Phase E: 스토어 제출(D-U-N-S·아이콘·스크린샷·개인정보처리방침).
