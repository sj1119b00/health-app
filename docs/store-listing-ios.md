# GritSet — iPhone App Store 등록 초안

기준: main f77818e + 승인된 iPhone/AI/개인정보 출시 준비 수정. 2026-11-05 작성.
**로컬 초안이며 App Store Connect 저장·제출·공개는 아직 하지 않았다.** Android/웹 문구는 별도 관리한다. 가격·지역·연령등급·개인정보 라벨을 임의 확정하지 않는다.

## 한국어

- 이름: `GritSet`
- 부제: `운동 기록과 나에게 맞는 루틴`
- 키워드: `운동기록,헬스,웨이트,루틴,운동일지,근력운동,휴식타이머,피트니스,운동통계`
- 프로모션: `세트 기록부터 루틴과 통계까지. 선택한 ChatGPT 연결로 내 운동 기록을 바탕으로 한 분석과 루틴 제안을 받아보세요.`

### 설명

운동에 집중하고, 기록은 GritSet에 남기세요.

■ 내 방식대로 기록
운동별 무게·횟수·세트와 메모를 기록하고, 루틴을 만들거나 자유 운동을 시작하세요. 휴식 타이머와 기기 알림으로 다음 세트를 준비할 수 있습니다. 알림은 iPhone의 허용 설정에 따릅니다.

■ 기록을 한눈에
운동 이력, 운동별 추이, 부위별 운동량과 신체 변화 등을 카드와 차트로 살펴보세요. 표시되는 내용은 입력한 기록에 따라 달라집니다.

■ 선택해서 사용하는 AI
ChatGPT 계정을 연결하고 데이터 전송에 동의하면, 운동·신체 정보와 상담 내용을 바탕으로 홈 카드 구성과 짧은 분석, 루틴 변경 제안을 받을 수 있습니다. 루틴 변경은 내용을 확인한 뒤 적용하세요. AI 이용에는 사용 가능한 ChatGPT 계정과 해당 서비스의 권한·한도가 필요하며, 구독 조건이나 비용이 적용될 수 있습니다. GritSet의 이용과 별개인 OpenAI 조건을 확인해주세요.

■ 내 기기에 저장하는 기록
기본 기록은 기기에 저장되며 GritSet 자체 회원가입 없이 사용할 수 있습니다. 파일로 내보내고 가져올 수 있습니다. AI를 사용하면 동의한 정보가 OpenAI로 전송됩니다. AI 없이도 기본 기록·루틴·통계를 이용할 수 있습니다.

AI의 운동 안내는 참고 정보이며 의학적 진단·치료를 대신하지 않습니다.
지원: sj1119b00@gmail.com

## English (en-US)

- Name: `GritSet`
- Subtitle: `Workout logs and your routines`
- Keywords: `workout,gym,sets,reps,routine,strength,fitness,rest,timer,training,log`
- Promotional text: `Log sets, build routines and explore your progress. Optionally connect ChatGPT for insights and routine suggestions based on your workout records.`

### Description

Focus on training. Keep your records in GritSet.

■ Log your way
Record weights, reps, sets and notes. Build routines or start a free workout. Use the rest timer and local notifications between sets. Notifications depend on your iPhone settings.

■ See your progress
Explore workout history, exercise trends, muscle-group volume and body changes through cards and charts. Available insights depend on the records you enter.

■ Optional AI
Connect a ChatGPT account and consent to data transmission to receive home card composition, short insights and routine change proposals based on your workout/body information and consultation. Review routine changes before applying them. AI requires an eligible ChatGPT account and is subject to OpenAI access, usage limits and any applicable subscription terms or charges, separate from GritSet.

■ Records on your device
Core logging works without a GritSet account. Export and import backup files. Optional AI sends the information you consent to share to OpenAI. Core logging, routines and statistics remain available without AI.

AI workout guidance is informational and does not replace medical diagnosis or treatment.
Support: sj1119b00@gmail.com

## 심사 메모 초안 / Review Notes draft

GritSet is an iPhone workout log. Core logging, routines, statistics, file backup and the one-minute trial do not require a GritSet account. In Settings, “1분 체험 다시 하기” / the localized trial entry opens a guided trial; trial actions are not saved as real workouts.

AI is optional. In Settings, open the AI connection flow, read the data-sharing notice and choose whether to consent. Sign in using OpenAI's own page and authorize eligible ChatGPT plan usage. AI requests may include workout logs, notes, consultation and body information that the user has entered. The in-app Privacy Policy explains the transfer and how to stop it. AI is not a medical service. Proposed routine changes require user confirmation.

**Before submission:** verify the precise candidate on iPhone, provide an Apple-approved way for the reviewer to access account-dependent AI features, and replace these internal notes with confirmed access instructions. Do not supply a personal ChatGPT password or claim a demo AI account exists. Owner reports real iPhone AI works on the previous candidate; this is not independent verification of the final submission build.

## 제출 전 남은 운영 확인

- 공개 HTTPS 정책/지원 주소: 배포된 실제 도메인의 `/privacy.html`, `/support.html`을 확인한 뒤 입력. 현재 로컬 파일 존재만으로 웹 게시 완료라고 하지 않는다.
- 기존 `docs/store-listing-copy.md`의 공용 본문 대신 이 iOS 전용 초안을 사용. 잠금화면 Live Activity, Google Drive 백업, 모든 기능 무조건 무료·서버 전송 없음 등을 광고하지 않음.
- AI 연동의 기술 동작과 제공업체 이용 자격은 별개. 공식 안내는 open-source/locally hosted 흐름이며 paid/remotely hosted는 별도 문의 대상으로 기재. 앱의 배포 형태·가격을 대조해 출시 전 확인. 공식 안내: https://developers.openai.com/siwc/token-sharing-open-source
- App Privacy: AI가 다루는 Health/Fitness, User Content 및 인증 정보와 OpenAI의 보존/연계 방식 확인 필요. `store=false`나 기기 내 저장만으로 “수집 없음”을 자동 선택하지 않음. Apple 기준: https://developer.apple.com/app-store/app-privacy-details/
- iPhone 전용 최종 후보에서 한국어/영어 스크린샷 촬영. 기존 디자인 이미지·시뮬레이션된 AI 답변을 실제 AI 결과로 표시하지 않음. 실제 기록이 없는 화면도 있는 그대로 설명.
- 유료 기능·광고·구독 판매를 새로 추가하지 않음. 실제 심사 제출·공개는 별도 단계.
