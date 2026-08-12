import type { ImportExercise, ImportRoutine } from '../logic/routineImport'
import type { Equipment, Muscle } from '../types'

export interface RecommendedRoutine {
  bodybuilder: string
  bodybuilderEn: string
  tagline: string
  taglineEn: string
  /** en 루틴 이름(사용자 소유 라벨). 적용 시 getLang()==='en'이면 routine.name 대신 이걸 쓴다 — 운동 이름은 항상 캐논(ko) 유지. */
  routineNameEn: string
  routine: ImportRoutine
}

// [운동명(기본 카탈로그와 동일해야 함 — 테스트로 검증), 부위, 장비, 횟수, 세트]
type Row = [name: string, muscle: Muscle, equipment: Equipment, reps: number, sets: number]

// 무게는 전부 0: 추가 후 사용자가 자기 수준에 맞게 입력한다.
function routine(name: string, rows: Row[]): ImportRoutine {
  return {
    name,
    exercises: rows.map(([n, muscle, equipment, reps, sets]): ImportExercise => ({
      name: n, muscle, equipment, weight: 0, reps, sets,
    })),
  }
}

/** 유명 보디빌더들의 대표 루틴(각자 가장 유명한 분할의 하루치). */
export const RECOMMENDED_ROUTINES: RecommendedRoutine[] = [
  {
    bodybuilder: '아놀드 슈워제네거',
    bodybuilderEn: 'Arnold Schwarzenegger',
    tagline: '미스터 올림피아 7회 · 보디빌딩 황금기의 아이콘',
    taglineEn: "7× Mr. Olympia · Icon of bodybuilding's golden era",
    routineNameEn: 'Arnold · Chest/Back',
    routine: routine('아놀드 · 가슴/등', [
      ['벤치프레스', '가슴', 'freeweight', 10, 5],
      ['인클라인 벤치프레스', '가슴', 'freeweight', 10, 4],
      ['덤벨 플라이', '가슴', 'freeweight', 10, 4],
      ['딥스', '가슴', 'bodyweight', 12, 4],
      ['풀업', '등', 'bodyweight', 10, 4],
      ['바벨 로우', '등', 'freeweight', 10, 4],
    ]),
  },
  {
    bodybuilder: '로니 콜먼',
    bodybuilderEn: 'Ronnie Coleman',
    tagline: '미스터 올림피아 8회 · 역대 최강의 매스',
    taglineEn: '8× Mr. Olympia · The most massive physique ever',
    routineNameEn: 'Ronnie Coleman · Back',
    routine: routine('로니 콜먼 · 등', [
      ['데드리프트', '등', 'freeweight', 6, 4],
      ['바벨 로우', '등', 'freeweight', 10, 4],
      ['티바 로우', '등', 'machine', 10, 4],
      ['랫풀다운', '등', 'machine', 12, 4],
      ['시티드 케이블 로우', '등', 'machine', 12, 3],
    ]),
  },
  {
    bodybuilder: '톰 플라츠',
    bodybuilderEn: 'Tom Platz',
    tagline: '역사상 최고의 하체 · 스쿼트의 전설',
    taglineEn: 'Greatest legs in history · Legend of the squat',
    routineNameEn: 'Tom Platz · Legs',
    routine: routine('톰 플라츠 · 하체', [
      ['백스쿼트', '하체', 'freeweight', 10, 8],
      ['핵 스쿼트', '하체', 'machine', 10, 4],
      ['레그 익스텐션', '하체', 'machine', 15, 4],
      ['레그 컬', '하체', 'machine', 12, 4],
      ['카프 레이즈', '하체', 'machine', 20, 4],
    ]),
  },
  {
    bodybuilder: '도리안 예이츠',
    bodybuilderEn: 'Dorian Yates',
    tagline: '미스터 올림피아 6회 · 고강도 저볼륨(HIT)의 대가',
    taglineEn: '6× Mr. Olympia · Master of High-Intensity Training (HIT)',
    routineNameEn: 'Dorian Yates · Shoulders/Triceps',
    routine: routine('도리안 예이츠 · 어깨/삼두', [
      ['숄더 프레스 머신', '어깨', 'machine', 8, 3],
      ['사이드 레터럴 레이즈', '어깨', 'freeweight', 10, 3],
      ['벤트오버 리어 델트 레이즈', '어깨', 'freeweight', 10, 3],
      ['케이블 푸쉬다운', '삼두', 'machine', 10, 3],
      ['라잉 트라이셉스 익스텐션', '삼두', 'freeweight', 8, 3],
    ]),
  },
  {
    bodybuilder: '제이 커틀러',
    bodybuilderEn: 'Jay Cutler',
    tagline: '미스터 올림피아 4회 · 압도적인 성실함',
    taglineEn: '4× Mr. Olympia · Unmatched work ethic',
    routineNameEn: 'Jay Cutler · Chest',
    routine: routine('제이 커틀러 · 가슴', [
      ['인클라인 벤치프레스', '가슴', 'freeweight', 10, 4],
      ['덤벨 벤치프레스', '가슴', 'freeweight', 10, 4],
      ['체스트 프레스 머신', '가슴', 'machine', 10, 3],
      ['케이블 크로스오버', '가슴', 'machine', 12, 3],
      ['펙덱 플라이', '가슴', 'machine', 12, 3],
    ]),
  },
  {
    bodybuilder: '필 히스',
    bodybuilderEn: 'Phil Heath',
    tagline: '미스터 올림피아 7회 · "더 기프트"',
    taglineEn: '7× Mr. Olympia · "The Gift"',
    routineNameEn: 'Phil Heath · Arms',
    routine: routine('필 히스 · 팔', [
      ['바벨 컬', '이두', 'freeweight', 10, 4],
      ['인클라인 덤벨 컬', '이두', 'freeweight', 12, 3],
      ['해머 컬', '이두', 'freeweight', 12, 3],
      ['클로즈그립 벤치프레스', '삼두', 'freeweight', 10, 4],
      ['케이블 푸쉬다운', '삼두', 'machine', 12, 3],
      ['오버헤드 덤벨 익스텐션', '삼두', 'freeweight', 12, 3],
    ]),
  },
  {
    bodybuilder: '크리스 범스테드',
    bodybuilderEn: 'Chris Bumstead',
    tagline: '클래식 피지크 올림피아 6회 · 현시대의 아이콘',
    taglineEn: '6× Classic Physique Olympia · Icon of this era',
    routineNameEn: 'Chris Bumstead · Back',
    routine: routine('크리스 범스테드 · 등', [
      ['풀업', '등', 'bodyweight', 10, 3],
      ['티바 로우', '등', 'machine', 10, 4],
      ['랫풀다운', '등', 'machine', 12, 4],
      ['시티드 케이블 로우', '등', 'machine', 12, 3],
      ['데드리프트', '등', 'freeweight', 8, 3],
    ]),
  },
  {
    bodybuilder: '프랭크 제인',
    bodybuilderEn: 'Frank Zane',
    tagline: '미스터 올림피아 3회 · 미학적인 몸의 교과서',
    taglineEn: '3× Mr. Olympia · The textbook of aesthetics',
    routineNameEn: 'Frank Zane · Back/Biceps',
    routine: routine('프랭크 제인 · 등/이두', [
      ['데드리프트', '등', 'freeweight', 10, 3],
      ['티바 로우', '등', 'machine', 10, 3],
      ['랫풀다운', '등', 'machine', 10, 3],
      ['바벨 컬', '이두', 'freeweight', 10, 3],
      ['컨센트레이션 컬', '이두', 'freeweight', 12, 3],
    ]),
  },
  {
    bodybuilder: '리 헤이니',
    bodybuilderEn: 'Lee Haney',
    tagline: '미스터 올림피아 8회 · "자극하되, 파괴하지 마라"',
    taglineEn: "8× Mr. Olympia · \"Stimulate, don't annihilate\"",
    routineNameEn: 'Lee Haney · Shoulders',
    routine: routine('리 헤이니 · 어깨', [
      ['덤벨 숄더 프레스', '어깨', 'freeweight', 10, 4],
      ['밀리터리 프레스', '어깨', 'freeweight', 8, 4],
      ['사이드 레터럴 레이즈', '어깨', 'freeweight', 12, 4],
      ['프론트 레이즈', '어깨', 'freeweight', 12, 3],
      ['업라이트 로우', '어깨', 'freeweight', 10, 3],
    ]),
  },
  {
    bodybuilder: '빅 라미',
    bodybuilderEn: 'Big Ramy',
    tagline: '미스터 올림피아 2회 · 이집트의 매스 몬스터',
    taglineEn: "2× Mr. Olympia · Egypt's Mass Monster",
    routineNameEn: 'Big Ramy · Chest/Shoulders',
    routine: routine('빅 라미 · 가슴/어깨', [
      ['체스트 프레스 머신', '가슴', 'machine', 12, 4],
      ['인클라인 덤벨 프레스', '가슴', 'freeweight', 10, 4],
      ['펙덱 플라이', '가슴', 'machine', 15, 3],
      ['숄더 프레스 머신', '어깨', 'machine', 12, 4],
      ['사이드 레터럴 레이즈', '어깨', 'freeweight', 15, 4],
    ]),
  },
  {
    bodybuilder: '박재훈',
    bodybuilderEn: 'Jaehoon Park',
    tagline: 'IFBB 프로 · 2023 텍사스 프로 우승 · 한국 하체의 상징',
    taglineEn: "IFBB Pro · 2023 Texas Pro champion · Korea's icon of leg day",
    routineNameEn: 'Jaehoon Park · Legs',
    routine: routine('박재훈 · 하체', [
      ['백스쿼트', '하체', 'freeweight', 8, 5],
      ['핵 스쿼트', '하체', 'machine', 10, 4],
      ['레그 프레스', '하체', 'machine', 12, 4],
      ['레그 익스텐션', '하체', 'machine', 15, 4],
      ['루마니안 데드리프트', '하체', 'freeweight', 10, 4],
      ['레그 컬', '하체', 'machine', 12, 4],
    ]),
  },
]
