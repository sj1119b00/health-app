/** 채팅 엔진·화면 테스트 공용 데이터(테스트에서만 import). 벤치는 3주째 60kg 정체, 스쿼트는 오르는 중. */
import { buildFactPack, type FactPackInput } from './factPack'
import type { Exercise, Routine, Session } from '../types'
import type { FactPack } from './types'
import type { ParseCtx } from './parse'

export const FIX_EXERCISES: Exercise[] = [
  { id: 1, name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, // i18n-ok: 테스트 데이터
  { id: 2, name: '스쿼트', muscle: '하체', equipment: 'freeweight', incrementKg: 5 }, // i18n-ok: 테스트 데이터
  { id: 3, name: '인클라인 덤벨 프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, // i18n-ok: 테스트 데이터
  { id: 4, name: '케이블 플라이', muscle: '가슴', equipment: 'machine', incrementKg: 2.5, isolation: true }, // i18n-ok: 테스트 데이터
  { id: 5, name: '바벨 로우', muscle: '등', equipment: 'freeweight', incrementKg: 2.5 }, // i18n-ok: 테스트 데이터
]
const bench = [50, 52.5, 55, 57.5, 60, 60, 60, 60]
const mondays = ['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']
const sets = (w: number, reps: number, n: number) => Array.from({ length: n }, () => ({ status: 'done' as const, weight: w, reps }))
export const FIX_SESSIONS: Session[] = mondays.map((d, i) => ({
  id: i + 1, routineId: 1, date: `${d}T19:00:00.000`, note: '',
  entries: [
    { exerciseId: 1, targetWeight: bench[i], targetReps: 8, targetSets: 4, sets: sets(bench[i], 8, i < 4 ? 4 : 3) },
    { exerciseId: 4, targetWeight: 15, targetReps: 12, targetSets: 3, sets: sets(15, 12, 3) },
    { exerciseId: 5, targetWeight: 50, targetReps: 8, targetSets: 4, sets: sets(50, 8, 4) },
    { exerciseId: 2, targetWeight: 80 + i * 5, targetReps: 5, targetSets: 3, sets: sets(80 + i * 5, 5, 3) },
  ],
}))
export const FIX_ROUTINES: Routine[] = [
  { id: 1, name: '상체 A', order: 0, exercises: [ // i18n-ok: 테스트 데이터
    { exerciseId: 1, targetWeight: 60, targetReps: 8, targetSets: 4, restSeconds: 90 },
    { exerciseId: 4, targetWeight: 15, targetReps: 12, targetSets: 3, restSeconds: 60 },
    { exerciseId: 5, targetWeight: 50, targetReps: 8, targetSets: 4, restSeconds: 90 },
  ] },
  { id: 2, name: '하체 A', order: 1, exercises: [{ exerciseId: 2, targetWeight: 115, targetReps: 5, targetSets: 3, restSeconds: 120 }] }, // i18n-ok: 테스트 데이터
]
export const FIX_NOW = new Date('2026-11-08T12:00:00')
export function fixturePack(over: Partial<FactPackInput> = {}): FactPack {
  return buildFactPack({
    sessions: FIX_SESSIONS, exercises: FIX_EXERCISES, routines: FIX_ROUTINES, settings: { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' },
    body: [{ id: 1, date: '2026-11-02T09:00:00.000', weightKg: 72 }], memory: [], summaries: [], trackers: [], entries: [],
    demoRoutineId: null, now: FIX_NOW, lang: 'ko', ...over,
  })
}
export const fixtureCtx = (over: Partial<ParseCtx> = {}): ParseCtx => ({ pack: fixturePack(), userTexts: ['요즘 운동이 안 느는 것 같아'], trackersFull: false, now: FIX_NOW.getTime(), ...over }) // i18n-ok: 테스트 데이터
