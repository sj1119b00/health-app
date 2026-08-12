# FitMate 스토어 출시 전체 체크리스트 (2026)

Google Play + Apple App Store, 우리 앱 상황에 맞춰 순서대로. 딥리서치(106에이전트·24개 공식 소스 교차검증) + 추가 확인.
대상: **개인사업자(LumoMate) · D-U-N-S 696695953 · 로컬 저장 · 무광고 · Capacitor 8 PWA**.

> 근거 강도 표기: ✅ 공식 문서 3-0 만장일치 확정 / ⚠️ 확인했으나 케이스 판단 필요.

---

## 0. 우리 상황에서 실제 리스크 Top 5 (나머지는 대부분 "해당 없음")

1. **[Apple] 개발자 이름이 실명으로 노출된다** — 개인사업자는 Individual로만 등록 가능(D&B 메일·Apple 공식 일치). App Store 판매자명이 "LumoMate"가 아니라 **본인 실명**이 됩니다. 상호 노출은 Organization 계정만 가능한데, 개인사업자는 Organization 등록 자체가 안 됩니다. → 바꿀 수 없는 제약. 미리 받아들이고 갈지 결정만 하면 됨.
2. **[Play] 오버레이 휴식 타이머(FGS special_use)가 유일한 심사 관문** — 데모 영상 필수 + 구글 사람 심사. 이미 `play-fgs-submission.md`에 영상 시나리오·문구 준비 완료. 첫 심사 지연/반려의 가장 큰 후보.
3. **[Apple] iOS는 맥+Xcode 작업이 통째로 남음** — Capacitor iOS 빌드·서명·프로비저닝·라이브액티비티. 코드는 있어도 실기기/맥 없이는 제출 불가. 실질적으로 iOS는 "아직 절반도 안 온" 상태.
4. **[Apple] 4.2 "최소 기능" 반려 리스크** — PWA를 웹뷰로 감싼 앱은 "웹사이트를 앱으로 포장했다"는 이유로 반려당하는 대표 케이스. 우리는 오프라인 로컬 저장·네이티브 알림·오버레이·햅틱이 있어 방어 가능하나, **심사 노트에 "네이티브 기능(로컬 알림, 오버레이 타이머, 햅틱, 오프라인 동작)"을 명시**해야 안전.
5. **[Apple] 암호화 수출 신고 한 줄** — AES-GCM 백업 암호화 때문에 `ITSAppUsesNonExemptEncryption`를 반드시 답해야 함(안 하면 매 빌드 "Missing Compliance" 경고). 아래 B-6에 정확한 답 정리.

**안심해도 되는 것들(전부 "해당 없음" 확정):**
- Google Drive `drive.appdata` = **비민감 스코프** → CASA 보안감사 없음, 연간 재심사 없음, 데모영상 없음. 기본 OAuth 검증만.
- 통신판매업 신고 = **무료앱이라 불필요**.
- 게임물 등급분류 = 운동앱은 **비해당**.
- Sign in with Apple 의무 = 로그인 기능이 없고 Drive는 백업용이라 **비발동**.
- `SCHEDULE_EXACT_ALARM`·`SYSTEM_ALERT_WINDOW` = Play 별도 선언/심사 **불필요**.
- targetSdk 36 = 현재(API35)·2026-08-31 예정(API36) 요건 **이미 충족**.

---

## 비용·기간 요약

| | Google Play | Apple App Store |
|---|---|---|
| 계정 비용 | **$25 1회** | **$99 / 년** |
| 계정 유형 | Organization (D-U-N-S 보유) | **Individual**(개인사업자 강제) |
| 본인/사업자 인증 | D-U-N-S + 신분/사업자 확인 | Apple ID + 2FA (D-U-N-S 불필요) |
| 비공개 테스트 | Organization은 **면제** | TestFlight 선택(의무 아님) |
| 심사 소요(첫 제출) | 보통 며칠 ~ 최대 7일 | 보통 24~48시간, 편차 있음 |
| 맥 필요 | 불필요 | **필수** |

---

# Part A — Google Play (순서대로)

### A-1. 개발자 계정: Organization으로 생성 ✅
- **해당**: D-U-N-S(696695953)를 이미 보유 → **Organization 계정**으로 등록. 이게 최선 경로.
- **왜**: 2023-11 이후 **개인(Personal) 계정**은 정식 출시 전 "테스터 다수 × 14일 연속 비공개 테스트"를 강제당하지만, **Organization 계정은 이 요건에서 면제**. D-U-N-S가 이미 있으니 Organization으로 가면 테스트 관문을 통째로 건너뜀.
- **비용/기간**: $25 1회. D-U-N-S 검증에 며칠.
- **함정**: Organization 계정 생성엔 D-U-N-S가 필수(생략 불가). 사업자 정보는 **D&B 발급본 그대로**(주소 `5 Pungseong-ro 20-gil, Songpa-gu, Seoul 05528`) 입력 — 신청 때 낸 풍납동 주소 아님.
- 출처: [계정 유형](https://support.google.com/googleplay/android-developer/answer/13634885) · [D-U-N-S 필수](https://support.google.com/googleplay/android-developer/answer/13628312)

### A-2. AAB 업로드 + Play 앱 서명 ✅
- **해당**: release 서명 AAB(app-release.aab, upload keystore) 빌드·검증 완료. Play Console에 업로드.
- **함정**: **upload-keystore.jks + 비밀번호 분실 금지**(업데이트마다 필요). Play 앱 서명이라 최악의 경우 구글 통해 복구는 가능하나 의존 말 것.

### A-3. targetSdk 36 ✅ (조치 불필요)
- 현재 하한 API35(2025-08-31~), 2026-08-31부터 API36 요구 → 우리는 이미 36. **매년 8월 상향 의무는 계속됨**(출시 후 유지 항목).
- 출처: [타깃 API 요구](https://support.google.com/googleplay/android-developer/answer/11926878)

### A-4. FOREGROUND_SERVICE_SPECIAL_USE 선언 + 데모 영상 ⚠️ ← **핵심 관문**
- **해당**: 오버레이 휴식 타이머. Play Console **앱 콘텐츠 → 포그라운드 서비스 권한**에서 선언 + **데모 영상 링크** 필수. 구글 사람 심사.
- **준비됨**: `docs/research/play-fgs-submission.md`에 영상 시나리오(세트완료→휴식→다른앱→화면 위 카운트다운→종료) + 영문 제출 문구(②기능 ③왜 special_use ④지연/중단 영향) 완성.
- **함정**: special_use는 드롭다운이 아니라 **자유 서술로 심사관 설득**. 영상에 "오버레이가 다른 앱 위에 떠 있는 장면"이 없으면 반려. 유튜브 **미등록(Unlisted)** 으로 올릴 것.
- 출처: [FGS·전체화면 요건](https://support.google.com/googleplay/android-developer/answer/13392821)

### A-5. SCHEDULE_EXACT_ALARM / SYSTEM_ALERT_WINDOW = 선언 불필요 ✅
- **해당 없음**: 둘 다 Play 제한권한 목록 밖 → 별도 폼·심사 없음. (USE_EXACT_ALARM 제거로 이 관문은 이미 회피 완료.) 런타임 권한 유도는 앱이 처리(이미 배너 구현).

### A-6. 데이터 보안(Data safety) 폼 ✅ (수집 없어도 필수)
- **해당**: 수집 0이어도 폼 작성 **의무**(내부테스트 트랙만 예외). 개인정보처리방침 링크 필수(이미 배포됨).
- **어떻게 답하나**: 로컬 IndexedDB 기록은 "수집(off-device 전송)"이 아니므로 **"데이터 수집 안 함"**. 단 **Google Drive 백업은 off-device 전송이라 별도로 신고** — "앱 기능(백업/동기화)" 목적, 사용자 본인 드라이브로 전송, 암호화 전송, 사용자가 삭제 가능으로 기재.
- **함정**: 로컬 저장을 "수집"으로 잘못 신고하면 불필요한 라벨이 붙음. Drive를 빠뜨리면 허위신고.
- 출처: [데이터 보안 폼](https://support.google.com/googleplay/android-developer/answer/10787469)

### A-7. 콘텐츠 등급(IARC) 설문 ✅
- **해당**: 설문 작성 → 자동 등급. 운동앱은 전연령 등급 예상. 게임 아님.

### A-8. 스토어 등록정보
- **해당**: 앱 아이콘(512²), 그래픽 이미지(1024×500), **폰 스크린샷 최소 2장(권장 4~8장)**, 짧은 설명(80자)·전체 설명(4000자), 카테고리(건강/운동).
- **공개 문구 주의**: 경쟁앱 실명·비교 금지(내부 룰).

### A-9. (한국) 개발자 추가정보
- **해당**: 무료앱이라 **통신판매업 번호 불필요**(유료·인앱결제 있을 때만 필요). 물리 주소·연락처만.
- 출처: 무료앱 통신판매업 면제 — [정부24 안내]

---

# Part B — Apple App Store (순서대로)

> ⚠️ 전제: **맥 + Xcode**가 있어야 이 파트 시작 가능. 없으면 클라우드 맥(예: MacStadium) 또는 지인 맥 필요.

### B-1. Apple Developer Program: Individual로 등록 ✅ ← **이름 노출 확정**
- **해당**: 개인사업자는 **Individual로만** 등록(Organization 불가, D-U-N-S 불필요). D&B 메일 지침과 Apple 공식 일치.
- **불가피한 결과**: App Store 판매자/개발자명 = **본인 실명**. "LumoMate" 표시 불가(상호는 Organization 계정만).
- **비용/기간**: $99/년. Apple ID + 2FA. 법인서류 불필요라 보통 개인이 더 빠름.
- **함정**: 법정 이름 칸에 별명/상호 넣으면 등록 지연. 실명 정확히.
- 출처: [등록](https://developer.apple.com/programs/enroll/) · [개발자명=법정이름](https://developer.apple.com/help/app-store-connect/create-an-app-record/set-your-developer-name)

### B-2. iOS 빌드·서명·프로비저닝 ⚠️ (미착수, 최대 작업량)
- **해당**: Capacitor iOS 프로젝트 → Xcode에서 번들ID(com.lumomate.fitmate), 서명 인증서·프로비저닝 프로파일, 라이브액티비티(Swift) 빌드. 실기기 테스트.
- **함정**: 라이브액티비티(휴식 타이머)는 iOS 네이티브 코드라 웹뷰와 별개로 동작 검증 필요. Android 오버레이와 달리 iOS는 이걸로 대체.

### B-3. App Store Connect 앱 생성 + 스크린샷
- **해당**: 앱 레코드 생성, **기기별 스크린샷**(6.9"/6.5" 아이폰 필수, 아이패드 지원 시 별도), 설명, 키워드, 카테고리.

### B-4. App Privacy 라벨 ✅ (수집 없어도 필수)
- **해당**: 배포 필수. **"데이터를 수집하지 않습니다"** 선택 가능 → 이후 질문 없음.
- **판단 근거** ⚠️: Drive 백업은 사용자 본인 드라이브로·앱 내장키 암호화·분석 없음 → "개발자가 수집"에 안 걸림(no-collection 선택 가능). 다만 Apple의 collect 정의에 대해 최종 자기확인 권장.
- 출처: [App Privacy 관리](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/)

### B-5. Sign in with Apple = 비발동 ✅
- **해당 없음**: 4.8은 **제3자 소셜 로그인**이 있을 때만 발동. 우리는 로그인 자체가 없고 Drive는 "백업 인가"지 계정 로그인이 아님 → 의무 아님.
- 출처: [4.8 소셜로그인 한정 해석](https://developer.apple.com/forums/thread/750911)

### B-6. 암호화 수출 규정(ITSAppUsesNonExemptEncryption) ⚠️ ← **한 줄이지만 꼭**
- **해당**: AES-GCM으로 백업 암호화 → 이 키를 반드시 답해야 함(안 하면 매 빌드 "Missing Compliance").
- **권장 답**: `Info.plist`에 `ITSAppUsesNonExemptEncryption = YES`(암호화 사용) 후, App Store Connect 수출 규정에서 **"표준 암호화만 사용 → 면제 대상"** 경로 선택. AES는 표준 알고리즘이고 용도가 사용자 본인 데이터 보호라 일반적으로 **면제**에 해당 → 미국 BIS 연간 자진신고서 불필요인 경우가 많음.
- **함정** ⚠️: "자체 개발 암호"가 아니라 **표준 AES(WebCrypto)** 라는 점이 면제의 근거. 만약 "자체 암호 구현"으로 잘못 분류하면 연간 신고 의무가 생김. 우리는 표준 AES-GCM이므로 표준-암호 면제 경로가 맞음. 프랑스 등 일부국 수입 규정은 표준 암호엔 통상 문제 없음.
- 출처: [수출 규정 준수](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations) · [ITSAppUsesNonExemptEncryption](https://developer.apple.com/documentation/bundleresources/information-property-list/itsappusesnonexemptencryption)

### B-7. 연령 등급 + 심사 제출
- **해당**: 연령 등급 설문(운동앱 4+ 예상). 심사 제출.
- **4.2 최소기능 방어** ⚠️: 심사 노트(App Review Notes)에 **"로컬 오프라인 동작 · 네이티브 로컬 알림 · 라이브액티비티 휴식 타이머 · 햅틱"** 을 명시. PWA 래핑 앱이 "웹사이트 포장"으로 반려되는 걸 예방.

---

# Part C — 공통 / OAuth / 한국 / 출시 후

### C-1. Google OAuth 동의화면 검증 ✅ (부담 최소)
- **해당**: Drive 백업용 OAuth. **`drive.appdata`는 비민감(non-sensitive) 스코프** → **기본 OAuth 검증만**, CASA 보안감사·연간 재심사·데모영상 **전부 불필요**.
- **함정**: 스코프를 `drive`나 `drive.file` 넓은 걸로 바꾸면 민감/제한으로 승격돼 CASA가 붙음. **`drive.appdata` 유지**가 핵심.
- 출처: [Drive 스코프 분류](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) (drive.appdata = Non-sensitive 명시)

### C-2. 개인정보처리방침(PIPA) ✅
- **해당**: 이미 배포됨(수집 없음·로컬 저장 명시). Play/Apple 양쪽에 URL 연결. Drive 백업 언급이 포함돼 있는지만 확인.

### C-3. 통신판매업 신고 = 불필요 ✅
- **해당 없음**: 무료앱 + 인앱결제 없음 → 신고 대상 아님. (유료·인앱 생기면 그때 필요.)

### C-4. 게임물 등급분류 = 비해당 ✅
- **해당 없음**: 운동앱은 게임물 아님. 그릿 지수(게이미피케이션)가 있어도 게임물 등급분류 대상 아님.

### C-5. 상표 주의 ⚠️
- "FitMate"/"LumoMate" 명칭이 국내외 선등록 상표와 충돌하는지 KIPRIS 등에서 한 번 확인 권장(반려·분쟁 예방). 필수는 아니나 저비용 리스크 점검.

### C-6. 출시 후 유지
- **Play**: targetSdk 매년 8월 상향 의무. 정책 위반 알림 대응.
- **Apple**: 암호화 자진신고(해당 시)·연 1회, 가이드라인 변경 대응.
- 양쪽 리뷰 응대.

---

# Part D — 영어(en-US) 등록 (출시 후 추가)

> ⚠️ **공개 순서 주의**: `feat/i18n` 병합 + 새 빌드(AAB versionCode+1 / iOS 새 빌드) **심사 승인 후에만** 아래 en-US 리스팅을 게시할 것. 카피·스크린샷 입력(저장)은 미리 해도 되지만, "게시"는 승인 뒤로 — 이유는 D-3.

### D-1. Google Play Console — 언어 추가
- **해당**: Play Console → 스토어 등록정보(Store presence) → 메인 스토어 등록정보 → 번역 관리에서 **English (United States) - en-US** 추가.
- **카피**: `docs/store-listing-copy.md`의 "## English (en-US)" 섹션을 그대로 입력(Title/Short description/Full description).
- **스크린샷**: 기존 ko 스크린샷 `docs/store-assets/screenshots/01-home.png` ~ `07-workout-mid.png`(**7장**)와 **동일 구도**로 영어 UI 재촬영. 제작법도 동일 — `docs/store-assets/gen-demo.mjs`로 데모 백업 데이터 생성 → localhost 앱에 주입 후 설정에서 언어를 English로 전환 → CDP로 1080×1920 캡처.
- **그래픽**: 아이콘(512²)·그래픽 이미지(`docs/store-assets/feature-graphic.png`, 1024×500)는 텍스트가 없는 디자인이면 그대로 재사용, 텍스트가 있으면 영문판만 별도 제작.
- **저장까지만**(게시는 D-3 확인 후).
- 출처: [번역·현지화](https://support.google.com/googleplay/android-developer/answer/9844778)

### D-2. Apple App Store Connect — 언어 추가
- **해당**: ASC → 앱 정보 → 로캘 목록에서 **English (U.S.)** 추가.
- **카피**: D-1과 동일하게 `docs/store-listing-copy.md`의 en-US 섹션 사용(Play·App Store 공통 카피 원칙 유지).
- **스크린샷**: Part B-3과 동일 기기 사이즈(6.9"/6.5")로 영어 UI 재촬영 필요 — 언어별 스크린샷 사이즈는 기존(한국어) 로캘과 일치해야 함.
- **저장까지만**(게시는 D-3 확인 후).
- 출처: [앱 정보 현지화](https://developer.apple.com/help/app-store-connect/manage-app-information/localize-app-information/)

### D-3. 공개 순서 (반드시 지킬 것) ⚠️
- **함정**: 스토어 언어를 먼저 공개하면, 아직 심사를 통과하지 못한 이전 빌드(한국어 전용)를 쓰는 사용자에게 "English 지원"이라고 광고해놓고 실제 앱은 한국어만 나오는 모순이 생김. 리뷰 악화·문의 폭증 위험.
- **순서**: (1) `feat/i18n` → main 병합·배포 → (2) Android AAB 재빌드(**versionCode +1**) + iOS 새 빌드 제출 → (3) 양쪽 **심사 승인 확인** → (4) 그제서야 D-1/D-2의 en-US 리스팅을 게시.
- D-1/D-2의 카피 입력·스크린샷 준비 자체는 심사 대기 중에도 미리 해둘 수 있음(저장만, 게시는 뒤로).

---

## 부록 — 딥리서치가 확답 못 낸 것을 어떻게 메꿨나

딥리서치는 7개 핵심을 3-0으로 확정했으나 5개 영역(Drive 스코프 분류·Apple 암호화·Sign in with Apple·한국 규제·Apple 반려사유)은 공백으로 남겼음. 위 C-1(공식 Drive 문서 직접 확인=비민감), B-6(암호화 면제 경로), B-5(4.8 비발동), C-3/C-4(한국 무료앱), B-7(4.2 방어)은 추가 검색·공식 문서로 메꾼 것.
