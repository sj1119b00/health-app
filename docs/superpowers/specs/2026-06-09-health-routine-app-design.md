# 헬스 루틴 앱 — 설계 문서

- **작성일**: 2026-06-09
- **목적**: 혼자 쓰는 간단한 헬스 기록 앱. 루틴을 정해두고, 운동 종류·무게·횟수·세트를 기록하며, 점진적 과부하를 위해 "다음번엔 이렇게 하자"를 자동 제안한다.
- **범위 원칙**: 간단함 우선. 요청되지 않은 기능은 넣지 않는다.

## 1. 전체 구조

- **React + Vite**로 만든 **PWA** (폰 홈화면 추가, 오프라인 동작)
- 데이터는 **IndexedDB**(Dexie 래퍼)에 폰 로컬 저장. 서버/계정 없음.
- **백업**: 설정 화면에서 전체 데이터를 JSON 파일로 내보내기/불러오기.
- 단일 사용자(본인) 전제. 멀티유저·동기화·로그인 없음.

## 2. 데이터 모델

Dexie 테이블 4개.

### Exercise (운동 종류)
| 필드 | 타입 | 설명 |
|---|---|---|
| id | number (auto) | PK |
| name | string | 예: "벤치프레스" |
| bodyPart | 'upper' \| 'lower' | 증가폭 기본값 결정용 (상체/하체) |
| incrementKg | number | 목표 달성 시 무게 증가폭. 기본: upper 2.5 / lower 5. 운동별 수정 가능 |

### Routine (루틴)
| 필드 | 타입 | 설명 |
|---|---|---|
| id | number (auto) | PK |
| name | string | 예: "상체", "하체", "가슴", "등", "다리" |
| order | number | 목록 정렬 순서 |
| exercises | RoutineExercise[] | 이 루틴의 운동 목록(순서대로) |

`RoutineExercise` (Routine에 임베드):
| 필드 | 타입 | 설명 |
|---|---|---|
| exerciseId | number | Exercise 참조 |
| targetWeight | number | 목표 무게(kg) |
| targetReps | number | 세트당 목표 횟수 |
| targetSets | number | 목표 세트 수 |
| restSeconds | number | 세트 간 휴식(초). 기본 90 |

> 주: `targetWeight/Reps/Sets`는 "현재 목표"의 기준값이다. 세션을 시작할 때 점진적 과부하 로직이 최근 기록을 보고 이 값을 갱신 제안하며, 사용자가 확정하면 루틴의 기준값이 갱신된다(섹션 5 참조).

### Session (기록)
| 필드 | 타입 | 설명 |
|---|---|---|
| id | number (auto) | PK |
| routineId | number | 어떤 루틴을 했는지 |
| date | string (ISO) | 수행 일시 |
| status | 'completed' \| 'partial' \| 'aborted' | 자동 계산(아래) |
| entries | SessionEntry[] | 운동별 실제 수행 기록 |
| note | string | 메모(선택) |

`SessionEntry`:
| 필드 | 타입 | 설명 |
|---|---|---|
| exerciseId | number | 운동 참조 |
| targetWeight / targetReps / targetSets | number | 이 세션 시작 시점의 목표(스냅샷) |
| sets | SetRecord[] | 세트별 실제값 |

`SetRecord`: `{ weight: number, reps: number, done: boolean }`

- **status 계산**: 모든 운동의 모든 세트가 `done && reps >= targetReps`면 `completed`. 하나도 안 했으면 `aborted`. 그 외 `partial`.
- "어디까지 했는지"는 각 운동의 `sets` 중 `done` 개수로 표현(예: 3세트 중 2세트).

### Settings (설정)
| 필드 | 타입 | 설명 |
|---|---|---|
| id | number | 단일 레코드(=1) |
| defaultIncrementUpper | number | 기본 2.5 |
| defaultIncrementLower | number | 기본 5 |
| defaultRestSeconds | number | 기본 90 |

## 3. 화면

1. **홈 / 루틴 목록**
   - 만들어둔 루틴 카드 목록(상체·하체·가슴·등·다리), 각 카드에 [시작] 버튼
   - [+ 루틴 만들기], [기록 보기], [설정] 진입
2. **루틴 편집**
   - 루틴 이름 편집
   - 운동 추가/삭제/순서 변경(드래그 or 위/아래 버튼)
   - 각 운동의 목표 무게·횟수·세트수·휴식초 설정
   - 운동은 Exercise 목록에서 선택하거나 새로 생성
3. **운동 중(세션)**
   - 진입 시 점진적 과부하 제안이 미리 채워진 목표 확인 화면 → [운동 시작]
   - 운동 시작 후 운동들이 **체크리스트**로 표시
   - 각 운동: 세트별 행 `[무게] [횟수] [✓]`
     - 세트 **✓ 체크 시 휴식 타이머 자동 시작**(restSeconds 카운트다운, 종료 시 소리 + 진동)
     - 목표와 다르면 그 자리에서 무게/횟수 수정 입력
   - [운동 종료] → Session 저장 + status 계산 + 다음 목표 제안 갱신
4. **기록**
   - 루틴별 세션 히스토리(최신순)
   - 운동별 무게 변화 추이(간단한 라인 또는 숫자 목록)
5. **설정 / 백업**
   - JSON 내보내기(다운로드) / 불러오기(파일 선택 → 덮어쓰기 확인)
   - 기본 증가폭(상체/하체), 기본 휴식시간 수정

## 4. 휴식 타이머

- 세트 ✓ 시 자동 시작. 운동별 `restSeconds`로 카운트다운.
- 종료 시 알림음 + 진동(Vibration API; 미지원 기기는 소리만).
- 타이머 표시 중 다음 세트 진행 가능(타이머는 백그라운드 카운트). 수동 리셋/스킵 버튼 제공.

## 5. 점진적 과부하 로직 (핵심)

루틴을 **시작할 때**, 그 루틴의 **가장 최근 Session**(같은 routineId, 가장 최근 date)을 기준으로 운동별 다음 목표를 자동 제안한다.

운동별 규칙(`RoutineExercise` 단위):
- 최근 세션에서 **목표 세트 수만큼 `done`이고 각 세트 `reps >= targetReps`** (= 완전 달성)
  → 다음 `targetWeight = 이전 targetWeight + incrementKg`, 횟수·세트 유지
- **미달성**(세트 부족 또는 횟수 부족)
  → `targetWeight` 유지(같은 무게로 못 채운 횟수 마저 채우기)
- 최근 세션이 없으면(첫 수행) → 루틴에 설정된 기준값 그대로

제안은 시작 화면에 **"지난번: 60kg 10/10/8 → 제안: 60kg 유지"** 식으로 표시되고, 사용자가 **언제든 손으로 수정** 가능. 확정 시 해당 값이 이 세션의 목표 스냅샷이자 루틴의 갱신된 기준값이 된다.

- 요일 강제 없음 — 마지막 수행 기록만 기준으로 비교(루틴을 고르는 방식, 주간 분할 아님).

## 6. 로직 단위(테스트 대상)

핵심 순수 함수는 UI와 분리해 단독 테스트한다.
- `computeSessionStatus(entries)` → 'completed' | 'partial' | 'aborted'
- `suggestNextTargets(routine, lastSession, settings)` → 운동별 제안 목표
- `exportData()` / `importData(json)` → 백업 직렬화/역직렬화

## 7. 비범위 (지금 안 함)

- 클라우드 동기화/로그인/멀티유저
- 요일제 주간 스케줄 강제
- 운동 라이브러리·영상·칼로리·바디 측정
- 통계 대시보드(추이 그래프는 최소한만)

## 8. 향후 확장 여지 (B 스택을 고른 이유)

- 추이 그래프 고도화, 1RM 추정, 루틴 템플릿 공유, 클라우드 백업 등은 컴포넌트 추가로 확장 가능.
