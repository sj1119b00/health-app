# FitMate 스토어 정식 출시 가이드 (Google Play + App Store)

> 조사일: 2026-06-12. 딥리서치(출처 23개, 검증 클레임 25개 전부 확인) + 비용·심사 리스크 추가 확인.
> 전제: FitMate는 이미 PWA 요건(HTTPS, manifest, 서비스워커) 충족, Vercel 배포 중.
> 개발자 상황: 1인 개인 개발자, 한국 거주, Windows PC(맥 없음), 본인 기기는 아이폰.

## 총비용 요약

| 항목 | 비용 | 주기 |
|---|---|---|
| Google Play 개발자 계정 | US$25 | 1회 |
| Apple Developer Program | US$99 | 매년 |
| 클라우드 맥 CI (Codemagic 등) | 무료 티어로 시작 가능 | 사용량 따라 |

## 0단계. 공통 준비물 (둘 다 필요, 지금 바로 가능)

1. **개인정보처리방침 페이지** — 데이터를 전혀 수집하지 않는 앱이어도 **양쪽 스토어 모두 공개 URL이 필수**.
   - FitMate는 모든 데이터가 기기 IndexedDB에만 저장되므로 "수집하는 데이터 없음, 모든 기록은 사용자 기기에만 저장됨" 내용의 간단한 페이지면 됨.
   - 사이트에 `/privacy` 경로로 추가하면 충족.
   - Google Data safety 양식·Apple 프라이버시 라벨 모두 "기기 내에서만 처리되고 외부로 전송되지 않는 데이터는 '수집'으로 간주하지 않음" → **둘 다 "수집 없음(Data Not Collected)"으로 신고 가능**. (단, 나중에 분석/크래시 SDK를 하나라도 붙이면 무효)
2. **앱 아이콘** — 512x512(Play 스토어 등록용), iOS는 1024x1024.
3. **스크린샷** — 휴대폰 화면 캡처로 충분.
   - Play: 휴대전화 스크린샷 2장 이상 + 그래픽 이미지(1024x500).
   - App Store: **6.9인치 1세트만 준비하면 됨** (1320x2868 등, 1~10장, PNG/JPG, 알파 채널 불가). 다른 크기는 자동 스케일링됨.

## 1단계. Google Play (난이도 낮음, 먼저 추천)

### 방식: TWA (Trusted Web Activity)
앱 껍데기가 크롬으로 PWA를 띄우는 구글 공식 방식. 코드 수정 거의 없음.
공식 권장 도구는 **Bubblewrap CLI** (PWABuilder는 같은 라이브러리를 쓰는 GUI 대안 — 더 쉬움).

### 절차
1. **개발자 계정 등록** ($25, play.google.com/console)
   - ⚠️ **한국 개인 개발자 특이사항 2가지**:
     - 개발자 **전화번호 필수** (미제공 시 게시 차단). 이 번호는 한국 사용자에게 스토어 등록정보에 표시됨 (전 세계 공개는 아님).
     - 신규 개인 계정은 **Play Console 모바일 앱으로 실제 안드로이드 기기(루팅 안 된 Android 10+) 인증 필수** → 아이폰만 있으므로 안드로이드 폰을 한 번은 빌리거나 중고로 확보해야 함.
2. **앱 패키지 생성** (Windows에서 가능)
   - `npm i -g @bubblewrap/cli` → `bubblewrap init --manifest=https://<도메인>/manifest.webmanifest` → 마법사 응답 → `bubblewrap build` → `app-release-bundle.aab` 생성. (JDK/Android SDK는 Bubblewrap이 자동 설치 제안)
   - 또는 pwabuilder.com 에 주소 입력 → Android 패키지 다운로드.
3. **Play Console에 .aab 업로드** (비공개 테스트 트랙으로 시작)
4. **assetlinks.json 게시** — 가장 흔한 실수 지점!
   - Play Console → Releases → Setup → **App Integrity**에서 SHA-256 지문 복사 (⚠️ 로컬 서명 키 지문이 아님! Play가 재서명하므로 반드시 콘솔의 지문 사용)
   - `public/.well-known/assetlinks.json`에 저장 → Vercel 배포 → `https://<도메인>/.well-known/assetlinks.json` 200 응답 확인 (리다이렉트 불가, Content-Type: application/json)
   - 지문이 틀리면 앱 위에 브라우저 주소창이 보이는 채로 열림(Custom Tab 폴백).
5. **비공개 테스트** — 2023-11-13 이후 만든 개인 계정은 필수:
   - **테스터 12명이 신청 직전 14일간 '연속' 옵트인** 상태여야 프로덕션 신청 가능 (2024-12에 20명→12명 완화, 2026-06 현재 유효).
   - 중간에 옵트아웃한 테스터는 카운트 제외. 지인 동원 또는 테스터 교환 커뮤니티 활용 (서로 품앗이).
6. **스토어 등록정보 작성** — 설명, 스크린샷, Data safety 양식("수집 없음"), 콘텐츠 등급 설문, 개인정보처리방침 URL.
7. **프로덕션 액세스 신청 → 심사 → 출시.** TWA는 웹앱 래핑에 관대해 심사 거의 통과.

### 예상 기간: 계정 인증 1~3일 + 테스트 14일 + 심사 수일 = **약 3~4주**

## 2단계. iOS App Store (난이도 중간, 비용·리스크 있음)

### 방식: Capacitor로 감싸기 + 클라우드 맥에서 빌드
- 애플은 TWA 같은 공식 경로가 없어 네이티브 껍데기(WKWebView) 필요. **Capacitor 권장** (PWABuilder iOS 패키지는 유지보수 상태 불확실).
- 맥 없이: **Codemagic** 같은 클라우드 macOS CI에서 빌드 (`mac_mini_m2` 인스턴스, `npx cap sync` → `xcode-project build-ipa`).
- 2026-04-28부터 제출은 **Xcode 26 SDK 빌드 필수** — 클라우드 CI 머신이 충족해 줌.

### 절차
1. **Apple Developer Program 가입** ($99/년) — 서명·제출에 필수, CI가 대체 못 함.
2. **Capacitor 통합**: `npm i @capacitor/core @capacitor/ios` → `npx cap add ios` → 빌드 산출물(dist)을 앱에 포함.
3. **⚠️ 심사 가이드라인 4.2 (minimum functionality) 대비** — 웹사이트를 그냥 감싼 "게으른 래퍼"는 반려됨. 심사관이 보는 것: 브라우저 UI 흔적, 네이티브 기능 부재, 오프라인 미대응.
   - **FitMate에 유리한 점**: Capacitor 네이티브 API로 **휴식 타이머 로컬 알림 + 햅틱(진동)**을 붙이면 ① 지금 iOS PWA에서 막혀 있는 핵심 불편이 해결되고 ② "네이티브 기능" 명분이 생겨 심사 통과 확률이 올라감. 오프라인 동작(이미 IndexedDB 로컬 저장이라 유리)도 어필 포인트.
4. **App Store Connect 메타데이터**: 프라이버시 라벨("Data Not Collected"), 개인정보처리방침 URL(앱 내 + 메타데이터 양쪽), **신규 연령등급 설문**(2026-01-31부터 의료·웰니스 항목 응답 필수 — 피트니스 앱이므로 해당 문항 정직하게 응답), 6.9인치 스크린샷.
5. **Codemagic 연결**: App Store Connect API 키 발급 → CI 설정 → 빌드 → TestFlight → 심사 제출.

### 예상 기간: 셋업 1~2주 + 심사 1~7일 (4.2 반려 시 네이티브 기능 보강 후 재제출)

## 추천 진행 순서

1. **지금**: 개인정보처리방침 페이지 추가 (무료, 30분)
2. **1차**: Google Play 출시 — $25, 안드로이드 기기 1회 인증 + 테스터 12명이 관건
3. **2차**: iOS — 안드로이드에서 반응 확인 후, Capacitor + 휴식 타이머 네이티브 알림 세트로 진행 ($99/년)

## 미해결/주의 사항

- 테스터 12명/14일 정책은 변경 이력이 있으니 신청 시점에 [공식 페이지](https://support.google.com/googleplay/android-developer/answer/14151465) 재확인.
- 2026-03부터 Google의 "Android 개발자 검증(developer verification)"이 전체 개발자로 확대 중 — 계정 만들 때 안내 따르면 됨.
- 4.2 반려는 케이스바이케이스. 반려돼도 기능 보강 후 재제출 가능 (영구 차단 아님).

## 주요 출처 (전부 2026-06 시점 확인)

- [Google 공식 코드랩: PWA in Play](https://developers.google.com/codelabs/pwa-in-play)
- [Android Developers: TWA 가이드](https://developer.android.com/develop/ui/views/layout/webapps/guide-trusted-web-activities-version2)
- [Play 비공개 테스트 요건 (12명/14일)](https://support.google.com/googleplay/android-developer/answer/14151465)
- [한국 개발자 전화번호 요건](https://support.google.com/googleplay/android-developer/answer/10841920)
- [Play Data safety 양식](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Play 등록비 $25](https://support.google.com/googleplay/android-developer/answer/6112435)
- [Apple Developer Program $99/년](https://developer.apple.com/support/enrollment/)
- [Apple 프라이버시 라벨](https://developer.apple.com/app-store/app-privacy-details/)
- [Apple 신규 연령등급 설문](https://developer.apple.com/news/?id=ks775ehf)
- [App Store 스크린샷 규격](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
- [Codemagic: 맥 없이 iOS 빌드](https://docs.codemagic.io/yaml-quick-start/building-an-ionic-app/)
- [웹뷰 앱 4.2 통과 전략](https://www.mobiloud.com/blog/app-store-review-guidelines-webview-wrapper)
