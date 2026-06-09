import type { Exercise, Equipment, Muscle } from '../types'
import { incrementForMuscle } from '../types'

type Seed = [name: string, muscle: Muscle, equipment: Equipment]

// 부위별 대표 운동 카탈로그. 첫 실행 시 DB에 자동 시드된다.
const SEEDS: Seed[] = [
  // 가슴
  ['벤치프레스', '가슴', 'freeweight'],
  ['인클라인 벤치프레스', '가슴', 'freeweight'],
  ['디클라인 벤치프레스', '가슴', 'freeweight'],
  ['덤벨 벤치프레스', '가슴', 'freeweight'],
  ['인클라인 덤벨 프레스', '가슴', 'freeweight'],
  ['덤벨 플라이', '가슴', 'freeweight'],
  ['체스트 프레스 머신', '가슴', 'machine'],
  ['펙덱 플라이', '가슴', 'machine'],
  ['케이블 크로스오버', '가슴', 'machine'],
  ['딥스', '가슴', 'bodyweight'],
  ['푸쉬업', '가슴', 'bodyweight'],

  // 등
  ['데드리프트', '등', 'freeweight'],
  ['바벨 로우', '등', 'freeweight'],
  ['펜들레이 로우', '등', 'freeweight'],
  ['덤벨 로우', '등', 'freeweight'],
  ['티바 로우', '등', 'machine'],
  ['랫풀다운', '등', 'machine'],
  ['시티드 케이블 로우', '등', 'machine'],
  ['머신 로우', '등', 'machine'],
  ['풀업', '등', 'bodyweight'],
  ['친업', '등', 'bodyweight'],

  // 어깨
  ['오버헤드 프레스(바벨)', '어깨', 'freeweight'],
  ['밀리터리 프레스', '어깨', 'freeweight'],
  ['덤벨 숄더 프레스', '어깨', 'freeweight'],
  ['아놀드 프레스', '어깨', 'freeweight'],
  ['사이드 레터럴 레이즈', '어깨', 'freeweight'],
  ['프론트 레이즈', '어깨', 'freeweight'],
  ['벤트오버 리어 델트 레이즈', '어깨', 'freeweight'],
  ['업라이트 로우', '어깨', 'freeweight'],
  ['숄더 프레스 머신', '어깨', 'machine'],
  ['페이스풀', '어깨', 'machine'],
  ['리어 델트 펙덱', '어깨', 'machine'],

  // 이두
  ['바벨 컬', '이두', 'freeweight'],
  ['덤벨 컬', '이두', 'freeweight'],
  ['해머 컬', '이두', 'freeweight'],
  ['인클라인 덤벨 컬', '이두', 'freeweight'],
  ['프리처 컬', '이두', 'freeweight'],
  ['컨센트레이션 컬', '이두', 'freeweight'],
  ['케이블 컬', '이두', 'machine'],

  // 삼두
  ['클로즈그립 벤치프레스', '삼두', 'freeweight'],
  ['라잉 트라이셉스 익스텐션', '삼두', 'freeweight'],
  ['오버헤드 덤벨 익스텐션', '삼두', 'freeweight'],
  ['트라이셉스 킥백', '삼두', 'freeweight'],
  ['케이블 푸쉬다운', '삼두', 'machine'],
  ['딥 머신', '삼두', 'machine'],
  ['벤치 딥스', '삼두', 'bodyweight'],

  // 하체
  ['백스쿼트', '하체', 'freeweight'],
  ['프론트 스쿼트', '하체', 'freeweight'],
  ['루마니안 데드리프트', '하체', 'freeweight'],
  ['런지', '하체', 'freeweight'],
  ['불가리안 스플릿 스쿼트', '하체', 'freeweight'],
  ['힙 쓰러스트', '하체', 'freeweight'],
  ['레그 프레스', '하체', 'machine'],
  ['레그 익스텐션', '하체', 'machine'],
  ['레그 컬', '하체', 'machine'],
  ['핵 스쿼트', '하체', 'machine'],
  ['카프 레이즈', '하체', 'machine'],
]

export const DEFAULT_EXERCISES: Omit<Exercise, 'id'>[] = SEEDS.map(([name, muscle, equipment]) => ({
  name,
  muscle,
  equipment,
  incrementKg: equipment === 'bodyweight' ? 0 : incrementForMuscle(muscle),
}))
