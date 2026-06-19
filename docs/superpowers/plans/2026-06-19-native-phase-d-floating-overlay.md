# 네이티브 Phase D (Android 휴식 타이머: 알림 카운트다운 + 플로팅 팝업) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (인라인). 네이티브 오버레이는 단위테스트 불가 → 핵심 로직만 TDD, 나머지는 에뮬레이터 수동 QA. Steps use checkbox (`- [ ]`).

**Goal:** 휴식 타이머가 도는 동안, 앱을 나가도 카운트다운을 볼 수 있게 한다 — (D1) 알림창/잠금화면 실시간 카운트다운 + (D2) 유튜브/릴스 위에 떠다니는 플로팅 팝업.

**Architecture:** 커스텀 Capacitor **Java 플러그인** + **포그라운드 서비스**. 휴식 시작 시 JS가 `endsAt`(끝나는 시각, epoch ms)를 네이티브에 넘기면, 서비스가 (a) `Chronometer` 카운트다운 ongoing 알림을 띄우고(D1), (b) 오버레이 권한이 있으면 `TYPE_APPLICATION_OVERLAY` 윈도우에 네이티브 `Chronometer`를 그린다(D2). 카운트다운은 전부 네이티브가 elapsedRealtime 기준으로 자체 틱 → JS 정지와 무관.

**Tech Stack:** Capacitor 8(Java 플러그인), Android FGS(`specialUse`), WindowManager 오버레이, Chronometer. 기존 `android/`(Java)에 추가.

## Global Constraints
- 플러그인/서비스는 **Java**(프로젝트가 Java 기반, Kotlin 툴링 미설정).
- 패키지: `com.lumomate.fitmate`. 플러그인명(JS): `RestOverlay`.
- 모든 JS 네이티브 호출은 `Capacitor.isNativePlatform()` 가드 뒤.
- **오버레이/서비스는 앱이 포그라운드일 때 시작**(Android 12+ 백그라운드 시작 금지, A15 가시 오버레이 규칙 회피).
- 카운트다운은 네이티브가 `endsAt`로 자체 렌더(JS 틱 금지).
- 기존 테스트는 계속 통과(네이티브는 가드 뒤).

---

## File Structure
- **Modify** `android/app/src/main/AndroidManifest.xml` — SYSTEM_ALERT_WINDOW, FOREGROUND_SERVICE(+SPECIAL_USE) 권한 + `<service>` 선언.
- **Create** `android/app/src/main/java/com/lumomate/fitmate/RestOverlayService.java` — 포그라운드 서비스(알림 카운트다운 + 오버레이 뷰).
- **Create** `android/app/src/main/java/com/lumomate/fitmate/RestOverlayPlugin.java` — Capacitor 플러그인(권한/시작/중지).
- **Modify** `android/app/src/main/java/com/lumomate/fitmate/MainActivity.java` — `registerPlugin(RestOverlayPlugin.class)`.
- **Create** `src/lib/restOverlayNative.ts` — JS 어댑터(가드 + 권한 + 시작/중지) + 순수 헬퍼.
- **Create** `src/lib/restOverlayNative.test.ts` — 순수 헬퍼 + 웹 no-op 테스트.
- **Modify** `src/screens/Workout.tsx`, `src/screens/Session.tsx` — 휴식 시작 시 오버레이 시작/중지 연결.
- **Modify** `src/screens/Settings.tsx`(또는 운동화면) — 오버레이 권한 안내/요청 진입점(선택, Step 후반).

---

## Task D1: 매니페스트 — 권한 + 서비스 선언

**Files:** Modify `android/app/src/main/AndroidManifest.xml`

- [ ] **Step 1: 권한 추가** (`<uses-permission>` 블록에)
```xml
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
```

- [ ] **Step 2: 서비스 선언** (`<application>` 안, `</application>` 직전)
```xml
        <service
            android:name=".RestOverlayService"
            android:foregroundServiceType="specialUse"
            android:exported="false">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="rest_timer_overlay_countdown" />
        </service>
```

- [ ] **Step 3: 빌드 확인**
Run(PowerShell, JAVA_HOME=Android Studio jbr, ANDROID_HOME 설정):
`& "android\gradlew.bat" assembleDebug -p android --console=plain | Select-Object -Last 4`
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 4: Commit** `git add android/app/src/main/AndroidManifest.xml && git commit -m "feat(native): 오버레이/포그라운드서비스 권한+서비스 선언"`

---

## Task D2: 포그라운드 서비스 (알림 카운트다운 + 오버레이 뷰)

**Files:** Create `android/app/src/main/java/com/lumomate/fitmate/RestOverlayService.java`

**Interfaces (Produces):**
- Intent extras: `endsAt`(long, epoch ms). action `START`/`STOP`.
- 알림 채널 id `rest_overlay`.

- [ ] **Step 1: 서비스 작성** (핵심 코드 — 알림 Chronometer + 오버레이 Chronometer)
```java
package com.lumomate.fitmate;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Chronometer;
import androidx.core.app.NotificationCompat;

public class RestOverlayService extends Service {
    public static final String ACTION_START = "START";
    public static final String ACTION_STOP = "STOP";
    public static final String EXTRA_ENDS_AT = "endsAt";
    private static final String CHANNEL_ID = "rest_overlay";
    private static final int NOTIF_ID = 42;

    private WindowManager windowManager;
    private View overlayView;
    private Chronometer overlayChrono;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) { stopAll(); return START_NOT_STICKY; }
        long endsAt = intent.getLongExtra(EXTRA_ENDS_AT, 0L);
        long remainingMs = Math.max(0L, endsAt - System.currentTimeMillis());
        long base = SystemClock.elapsedRealtime() + remainingMs; // Chronometer 기준(미래 시각 → countDown)

        startForeground(NOTIF_ID, buildNotification(endsAt));
        showOverlay(base);
        return START_NOT_STICKY;
    }

    private Notification buildNotification(long endsAt) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL_ID, "휴식 타이머", NotificationManager.IMPORTANCE_LOW));
        }
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("휴식 중")
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setWhen(endsAt)                 // 알림 카운트다운(D1)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build();
    }

    private void showOverlay(long base) {
        if (!Settings.canDrawOverlays(this)) return; // 권한 없으면 알림만(D1)
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        overlayChrono = new Chronometer(this);
        overlayChrono.setBase(base);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) overlayChrono.setCountDown(true);
        overlayChrono.setTextColor(Color.WHITE);
        overlayChrono.setTextSize(20);
        overlayChrono.setPadding(36, 24, 36, 24);
        overlayChrono.setBackgroundColor(0xCC2563EB); // 반투명 파랑(브랜드색)
        overlayChrono.start();
        overlayView = overlayChrono;

        int type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = 40; lp.y = 220;
        enableDrag(lp);
        windowManager.addView(overlayView, lp);
    }

    private void enableDrag(final WindowManager.LayoutParams lp) {
        overlayView.setOnTouchListener(new View.OnTouchListener() {
            int dx, dy; float tx, ty;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN: dx = lp.x; dy = lp.y; tx = e.getRawX(); ty = e.getRawY(); return true;
                    case MotionEvent.ACTION_MOVE:
                        lp.x = dx + (int)(e.getRawX() - tx); lp.y = dy + (int)(e.getRawY() - ty);
                        windowManager.updateViewLayout(overlayView, lp); return true;
                }
                return false;
            }
        });
    }

    private void stopAll() {
        if (overlayView != null && windowManager != null) {
            try { windowManager.removeView(overlayView); } catch (Exception ignored) {}
            overlayView = null;
        }
        stopForeground(true);
        stopSelf();
    }

    @Override public void onDestroy() { stopAll(); super.onDestroy(); }
}
```

- [ ] **Step 2: 빌드 확인** (gradlew assembleDebug → BUILD SUCCESSFUL)
- [ ] **Step 3: Commit** `feat(native): 휴식 오버레이 포그라운드 서비스(알림+플로팅 카운트다운)`

---

## Task D3: Capacitor 플러그인 (권한/시작/중지)

**Files:** Create `RestOverlayPlugin.java`; Modify `MainActivity.java`

**Interfaces (Produces, JS에서 호출):**
- `hasOverlayPermission(): {granted: boolean}`
- `requestOverlayPermission(): void` (설정 화면 띄움)
- `startRestOverlay({endsAt: number}): void`
- `stopRestOverlay(): void`

- [ ] **Step 1: 플러그인 작성**
```java
package com.lumomate.fitmate;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RestOverlay")
public class RestOverlayPlugin extends Plugin {
    @PluginMethod public void hasOverlayPermission(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }
    @PluginMethod public void requestOverlayPermission(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
    @PluginMethod public void startRestOverlay(PluginCall call) {
        long endsAt = call.getLong("endsAt", 0L);
        Intent i = new Intent(getContext(), RestOverlayService.class);
        i.setAction(RestOverlayService.ACTION_START);
        i.putExtra(RestOverlayService.EXTRA_ENDS_AT, endsAt);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getContext().startForegroundService(i);
        else getContext().startService(i);
        call.resolve();
    }
    @PluginMethod public void stopRestOverlay(PluginCall call) {
        Intent i = new Intent(getContext(), RestOverlayService.class);
        i.setAction(RestOverlayService.ACTION_STOP);
        getContext().startService(i);
        call.resolve();
    }
}
```
> 주의: `call.getLong`이 없으면 `call.getData().getLong("endsAt")` 또는 `call.getDouble("endsAt").longValue()` 사용(설치된 Capacitor 버전 API 확인).

- [ ] **Step 2: MainActivity에 등록**
```java
package com.lumomate.fitmate;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestOverlayPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
```

- [ ] **Step 3: 빌드 확인** (gradlew assembleDebug → BUILD SUCCESSFUL)
- [ ] **Step 4: Commit** `feat(native): RestOverlay Capacitor 플러그인 + 등록`

---

## Task D4: JS 어댑터 (TDD: 순수 헬퍼 + 웹 no-op)

**Files:** Create `src/lib/restOverlayNative.ts`, `src/lib/restOverlayNative.test.ts`

**Interfaces (Produces):**
- `overlayShouldRun(endsAt: number|null, now: number): boolean`(순수)
- `hasOverlayPermission(): Promise<boolean>`
- `requestOverlayPermission(): Promise<void>`
- `startRestOverlay(endsAt: number): Promise<void>`
- `stopRestOverlay(): Promise<void>`
- `useRestOverlay(endsAt: number|null): void`(React 훅)

- [ ] **Step 1: 실패 테스트** (`restOverlayNative.test.ts`)
```ts
import { describe, it, expect } from 'vitest'
import { overlayShouldRun, startRestOverlay, stopRestOverlay, hasOverlayPermission } from './restOverlayNative'

describe('overlayShouldRun (순수)', () => {
  it('미래 endsAt이면 true', () => { expect(overlayShouldRun(2000, 1000)).toBe(true) })
  it('과거/0/null이면 false', () => {
    expect(overlayShouldRun(1000, 1000)).toBe(false)
    expect(overlayShouldRun(null, 1000)).toBe(false)
  })
})
describe('웹 no-op', () => {
  it('웹에선 예외 없이 resolve', async () => {
    await expect(startRestOverlay(Date.now()+60000)).resolves.toBeUndefined()
    await expect(stopRestOverlay()).resolves.toBeUndefined()
    await expect(hasOverlayPermission()).resolves.toBe(false)
  })
})
```

- [ ] **Step 2: RED 확인** (`npx vitest run src/lib/restOverlayNative.test.ts` → FAIL)

- [ ] **Step 3: 구현** (`restOverlayNative.ts`)
```ts
import { useEffect } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'

interface RestOverlayPlugin {
  hasOverlayPermission(): Promise<{ granted: boolean }>
  requestOverlayPermission(): Promise<void>
  startRestOverlay(opts: { endsAt: number }): Promise<void>
  stopRestOverlay(): Promise<void>
}
const RestOverlay = registerPlugin<RestOverlayPlugin>('RestOverlay')

export function overlayShouldRun(endsAt: number | null, now: number): boolean {
  return !!endsAt && endsAt > now
}
export async function hasOverlayPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  return (await RestOverlay.hasOverlayPermission()).granted
}
export async function requestOverlayPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await RestOverlay.requestOverlayPermission()
}
export async function startRestOverlay(endsAt: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  if (!overlayShouldRun(endsAt, Date.now())) return
  await RestOverlay.startRestOverlay({ endsAt })
}
export async function stopRestOverlay(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await RestOverlay.stopRestOverlay()
}
/** endsAt이 미래면 오버레이 시작, 끝/없음이면 중지. */
export function useRestOverlay(endsAt: number | null): void {
  useEffect(() => {
    if (overlayShouldRun(endsAt, Date.now())) void startRestOverlay(endsAt!)
    else void stopRestOverlay()
  }, [endsAt])
}
```

- [ ] **Step 4: GREEN** (`npx vitest run` → 기존 + 신규 통과). 필요 시 test-setup에 `@capacitor/core` registerPlugin 모킹.
- [ ] **Step 5: Commit** `feat(native): 휴식 오버레이 JS 어댑터`

---

## Task D5: 앱 연결 + 권한 안내

**Files:** Modify `src/screens/Workout.tsx`, `src/screens/Session.tsx`

- [ ] **Step 1: Workout.tsx** — import `useRestOverlay, hasOverlayPermission, requestOverlayPermission`; `const timer = useRestTimer(...)` 다음에 `useRestOverlay(timer.endsAt)` 추가.
- [ ] **Step 2: 권한 안내** — 첫 휴식 시작 시 또는 운동화면 상단에 "다른 앱 위에 타이머 띄우기" 토글/배너: 미허용이면 `requestOverlayPermission()` 안내(설정 화면으로). (메모리 fitmate-onboarding-preference: 초보 안내 동반)
- [ ] **Step 3: Session.tsx** 동일.
- [ ] **Step 4: 테스트/타입체크/빌드** (`npx vitest run`; `npm run build:native`).
- [ ] **Step 5: Commit** `feat(native): 휴식 시작 시 플로팅 오버레이 연결 + 권한 안내`

---

## Task D6: 에뮬레이터 수동 QA

- [ ] 빌드·설치(`gradlew assembleDebug` → `adb install -r`), 실행.
- [ ] 운동 시작 → 세트 ✓(휴식 시작) → **오버레이 권한 미허용**이면 안내 → 설정에서 허용.
- [ ] 허용 후 휴식 시작 → **화면에 떠다니는 파란 카운트다운** 표시, 드래그 이동 가능.
- [ ] **홈 버튼으로 다른 앱(예: 설정/크롬)** → 오버레이가 그 위에 계속 떠서 초가 줄어듦.
- [ ] **건너뛰기/완료** → 오버레이 사라짐. **알림창**에도 카운트다운(D1) 표시 확인.
- [ ] `adb shell dumpsys window | findstr lumomate` 또는 화면으로 오버레이 윈도우 확인.

## Self-Review
- 스펙 §4-D(D1 알림 카운트다운 + D2 플로팅 오버레이, specialUse FGS, 포그라운드 시작) 커버: D1=Task D2의 알림, D2=오버레이 뷰, 권한=D3, 연결=D5. ✓
- 카운트다운 네이티브 자체 틱(Chronometer base=elapsedRealtime 기준) — JS 무관. ✓
- 플레이스홀더 없음(핵심 Java/TS 전체 코드 제시). 단 네이티브 코드는 에뮬레이터로 디버깅 필요(예: Capacitor 버전별 `call.getLong` API, Chronometer countDown는 API24+).
- 미해결: Play Console FGS `specialUse` 용도 설명+시연영상(Phase E 제출 시). 오버레이 권한 거부 시 D1(알림)으로 폴백 — 이미 서비스가 처리.

## 후속
- Phase C(iOS 라이브 액티비티), Phase E(스토어). 정확알람(USE_EXACT_ALARM) 적용은 Phase B 보완으로 완료.
