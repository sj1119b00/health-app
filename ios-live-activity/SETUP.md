# iOS 휴식 Live Activity — 맥 셋업 가이드

이 폴더의 Swift 소스를 iOS 프로젝트에 편입하는 단계별 절차다.
**이 작업은 맥 + Xcode에서만 가능**하다(Windows에서는 JS까지만 완료됨).

설계 문서: `docs/superpowers/specs/2026-06-25-ios-live-activity-design.md`

## 0. 사전 준비 (한 번만)

```bash
# 레포 루트에서
npm install
npm install @capacitor/ios
npx cap add ios          # ios/ 생성 (CocoaPods 필요: sudo gem install cocoapods)
npm run build:native     # 최신 웹을 ios/로 sync (build:native = vite build + cap sync)
npx cap open ios         # Xcode 열기
```

## 1. App 타깃에 플러그인 추가

Xcode 프로젝트 네비게이터에서 `App` 타깃에 아래 파일을 **드래그해 추가**(Copy items if needed 체크):

- `App/RestLiveActivityPlugin.swift`
- `App/RestLiveActivityPlugin.m`
- `Shared/RestActivityAttributes.swift`  ← App 타깃 멤버십 체크

> `.m` 추가 시 "Create Bridging Header?"가 뜨면 No (Capacitor가 이미 헤더를 제공).

## 2. Widget Extension 타깃 생성

1. `File ▸ New ▸ Target… ▸ Widget Extension`
2. Product Name: `FitMateWidget`  ·  **"Include Live Activity" 체크**  ·  Activity Configuration 체크
3. 생성되면 Xcode가 만든 기본 위젯 보일러플레이트(`FitMateWidget.swift`, `*Bundle.swift`, `*LiveActivity.swift`)는 **삭제**(또는 비움).
4. 이 폴더의 파일을 **Widget 타깃**에 추가:
   - `Widget/RestLiveActivityWidget.swift`  ← Widget 타깃 멤버십
   - `Shared/RestActivityAttributes.swift`  ← **Widget 타깃에도** 멤버십 체크(앱·위젯 공유)

> `RestActivityAttributes.swift`는 **App·Widget 두 타깃 모두**의 멤버여야 한다(공유 타입). 한쪽만 체크하면 컴파일 에러.

## 3. Info.plist 설정 (App 타깃)

`ios/App/App/Info.plist`에 추가:

```xml
<key>NSSupportsLiveActivities</key>
<true/>
```

(원하면 사용자가 끌 수 있게 `NSSupportsLiveActivitiesFrequentUpdates`는 생략 — 우리는 빈번 업데이트 안 함.)

## 4. 빌드 설정 확인

- 두 타깃 모두 **iOS Deployment Target ≥ 16.1**.
- Signing: 두 타깃 모두 같은 Team으로 서명.
- Widget 타깃 Bundle ID는 App Bundle ID의 하위(예: `com.lumomate.fitmate.FitMateWidget`) — Xcode 기본값 그대로면 OK.

## 5. 실행 · 검증 (실기기 권장)

`npm run build:native` 후 Xcode에서 실기기로 Run. 그리고:

| 확인 | 기대 |
|---|---|
| 운동 화면에서 세트 ✓ | 다이나믹 아일랜드에 휴식 카운트다운 등장 |
| 홈 버튼/다른 앱 | 다이나믹 아일랜드·잠금화면에서 숫자가 계속 줄어듦(JS 없이) |
| +30초 | 숫자가 새 시간으로 점프(새 활동 X, 갱신 O) |
| 건너뛰기/휴식 끝 | Live Activity 사라짐 |
| 휴식 끝나는 순간 | (기존) 로컬 알림 "휴식 끝!" 소리 — Live Activity와 별개로 동작 |
| 설정에서 Live Activity OFF | 카운트다운만 안 뜸, 앱·타이머·알림 정상 |

## 6. 코드가 어떻게 연결되나 (참고)

```
Workout.tsx / Session.tsx
  └ useRestLiveActivity(timer.endsAt)          (src/lib/restLiveActivityNative.ts)
       └ Capacitor → RestLiveActivity.start({endsAt}) / .stop()
            └ RestLiveActivityPlugin.swift       (Activity.request / update / end)
                 └ RestLiveActivityWidget.swift   (Text(timerInterval:) 자체 카운트다운)
```

- 웹의 `endsAt`(epoch ms)이 유일한 진실. iOS는 그 시각만 받는다.
- 플랫폼 분기: JS가 `Capacitor.getPlatform() === 'ios'`에서만 호출(안드로이드는 RestOverlay, 웹은 no-op).

## 7. API 버전 메모

- `Activity.request(attributes:contentState:pushType:)`는 iOS 16.1 API다. iOS 16.2+에서는 `content: ActivityContent(state:staleDate:)` 형태로 바뀌었고 16.1 형태는 deprecated 경고가 날 수 있으나 동작한다. 최소 타깃을 16.2+로 올릴 거면 `request(attributes:content:pushType:)` + `activity.update(ActivityContent(state:staleDate:))`로 교체하면 경고가 사라진다.
