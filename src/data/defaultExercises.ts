import type { Exercise, Equipment, Muscle } from '../types'
import { incrementForMuscle } from '../types'

// [이름, 부위, 장비, 고립운동 여부(compound=false / isolation=true)]
type Seed = [name: string, muscle: Muscle, equipment: Equipment, isolation: boolean]

// 부위별 대표 운동 카탈로그. 첫 실행 시 DB에 시드되고, 이후 늘어나면 이름 기준으로 빠진 것만 추가된다.
const SEEDS: Seed[] = [
  // 가슴
  ['벤치프레스', '가슴', 'freeweight', false],
  ['인클라인 벤치프레스', '가슴', 'freeweight', false],
  ['디클라인 벤치프레스', '가슴', 'freeweight', false],
  ['덤벨 벤치프레스', '가슴', 'freeweight', false],
  ['인클라인 덤벨 프레스', '가슴', 'freeweight', false],
  ['디클라인 덤벨 프레스', '가슴', 'freeweight', false],
  ['스미스머신 벤치프레스', '가슴', 'machine', false],
  ['체스트 프레스 머신', '가슴', 'machine', false],
  ['덤벨 플라이', '가슴', 'freeweight', true],
  ['인클라인 덤벨 플라이', '가슴', 'freeweight', true],
  ['펙덱 플라이', '가슴', 'machine', true],
  ['케이블 크로스오버', '가슴', 'machine', true],
  ['로우 케이블 플라이', '가슴', 'machine', true],
  ['딥스', '가슴', 'bodyweight', false],
  ['푸쉬업', '가슴', 'bodyweight', false],

  // 등
  ['데드리프트', '등', 'freeweight', false],
  ['바벨 로우', '등', 'freeweight', false],
  ['펜들레이 로우', '등', 'freeweight', false],
  ['덤벨 로우', '등', 'freeweight', false],
  ['스미스머신 로우', '등', 'machine', false],
  ['티바 로우', '등', 'machine', false],
  ['랫풀다운', '등', 'machine', false],
  ['와이드 그립 랫풀다운', '등', 'machine', false],
  ['클로즈그립 랫풀다운', '등', 'machine', false],
  ['시티드 케이블 로우', '등', 'machine', false],
  ['머신 로우', '등', 'machine', false],
  ['케이블 풀오버', '등', 'machine', true],
  ['바벨 슈러그', '등', 'freeweight', true],
  ['덤벨 슈러그', '등', 'freeweight', true],
  ['백 익스텐션', '등', 'bodyweight', true],
  ['풀업', '등', 'bodyweight', false],
  ['친업', '등', 'bodyweight', false],

  // 어깨
  ['오버헤드 프레스(바벨)', '어깨', 'freeweight', false],
  ['밀리터리 프레스', '어깨', 'freeweight', false],
  ['덤벨 숄더 프레스', '어깨', 'freeweight', false],
  ['아놀드 프레스', '어깨', 'freeweight', false],
  ['스미스머신 숄더 프레스', '어깨', 'machine', false],
  ['숄더 프레스 머신', '어깨', 'machine', false],
  ['사이드 레터럴 레이즈', '어깨', 'freeweight', true],
  ['케이블 레터럴 레이즈', '어깨', 'machine', true],
  ['머신 레터럴 레이즈', '어깨', 'machine', true],
  ['프론트 레이즈', '어깨', 'freeweight', true],
  ['벤트오버 리어 델트 레이즈', '어깨', 'freeweight', true],
  ['리어 델트 펙덱', '어깨', 'machine', true],
  ['페이스풀', '어깨', 'machine', true],
  ['업라이트 로우', '어깨', 'freeweight', false],

  // 이두
  ['바벨 컬', '이두', 'freeweight', true],
  ['EZ바 컬', '이두', 'freeweight', true],
  ['덤벨 컬', '이두', 'freeweight', true],
  ['해머 컬', '이두', 'freeweight', true],
  ['인클라인 덤벨 컬', '이두', 'freeweight', true],
  ['프리처 컬', '이두', 'freeweight', true],
  ['스파이더 컬', '이두', 'freeweight', true],
  ['컨센트레이션 컬', '이두', 'freeweight', true],
  ['케이블 컬', '이두', 'machine', true],
  ['머신 컬', '이두', 'machine', true],

  // 삼두
  ['클로즈그립 벤치프레스', '삼두', 'freeweight', false],
  ['라잉 트라이셉스 익스텐션', '삼두', 'freeweight', true],
  ['EZ바 스컬크러셔', '삼두', 'freeweight', true],
  ['오버헤드 덤벨 익스텐션', '삼두', 'freeweight', true],
  ['트라이셉스 킥백', '삼두', 'freeweight', true],
  ['케이블 푸쉬다운', '삼두', 'machine', true],
  ['로프 푸쉬다운', '삼두', 'machine', true],
  ['오버헤드 케이블 익스텐션', '삼두', 'machine', true],
  ['딥 머신', '삼두', 'machine', false],
  ['벤치 딥스', '삼두', 'bodyweight', false],

  // 하체
  ['백스쿼트', '하체', 'freeweight', false],
  ['프론트 스쿼트', '하체', 'freeweight', false],
  ['고블릿 스쿼트', '하체', 'freeweight', false],
  ['스미스머신 스쿼트', '하체', 'machine', false],
  ['루마니안 데드리프트', '하체', 'freeweight', false],
  ['런지', '하체', 'freeweight', false],
  ['워킹 런지', '하체', 'freeweight', false],
  ['불가리안 스플릿 스쿼트', '하체', 'freeweight', false],
  ['힙 쓰러스트', '하체', 'freeweight', false],
  ['레그 프레스', '하체', 'machine', false],
  ['핵 스쿼트', '하체', 'machine', false],
  ['레그 익스텐션', '하체', 'machine', true],
  ['레그 컬', '하체', 'machine', true],
  ['카프 레이즈', '하체', 'machine', true],
  ['시티드 카프 레이즈', '하체', 'machine', true],
]

export const DEFAULT_EXERCISES: Omit<Exercise, 'id'>[] = SEEDS.map(([name, muscle, equipment, isolation]) => ({
  name,
  muscle,
  equipment,
  isolation,
  incrementKg: equipment === 'bodyweight' ? 0 : incrementForMuscle(muscle),
}))
