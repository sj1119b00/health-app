# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(React+Vite PWA, Capacitor로 Android·iOS 네이티브 패키징. 화면 디자인 언어는 플랫폼 공통.)

## Users

루틴대로 꾸준히 운동하는 사람("루틴러"). 헬스장에서 세트 사이에 폰 한 손으로 무게·횟수를 기록한다. 주 사용 기기 중 하나는 아이폰(iOS PWA 제약 고려).

## Product Purpose

GritSet은 무료·무광고 완전 기록앱이다. 운동 기록을 빠르고 확실하게 남기고, 쌓인 기록을 보기 좋게 돌려준다. 성공 = 기록이 한 번도 유실되지 않고, 다음 운동에 필요한 정보가 알맞은 순간 먼저 보이는 것.

## Positioning

서버·로그인 없이 기기에 저장되는 로컬 우선 앱이면서 기록 유실 방지와 간편한 데이터 이동(백업·복원·가져오기)을 조용히 잘한다. 광고·구독 압박이 없다.

## Operating Context

- 운동 중: 세트 사이 짧은 시간, 땀 묻은 손, 한 손 조작. 휴식 타이머와 함께 쓴다.
- 운동 전: 루틴을 고르고 시작 제안(무게·횟수)을 볼지 정한다.
- 운동 후/쉬는 날: 홈·기록·통계에서 추이와 그릿 지수를 본다.

## Capabilities and Constraints

- 기능: 루틴·자유 운동 기록, 자동 저장, 휴식 타이머, 기록 달력·운동별 추이·부위별 통계, 체성분, 그릿 지수(연속제), v2 무게 제안 엔진, 운동 도감, 사진→AI→JSON 루틴 가져오기, 백업(폰·드라이브).
- 제약: 서버 없음(로컬 IndexedDB). ko/en 이중 언어(i18n 키). 시스템 confirm/alert 금지 — `appConfirm/appAlert` 시트. 다크 테마 없음.
- 진행 중: AI 개인화(홈 구성·시작 추천·루틴 변경) — 스펙 `docs/superpowers/specs/2026-11-04-ai-personalization-ux-design.md`. AI 백엔드 방식은 미정.

## Brand Commitments

- 이름 GritSet(구 FitMate). 공개 문구에 경쟁 앱 실명·비교 금지.
- 기존 디자인 시스템(`src/index.css` 토큰, Pretendard/Archivo)이 기준.

## Evidence on Hand

- 화면 캡처: `docs/store-assets/screenshots/`(ko), 영문 스크린샷 7장.
- 데모 데이터 생성기: `docs/store-assets/gen-demo.mjs`, `gen-demo-en.mjs`.
- 실제 사용자 후기·수치는 없음 — 만들어 넣지 않는다.

## Product Principles

1. 기록이 먼저다. 어떤 기능도 기록·시작을 막지 않는다.
2. 앱이 알맞은 순간 먼저 보여주고, 바꾸는 건 사용자가 한다.
3. AI는 정해진 틀 안에서 고르고 배치만 한다 — 화면 구조를 바꾸거나 말을 걸지 않는다.
4. 조용히 잘한다 — 강점을 티 내지 않는다.

## Accessibility & Inclusion

WCAG AA 대비(토큰에 계측값 기록), `prefers-reduced-motion` 존중, 한 손 조작 터치 타깃.
