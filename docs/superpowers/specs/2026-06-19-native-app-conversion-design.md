# FitMate 네이티브 앱 전환 설계 (Capacitor)

> 작성일: 2026-06-19. 근거: 검증된 기술 조사(워크플로 10에이전트, 적대적 검증) + 코드 정찰 + 사용자 확정 결정.
> 관련 메모리: native-app-conversion-plan, set-logging-ux-decisions, store-release-research, fitmate-differentiation-weapon.

## 1. 목표

현재 React 19 + Vite + Dexie(IndexedDB) **PWA**(Vercel 배포)를 **Capacitor로 감싸 iOS·Android 네이티브 앱**으로 만들어 **양 스토어(App Store + Google Play)에 정식 출시**한다. 기존 React 코드는 그대로 재사용한다.

**헤드라인 기능**: 휴식 타이머 카운트다운을 **앱을 나가 유튜브/릴스를 보는 중에도 실시간으로** 볼 수 있게 한다.
- Android: 다른 앱 위에 뜨는 **플로팅 팝업**.
- iOS: **라이브 액티비티**(잠금화면 + 다이나믹 아일랜드).
- 공통: 타이머가 끝나면 **로컬 알림 + 진동**.

## 2. 확정된 결정 (사용자)

- 방식: **Capacitor 8**로 기존 코드 래핑 (RN/Flutter 재작성 기각).
- 대상: **iOS·Android 둘 다**, 양 스토어 정식 출시.
- 빌드 환경: 안드로이드는 윈도우 PC, iOS는 **친구 맥**(Xcode 26 가능 여부 미확인 — §9 리스크).
- Play 계정: **사업자(조직) 계정** → 테스터 12명/14일 면제. 단 **D-U-N-S 번호** 필요(무료, 며칠~2주).
- iOS 항상-보이기 = **라이브 액티비티**, Android = **플로팅 팝업**.
- 기능은 다 만들되 **빌드는 단계적으로**(A→B→C/D→E).

## 3. 아키텍처

### 3.1 Capacitor 8로 래핑 (재작성 아님)
- Capacitor 8 (2026 현재 최신). 툴체인: Node 22+, iOS는 Xcode 26+/배포타깃 iOS 16.2, Android는 Android Studio 2025.2.1+/minSdk 24·compile/target SDK 36.
- 기존 코드가 이미 호환: 상대경로(`base:'./'`), HashRouter, IndexedDB(네이티브 웹뷰 동작), `viewport-fit=cover`+safe-area inset.
- `ios/`·`android/` 네이티브 프로젝트는 git에 커밋 → 맥은 pull 후 빌드만.
- **왜 RN/Flutter 아님**: 전면 재작성인데, 핵심 네이티브 기능(라이브액티비티/오버레이)은 어느 프레임워크에서도 Swift/Kotlin 직접 작성 필요 → 이득 0.

### 3.2 핵심 원칙 — 카운트다운은 네이티브가 그린다
앱이 백그라운드면 웹뷰 JS는 정지(메모리 압박 시 종료)된다. 따라서 `setInterval`로 백그라운드 초를 셀 수 없다. **JS는 "끝나는 시각(endsAt)"을 네이티브에 한 번 넘기고, OS가 그 시각까지 카운트다운을 자체 렌더한다.** iOS·Android 공통.
- 현재 `src/hooks/useRestTimer.ts`가 이미 `endsAt` 타임스탬프 기반 → 연결 지점이 깔끔하다.

## 4. 기능 설계 (5개 빌딩블록)

### A. Capacitor 래핑 + 빌드 파이프라인
- `npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android` → `npx cap init "FitMate" <appId> --web-dir dist` → `npx cap add ios/android`.
- `capacitor.config.ts`: `webDir:'dist'`, production엔 `server.url` 없음(번들 사용).
- **서비스워커: 네이티브 빌드에선 끈다.** iOS WKWebView는 SW 미지원 + `capacitor://localhost`에서 stale 캐시 유발. `CAPACITOR_BUILD` env로 분기 → 웹(Vercel)은 PWA 유지, 네이티브는 SW 없는 빌드. `registerSW`/`navigator.serviceWorker.register`는 `Capacitor.isNativePlatform()`로 가드.
- 스크립트: `build`(웹, PWA on) / `build:native`(`CAPACITOR_BUILD=true vite build && cap sync`).
- HashRouter 유지, `base:'./'` 유지. Cap8 edge-to-edge는 기존 safe-area CSS로 대응(검증만).
- 라이브리로드 개발: `npx cap run android --live-reload --port 5173`(맥에선 ios).

### B. 휴식 끝 로컬 알림 + 진동
- `@capacitor/local-notifications` + `@capacitor/haptics`.
- **핵심**: 휴식 시작 시 알림을 `endsAt`에 **예약**한다(`schedule.at`). JS가 죽어도 OS가 정시에 울림. (지금 `notify.ts`의 웹 알림은 JS가 살아 있어야만 울려서 iOS PWA에서 막혔던 부분.)
- 권한: iOS 런타임 `requestPermissions()`, Android 13+ `POST_NOTIFICATIONS`, Android 12+ 매니페스트 `SCHEDULE_EXACT_ALARM`(USE_EXACT_ALARM은 Play 심사 까다로워 지양).
- iOS 백그라운드 진동은 `Haptics.vibrate()`가 아니라 **알림의 사운드/진동**으로 전달(앱 비활성 시 JS vibrate 불가).
- 통합: `src/lib/notify.ts`·`src/lib/sound.ts`를 네이티브/웹 분기. 휴식 시작·취소·+30초 시 알림 예약/취소를 `useRestTimer` 콜백에 연결.

### C. iOS 라이브 액티비티 (다이나믹 아일랜드 + 잠금화면)
- iOS엔 "다른 앱 위 오버레이" API가 없음 → 라이브 액티비티가 유일한 정식 항상-보이기 수단. (PiP 악용 꼼수는 심사 위험 커 **사용 안 함**.)
- **Widget Extension**(SwiftUI) 타깃을 Xcode에 추가. `Text(timerInterval: start...end, countsDown: true)`로 WidgetKit가 앱 정지/종료 상태에서도 초를 자체 렌더. **푸시 토큰·백그라운드 태스크 불필요**(서버 없음).
- 설정: `NSSupportsLiveActivities=YES`, App Group 공유. iOS 16.2+, 다이나믹 아일랜드는 14 Pro 이상.
- 플러그인: **`ludufre/capacitor-live-activities`**(JSON 레이아웃·카운트다운 내장, Cap8) 사용. 단 별 적어 유지보수 리스크 → 막히면 포크 또는 ~100줄 커스텀 플러그인(ActivityKit API는 `Activity.request/update/end`로 작음).
- JS 동작: 휴식 시작 시 `startActivity({ endDate })` 1회, 건너뛰기/완료 시 `endActivity()`, 세트수 등 정적 텍스트만 `updateActivity()`(틱 구동엔 사용 안 함).

### D. Android 카운트다운 (2단계)
- **D1 (기본, 항상 동작): 포그라운드 서비스 알림 카운트다운.** `specialUse` FGS + ongoing 알림(`setUsesChronometer(true)`+`setChronometerCountDown(true)`+`setWhen(now+remainingMs)`). 시스템이 잠금화면/알림창에 초를 네이티브로 틱. **오버레이 권한 불필요, 정책 리스크 거의 없음.**
- **D2 (헤드라인): 떠다니는 플로팅 팝업.** 커스텀 Kotlin 플러그인이 `TYPE_APPLICATION_OVERLAY` `WindowManager` 뷰 + 네이티브 `Chronometer`(`setCountDown(true)`, base=`elapsedRealtime()+remainingMs`)로 다른 앱 위에 초 표시.
  - 권한: `SYSTEM_ALERT_WINDOW`(특수 권한 — `ACTION_MANAGE_OVERLAY_PERMISSION` 설정화면으로 사용자 수동 허용, `canDrawOverlays()` 체크).
  - **FGS·오버레이는 반드시 앱이 포그라운드일 때 시작**(Android 12+ 백그라운드 시작 금지 + Android 15 "보이는 오버레이 필요" 규칙 회피).
- Play: `specialUse` FGS는 Play Console에 용도 설명 + 시연 영상 제출(사람이 심사, 가끔 반려 → "휴식 타이머 오버레이" 명분 준비). SYSTEM_ALERT_WINDOW 자체는 선언폼 불필요(설정 허용).
- 커스텀 플러그인은 `android/`에 작성. (Capawesome FGS 플러그인은 오버레이 뷰·크로노미터 미지원이라 커스텀 권장.)

### E. 스토어 제출
- **iOS**: Apple Developer $99/년, **Xcode 26 SDK 빌드 필수**(2026-04-28부터). App Store Connect 메타데이터, 프라이버시 라벨 "Data Not Collected", 개인정보처리방침 URL, 6.9" 스크린샷, 연령등급 설문. 4.2(웹래퍼) 리스크는 라이브액티비티+알림+오프라인으로 완화되나 자동통과 아님 → 심사노트·스크린샷에 네이티브 기능 전면 노출.
- **Android**: $25, **사업자 계정(D-U-N-S)** → 테스터 12명/14일 면제. Data safety "수집 없음", FGS 타입 선언(시연영상), 개인정보처리방침 URL.
- **개인정보처리방침**: 라이브액티비티·오버레이·알림 추가해도 전부 기기 내 처리 → "수집 없음" 유지. `/privacy` 페이지를 Vercel 사이트에 추가(양 스토어 필수).

## 5. 기존 코드 통합 지점

| 파일 | 변경 |
|---|---|
| `src/hooks/useRestTimer.ts` | 휴식 시작/취소/+30초 시 네이티브(알림 예약, 라이브액티비티/오버레이 start·end) 호출 훅 추가. `endsAt`를 네이티브로 전달. |
| `src/lib/notify.ts` | 웹 알림 → `@capacitor/local-notifications`로 분기(네이티브: endsAt 예약). |
| `src/lib/sound.ts` | `navigator.vibrate` → `@capacitor/haptics` 분기. |
| `src/lib/restTimerNative.ts` (신규) | 플랫폼 감지 + 라이브액티비티/오버레이/알림 통합 어댑터(JS↔네이티브 경계). |
| `vite.config.ts` | `CAPACITOR_BUILD` env로 vite-plugin-pwa 분기. |
| `package.json` | `build:native` 스크립트, Capacitor deps. |
| `ios/`, `android/` (신규) | 네이티브 프로젝트 + Widget Extension(iOS) + 오버레이 플러그인(Android). |
| `public/privacy` 또는 라우트 | 개인정보처리방침 페이지. |

## 6. 구현 단계 (빌드 순서 = 각 단계가 독립 검증/배포 가능)

1. **Phase A — Capacitor 래핑**: SW 분기, `cap init/add/sync`, 안드로이드 에뮬레이터에서 실행 확인. (윈도우만으로 가능)
2. **Phase B — 휴식 끝 알림 + 진동**: 로컬알림 예약 + 햅틱. → 이 시점에 **iOS PWA에서 막혔던 핵심 불편 해결**, 최소 네이티브 앱 완성.
3. **Phase D1 — Android 알림 카운트다운**: FGS + 크로노미터 알림(권한 불필요). 윈도우에서 검증.
4. **Phase C — iOS 라이브 액티비티**: 친구 맥에서 Widget Extension + 플러그인. (맥/Xcode26 확보 후)
5. **Phase D2 — Android 플로팅 오버레이**: 커스텀 Kotlin 플러그인.
6. **Phase E — 스토어 제출**: 아이콘/스크린샷/개인정보처리방침/계정/심사. (D-U-N-S는 §9대로 미리 신청)

각 Phase는 별도 구현 계획(writing-plans)으로 나눠 실행한다. **첫 구현 계획은 Phase A+B**(Capacitor 래핑 + 휴식 끝 알림)로 잡는다 — 윈도우만으로 완결되고 위험이 낮으며 즉시 가치가 있다.

## 7. 테스트 전략
- 기존 173개 vitest는 웹 로직(Dexie/타이머/로직) 유지 — 네이티브 분기는 `Capacitor.isNativePlatform()` 가드 뒤라 웹 테스트 영향 없음.
- 네이티브 어댑터(`restTimerNative.ts`)는 플랫폼 분기 함수를 단위 테스트(웹 환경에선 no-op 경로) + 실제 기기/에뮬레이터 수동 QA(알림 정시 발화, 라이브액티비티 카운트, 오버레이 표시, 백그라운드 복귀).

## 8. 범위 밖 (Non-goals)
- 서버 동기화/백엔드(앱은 계속 로컬 전용). 
- iOS PiP 오버레이 꼼수.
- 푸시 알림 서버(라이브액티비티는 로컬 구동만).
- 운동 도감 등 별개 기능.

## 9. 리스크 / 남은 결정
- **(하드 블로커) 친구 맥이 Xcode 26(최신 macOS) 가능한지** — iOS(Phase C·E) 전제. 불가 시 클라우드 맥(Codemagic) 우회.
- **appId 확정**: `com.lumomate.fitmate` (보유 도메인 `lumo-mate.com` 역순 + Android 비허용 하이픈 제거). 표시이름은 `FitMate`(App Store 이름 중복 시 출시 단계서 조정). 개인정보처리방침은 `lumo-mate.com/privacy`에 호스팅 가능.
- **라이브액티비티/오버레이 플러그인 유지보수 리스크** — 커뮤니티/소규모. 포크 또는 커스텀 플러그인 대비.
- **Android specialUse FGS 심사** — 사람이 심사, 명분(휴식 타이머 오버레이) + 시연영상 준비. Android 15 동작은 실기기 확인.
- **D-U-N-S 신청 리드타임**(며칠~2주) — Phase A 시작과 병렬로 미리 신청.
- 최신 정책(테스터 수, 검증, SDK)은 제출 시점 재확인.
