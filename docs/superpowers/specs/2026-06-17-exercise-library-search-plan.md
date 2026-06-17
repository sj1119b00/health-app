# 운동 도감 + 검색 선택 UX — 구현 계획 (plan-eng-review)

작성일: 2026-06-17
관련 메모리: `exercise-library-feature`, `competitor-research-planfit-flik`, `exercise-media-license-*`
선행 관계: **이 기능이 토대.** 이후 [증량 isolation 픽스] → [주간 볼륨 코치] 순. (둘 다 이 카탈로그/태깅 위에서 가능)

## 배경 / 왜 이게 먼저
사용자 불만의 뿌리: (1) 사레레 1.5kg 같은 이상한 증량 → isolation 구분 필요, (2) 운동 목록이 62개뿐 + "장비→부위→종목" 단계식 선택이 답답. isolation 태깅도 결국 전체 카탈로그가 갖춰져야 하므로 **카탈로그 + 선택 UX가 선행**.

## 결정된 것
- **데이터 출처**: `free-exercise-db`(GitHub, 정적 JSON, Unlicense/공개도메인, ~800개). 런타임 API·로그인 **없음** — 빌드 시 1회 변환해 앱에 정적 번들. 플랜핏은 **참고용**(한글 이름·한국 헬스장 상용 subset 기준)이며 긁지 않음. 운동 *이름/목록*은 사실 정보라 무방. 미디어(움짤/이미지/설명)는 별건(`exercise-media-license`)이며 **이번 범위 아님**.
- **isolation 태깅 공짜**: free-exercise-db에 `mechanic: compound | isolation` 필드 존재 → 그대로 매핑.
- **선택 UX**: 검색바 + 부위 필터 칩(6개). 단계식 픽커 대체.

## 데이터 모델 변경
- `Exercise.isolation?: boolean` 추가 (free-exercise-db `mechanic`에서). 증량 픽스가 이 필드를 쓸 예정(이번엔 필드만 채우고 증량폭 로직은 다음 단계).
- 매핑 테이블 2개(빌드 시 변환에 사용):
  - 부위: free-exercise-db `primaryMuscles`(chest, lats, biceps, triceps, shoulders, quads, hamstrings, glutes, calves...) → 앱 6부위(가슴/등/어깨/이두/삼두/하체). glutes·quads·hamstrings·calves → 하체. **6부위로 못 가는 것(복근·전완 등)은 import 제외**, 제외 수를 로그로 남김(조용한 누락 금지).
  - 장비: free-exercise-db `equipment`(barbell, dumbbell, cable, machine, body only, kettlebell...) → 앱 3종(freeweight/machine/bodyweight). 매핑표로 명시.
- **한글 이름**: 모든 import 운동은 한글 이름 보유해야 함. 영어 잔존 시 빌드 검증 테스트 실패.

## 빌드 변환 파이프라인 (재현 가능)
1. `scripts/build-exercises.ts`(신규): free-exercise-db JSON 입력 → 부위/장비 매핑 + 한글 이름 매핑 + isolation 세팅 → `src/data/exercises.generated.ts`(또는 .json) 출력.
2. 한글 이름 매핑은 큐레이션 파일(`scripts/exercise-name-map.ko.json`)로 분리. 플랜핏 참고해 채움.
3. 생성물은 커밋(런타임에 스크립트 안 돎). 정적 시드.

## 시드 / 마이그레이션 (기존 사용자 데이터 보호)
- 현재 첫 실행 시 `DEFAULT_EXERCISES` 시드(`defaultExercises.ts` → repo). 기존 사용자는 이미 62개 보유.
- **머지 전략 (이름 기준)**: 재시드 시 (a) 이름 중복은 추가 안 함, (b) 사용자가 만든 운동 보존, (c) 새 운동만 추가. 기존 62개와 이름 겹치면 새 메타데이터(isolation)만 보강할지 결정 → 보강하되 사용자 커스텀 incrementKg는 건드리지 않음.
- ⚠ 이건 사용자 실데이터에 닿음 → **REGRESSION 테스트 필수**.

## 선택 UX (RoutineEdit + Session/Workout)
- 단계식 픽커 → **검색 입력 + 부위 칩 6개**. 매치되는 운동을 평면 스크롤 리스트로, 탭하면 담김.
- 검색은 v1에서 **부분 문자열 매치**(한글 초성 검색은 범위 외, 한계 명시).
- 기존 `catalog`(listExercises) · `addExerciseRow` · 중복 방지(`addedIds`) 재사용. swap/변경 로직도 새 UI에 맞춰 정리.

## 이미 있는 것 (재사용)
- `defaultExercises.ts` 시드 메커니즘 — 교체 아니라 **확장**.
- `repo`의 `listExercises`/`addExercise`.
- RoutineEdit의 `catalog`·`addExerciseRow`·`addedIds` — UI만 교체, 로직 재사용.
- `incrementForMuscle` — 다음 단계(증량 픽스)에서 `incrementForExercise(isolation)`로. 이번엔 그대로 둠.

## NOT in scope (의도적 보류)
- 시연 움짤/이미지 탭 — 미디어 라이선스 별건(`exercise-media-license`). 별도 기능.
- 하단 탭바 — 움짤 탭과 함께 도입.
- 증량 isolation 폭 수정 + 반올림(플레이트 단위) 픽스 + 증량 이유 투명화 — **이 카탈로그 다음 단계**.
- 주간 볼륨 코치 — 그 다음.
- 한글 초성 검색.

## 테스트 커버리지

```
[+] scripts/build-exercises.ts (빌드 변환)
  ├── 부위 매핑       [GAP] glutes/quads/hams/calves → 하체, chest→가슴 등 / 미매핑 제외 카운트
  ├── 장비 매핑       [GAP] barbell·dumbbell·cable→? / body only→bodyweight
  ├── isolation 세팅  [GAP] mechanic=isolation → true, compound → false
  └── 한글 이름 검증  [GAP] 모든 출력에 한글 이름 존재(영어 잔존 0)

[+] src/data 시드 머지
  ├── 중복 방지       [GAP][REGRESSION] 기존 62개와 이름 겹치면 추가 안 함
  ├── 사용자운동 보존 [GAP][REGRESSION] 커스텀 운동·커스텀 incrementKg 유지
  └── bodyweight inc  [★ 기존 테스트 유지] incrementKg=0

[+] 선택 UX (RoutineEdit/Session)
  ├── 검색 필터       [GAP] 부분 문자열 매치
  ├── 부위 칩 필터     [GAP] 칩 선택 시 해당 부위만 / 검색과 AND 결합
  └── 담기            [★★ 일부 존재] addExerciseRow 중복 방지

COVERAGE 목표: 빌드 변환 4/4, 시드 머지 3/3(2 regression), UX 3/3
```

## 실패 모드
- 재시드 중복 → 목록 부풀음. 대응: 이름 기준 머지 + 테스트.
- 한글 매핑 누락 → 영어 이름 노출. 대응: 빌드 검증 테스트가 막음.
- 6부위 밖 운동 조용히 누락. 대응: 누락 수 로그.
- 한글 초성 검색 기대("ㅂㅊㅍ"→벤치프레스) 불충족. 대응: v1 부분문자열만, 한계 명시(조용한 실패 아님).

## 구현 순서 (병렬화)
- Lane A: 빌드 파이프라인 + 데이터 변환/시드 (data/, scripts/) — 선행
- Lane B: 선택 UX (screens/RoutineEdit, screens/Session) — A의 새 카탈로그에 의존하지만 UI는 기존 catalog 형태로 먼저 작업 가능 → 부분 병렬, 머지 시 통합
- 순서: A 먼저(또는 A의 타입/시드 확정 후) → B. 같은 screens/ 공유 없으면 병렬.

## 검증 기준
- free-exercise-db에서 수백 개가 한글 이름 + 6부위 + 장비 + isolation 태그로 시드됨.
- 기존 사용자(본인) 데이터: 기존 운동·기록 손실 0, 중복 0.
- 검색 "벤치" 입력 시 벤치 계열만, 부위 칩 "어깨"로 사레레·OHP 등 노출.
