# Play Console — 포그라운드 서비스(FGS) 심사 제출 자료

FitMate(com.lumomate.fitmate)의 `FOREGROUND_SERVICE_SPECIAL_USE` 선언에 필요한
**데모 영상 시나리오** + **심사 제출 문구**(한/영). 2026-07-18 기준, 실제 코드에 맞춰 작성.

제출 위치: Play Console → **앱 콘텐츠(App content)** → **포그라운드 서비스 권한(Foreground service permissions)**.
폼이 요구하는 4가지: ① 기능 설명 ② 지연/중단 시 사용자 영향 ③ 데모 영상 링크 ④ 사용 사례 선택(특수 용도는 자유 서술).

관련 코드(문구가 이 사실과 어긋나면 안 됨):
- `AndroidManifest.xml` — `FOREGROUND_SERVICE_SPECIAL_USE`, 서브타입 `rest_timer_overlay_countdown`
- `RestOverlayService.java` — 세트 완료 시 `startForegroundService`, 휴식 끝/건너뛰기 시 `stopSelf`, `START_NOT_STICKY`, 알림 채널 `IMPORTANCE_LOW`
- `RestOverlayPlugin.java` / `restOverlayNative.ts` — `endsAt`(휴식 종료 시각)에 맞춰 시작·중지

---

## 1. 데모 영상 시나리오

**목적**: 심사관이 "사용자가 어떤 조작으로 이 기능을 켜는지"를 볼 수 있어야 함(공식 요구사항).
길이 30~50초, 소리 없어도 됨, 한 번에 끊김 없이 촬영. 화면 녹화(내장 스크린레코더)로 충분.

| # | 화면 | 조작 / 보여줄 것 | 자막(선택) |
|---|------|----------------|-----------|
| 1 | 홈 | 앱을 연다 → **운동 시작** 탭 → 루틴 하나 선택 | "운동을 시작합니다" |
| 2 | 운동 중 | 첫 세트에서 **눌러서 완료(✓)** 탭 → 휴식 타이머가 시작됨 | "세트를 완료하면 휴식 타이머가 시작됩니다" |
| 3 | 권한 안내 | (권한이 없다면) **📌 쉬는 동안 타이머를 화면 위에 [켜기]** 배너 → 시스템 설정에서 '다른 앱 위에 표시' 허용 → 앱 복귀 | "휴식 카운트다운을 화면 위에 띄우려면 권한이 필요합니다" |
| 4 | **홈으로 나가기** | 홈 버튼 → 다른 앱(예: YouTube, 브라우저)을 연다 | "다른 앱을 봐도" |
| 5 | **오버레이 표시** | 화면 위에 휴식 카운트다운(예: 01:12 → 00:00)이 떠 있는 것을 3~5초간 보여줌 | "휴식 시간이 화면 위에 떠 있습니다" |
| 6 | 종료 | 타이머가 0에 도달하거나, 앱으로 돌아가 다음 세트를 시작 → **오버레이가 사라짐** | "다음 세트를 시작하면 자동으로 사라집니다" |

**촬영 팁**
- 3번(권한 허용)을 반드시 넣으세요 — 폼이 "사용자가 기능을 트리거하는 단계"를 요구합니다.
- 5번에서 오버레이가 **다른 앱 위에** 떠 있는 장면이 이 선언의 핵심 증거입니다. 이 장면 없이 앱 내부만 찍으면 반려 사유가 됩니다.
- 업로드: YouTube에 **미등록(Unlisted)** 으로 올리고 링크를 폼에 붙입니다. 비공개(Private)는 심사관이 못 봅니다.

---

## 2. 심사 제출 문구 (영문 — 실제 제출용)

> Play Console 심사는 영어로 내는 것이 안전합니다. 아래를 그대로 복사해 붙이세요.

### ① Foreground service type / use case
`FOREGROUND_SERVICE_SPECIAL_USE` — subtype `rest_timer_overlay_countdown`

### ② Description of app functionality using this foreground service

```
FitMate is a workout-logging app. During a workout, when the user completes a
set, the app starts a rest-timer countdown. This foreground service runs ONLY
for the duration of that rest interval (typically 1–5 minutes) so the countdown
stays accurate and visible while the user is away from the app — for example
looking at another app between sets.

The service does two things:
1. Shows an ongoing, low-importance notification that counts down to the end of
   the rest interval.
2. If the user has granted the "Display over other apps" permission, it draws a
   small floating countdown chip on top of other apps, so the user can see the
   remaining rest time without switching back to FitMate.

The service is started the moment a set is completed and calls stopSelf() as
soon as the rest interval ends or the user skips it. It uses START_NOT_STICKY,
so it is never restarted by the system on its own. It performs no background
work, no networking, and no data collection.
```

### ③ Why FOREGROUND_SERVICE_SPECIAL_USE (and not another type)

```
None of the predefined foreground service types match this use case. It is not
media playback, camera, microphone, location, data sync, health, phone call,
connected device, media projection, or remote messaging. It is a short,
user-initiated countdown timer with an on-screen overlay.

We considered shortService, but a rest interval can exceed its ~3-minute limit
(strength training rest periods are commonly 3–5 minutes), so shortService is
not viable. The behavior is a legitimate, user-visible, time-bounded task that
only exists while the user is actively resting between sets, which is exactly
the "special use" case.
```

### ④ User impact if the task is deferred or interrupted

```
If deferred (not started immediately): the rest countdown would not appear on
time, so the user would lose the on-screen timer they rely on to know when to
start their next set — the core value of the feature.

If interrupted (paused or killed): the floating countdown and its notification
would disappear mid-rest, leaving the user without the timing cue while they are
looking at another app. Because the service is tied to a real, short-lived rest
interval and stops itself when the interval ends, it must run uninterrupted for
that brief window to be useful.
```

---

## 3. 참고 — 심사 통과 확률을 높이는 것

- **특수 용도(specialUse)는 드롭다운이 아니라 심사관을 설득하는 자유 서술**이라, 위 ③(왜 다른 타입이 안 되는지)이 가장 중요합니다. 이미 반영돼 있습니다.
- 관련 권한 정리 완료(2026-07): `USE_EXACT_ALARM` 제거(제한 권한 회피), `SYSTEM_ALERT_WINDOW`는 Play 선언 불필요. **영상·선언이 필요한 건 이 FGS 하나뿐**입니다.
- 오버레이 권한이 없어도 앱은 정상 동작합니다(알림 카운트다운만 나옴) — 이 점을 영상 3번에서 "권한은 선택"으로 보여주면 심사에 유리합니다.

---

## 4. 한국어 요약 (내부 참고용, 제출 X)

- **뭘 내나**: 위 ②③④ 영문 3개 + 유튜브 미등록 영상 링크
- **영상 핵심**: 세트 완료 → 휴식 시작 → 다른 앱으로 나감 → **화면 위에 카운트다운이 떠 있음** → 종료 시 사라짐
- **가장 중요한 논거**: "휴식은 3~5분이라 shortService(3분 제한)로 안 되고, 짧고 사용자가 직접 켜는 타이머라 특수 용도가 맞다"
