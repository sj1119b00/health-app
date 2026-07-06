# iOS 휴식 타이머 Live Activity 설계

작성일: 2026-06-25 · 브랜치: `feat/ios-live-activity`

## 목표

운동 중 휴식 시간에, 앱을 보고 있지 않아도 **다이나믹 아일랜드와 잠금화면에 휴식 카운트다운**이 보이게 한다. iOS에서 PWA/웹뷰는 백그라운드 JS가 멈추므로, 카운트다운 표시는 네이티브(ActivityKit)가 담당한다.

안드로이드의 "다른 앱 위 플로팅 타이머"(`RestOverlay`)와 **대칭되는 iOS 짝**을 만든다.

## 범위

- **포함:** 휴식 타이머 Live Activity (다이나믹 아일랜드 + 잠금화면). 시작/+30초(업데이트)/끝.
- **제외:** 홈·잠금화면 위젯(WidgetKit), Live Activity 내 인터랙티브 버튼(App Intents). 버튼은 **표시용**이며 탭하면 앱이 열려 기존 +30초/건너뛰기 UI로 처리한다.
- **이미 구현되어 재사용:** 휴식 종료 소리/알림은 `src/lib/restTimerNative.ts`의 `useRestEndNotification(endsAt)`이 로컬 알림으로 처리(크로스플랫폼). Live Activity는 **순수 시각 레이어**만 담당한다.

## 핵심 원칙

- 웹의 **`endsAt`(종료 시각, epoch ms)이 유일한 진실(single source of truth).**
- iOS에는 `endsAt`만 넘기고, 카운트다운은 SwiftUI `Text(timerInterval:)`로 **OS가 자체 진행** → 웹 JS 정지와 무관하게 정확.
- 안 되는 환경(구형 iOS, 비활성화, 웹)에서는 **조용히 no-op**, 휴식 타이머 본체는 항상 정상.

## 아키텍처 (안드로이드와 1:1 대칭)

```
        웹(React) — timer.endsAt
              │
   ┌──────────┴──────────┐
android                  ios
   │                      │
useRestOverlay      useRestLiveActivity      ← JS 훅 (플랫폼별 분기)
   │                      │
RestOverlay(Plugin) RestLiveActivity(Plugin) ← Capacitor 네이티브 플러그인
   │                      │
RestOverlayService  Widget Extension(SwiftUI)← 실제 표시 레이어
```

| 레이어 | 새 파일(iOS) | 역할 | 안드로이드 짝 |
|---|---|---|---|
| JS 다리 | `src/lib/restLiveActivityNative.ts` (+ test) | `endsAt` 변화 시 start/stop 호출 | `restOverlayNative.ts` |
| 네이티브 플러그인 | `RestLiveActivityPlugin.swift` + `.m` | `start({endsAt})` / `stop()` | `RestOverlayPlugin.java` |
| 표시 레이어 | Widget Extension(`RestLiveActivityWidget.swift`) + `RestActivityAttributes.swift` | 다이나믹 아일랜드·잠금화면 카운트다운 | `RestOverlayService.java` |

## 데이터 흐름

1. **휴식 시작** — 세트 ✓ → 웹 `endsAt = now + restSeconds*1000`.
   - 기존: `useRestEndNotification` → 종료 시각에 소리 알림 예약.
   - 신규: `useRestLiveActivity` → `start({ endsAt })` → 활동 없으면 `Activity.request`, 있으면 `update`.
2. **+30초** — `endsAt`가 30초 미래로 교체 → 훅 재실행 → `start` → **이미 있으니 `update`** (시각만 갱신).
3. **끝/건너뛰기** — `endsAt = null` → 훅 → `stop()` → `Activity.end(.immediate)`.
4. **앱 재시작 중 휴식 진행 중** — 웹이 저장된 `endsAt`로 `resume` → 훅이 다시 `start` → 활동 재등장.

연결: `Workout.tsx`(실제 운동)·`Session.tsx`(데모)에서 `useRestOverlay(timer.endsAt)` 옆에 `useRestLiveActivity(timer.endsAt)` 한 줄 추가.

## 플랫폼 분기 (중요)

`Capacitor.isNativePlatform()`은 iOS·Android 모두 true다. 현재 `useRestOverlay`/오버레이 함수는 이 값만 보므로 **iOS에서 안드로이드 전용 플러그인을 호출해 에러**가 난다. 따라서:

- 오버레이 함수(`restOverlayNative.ts`)·권한 배너(`OverlayPermissionBanner.tsx`)는 **`Capacitor.getPlatform() === 'android'`** 일 때만 동작.
- Live Activity 함수(`restLiveActivityNative.ts`)는 **`=== 'ios'`** 일 때만 동작.
- 웹에선 둘 다 no-op.

## 에러/예외 처리

| 상황 | 대응 |
|---|---|
| iOS 16.1 미만 | `#available` 가드로 no-op. 타이머·알림은 정상. |
| Live Activity 비활성화(`areActivitiesEnabled == false`) | 시작 생략, 조용히 resolve. |
| 권한 팝업 | **없음.** Live Activity는 런타임 권한 요청이 없어 안드로이드 오버레이보다 단순(권한 배너 불필요). |
| `endsAt`가 과거/0 | 시작 안 함(웹·네이티브 양쪽 가드). |
| 이미 활동이 떠 있음 | `request` 대신 `update`(중복 방지). |
| 멈출 활동이 없음 | 무시. |
| 앱 강제 종료 | iOS가 활동을 잠시 유지 후 정리. 카운트다운은 종료 시각 기준이라 그동안도 정확. 재실행 시 웹이 정리·복원. |

## 테스트 전략

- **JS(맥 없이 검증 가능):** `restLiveActivityNative.test.ts` — 순수 함수(`liveActivityShouldRun`)와 웹/비-iOS no-op 동작을 vitest로 검증(기존 `restOverlayNative.test.ts`와 동일 패턴). 기존 스위트(239+) 회귀 없음 확인.
- **타입체크:** `tsc -b` 통과.
- **네이티브(맥 필요):** 실기기에서 — 휴식 시작 시 다이나믹 아일랜드 등장, +30초 시 숫자 점프, 끝 시 사라짐, 백그라운드/화면잠금에서 자체 카운트다운, 16.1 미만/비활성화 시 앱 정상.

## 맥에서만 가능한 작업

- `@capacitor/ios` 설치 + `npx cap add ios` (CocoaPods 필요).
- Xcode에서 **Widget Extension 타깃 추가**, 스테이징한 Swift 파일 편입, App Group(불필요 시 생략) 및 `NSSupportsLiveActivities=YES` 설정.
- 스위프트 소스와 단계별 가이드는 레포 `ios-live-activity/`에 둔다(`SETUP.md`).

## 결정 기록

- 접근법 A(커스텀 얇은 플러그인 + Widget Extension) 채택. 커뮤니티 플러그인(B)은 위젯 UI를 어차피 직접 작성해야 해 이득 미미, 푸시 기반(C)은 로컬 타이머에 과잉이라 기각.
- 버튼 표시용(탭=앱 열기). 인터랙티브(App Intents)는 네이티브↔웹 상태 동기화 복잡도 때문에 v2로 보류.
- 관련 메모리: [[native-app-conversion-plan]], [[set-logging-ux-decisions]], [[user-device-iphone]].
