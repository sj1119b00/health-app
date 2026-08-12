import { beforeEach, describe, it, expect } from 'vitest'
import {
  dowKr, monthDayLabel, shortMonthDay, sessionTitle, sessionSummary,
  periodCutoff, filterByPeriod, periodLabel,
  topWeightOf, buildExerciseGroups, lineChartGeometry,
  buildPartGroups, buildBodySeries, bodyChartGeometry,
} from './historyView'
import { FREE_ROUTINE_ID, type Session, type Routine, type Exercise, type SetRecord, type BodyMetric } from '../types'

const ex: Exercise[] = [
  { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 },
  { id: 2, name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 },
]
const routines: Routine[] = [{ id: 7, name: '가슴의 날', order: 0, exercises: [] }]

function sess(p: Partial<Session>): Session {
  return { routineId: FREE_ROUTINE_ID, date: '2026-06-16T09:00:00', entries: [], note: '', ...p }
}

describe('date helpers', () => {
  it('dowKr/monthDayLabel/shortMonthDay', () => {
    expect(dowKr('2026-06-16')).toBe('화')
    expect(monthDayLabel('2026-06-16')).toBe('6월 16일')
    expect(shortMonthDay('2026-06-16')).toBe('6/16')
  })
})

describe('sessionTitle', () => {
  it('루틴 있으면 루틴명', () => {
    expect(sessionTitle(sess({ routineId: 7 }), routines, ex)).toBe('가슴의 날')
  })
  it('자유운동 1개면 운동 이름만', () => {
    const s = sess({ entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] }] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스')
  })
  it('자유운동 여러개면 "첫운동 외 N건"', () => {
    const s = sess({ entries: [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] },
      { exerciseId: 2, targetWeight: 90, targetReps: 8, targetSets: 4, sets: [] },
    ] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스 외 1건')
  })
  it('삭제된 루틴은 첫운동 외 N건으로', () => {
    const s = sess({ routineId: 999, entries: [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] },
      { exerciseId: 2, targetWeight: 90, targetReps: 8, targetSets: 4, sets: [] },
    ] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스 외 1건')
  })
})

describe('sessionSummary', () => {
  it('건너뛴 세트 제외, 드롭은 합산', () => {
    const s = sess({ entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [
      { status: 'done', weight: 60, reps: 10 },
      { status: 'skipped', weight: 60, reps: 0 },
      { status: 'done', weight: 100, reps: 2, drops: [{ weight: 100, reps: 2 }, { weight: 80, reps: 2 }] },
    ] }] })
    expect(sessionSummary(s)).toEqual({ sets: 2, volume: 60 * 10 + (100 * 2 + 80 * 2) })
  })
})

describe('period', () => {
  const now = new Date(2026, 5, 24) // 2026-06-24
  it('전체는 cutoff 없음', () => { expect(periodCutoff('전체', now)).toBeNull() })
  it('1개월 cutoff', () => { expect(periodCutoff('1개월', now)).toEqual(new Date(2026, 4, 24)) })
  it('filterByPeriod 경계', () => {
    const ss = [sess({ id: 1, date: '2026-06-20T09:00:00' }), sess({ id: 2, date: '2026-03-01T09:00:00' })]
    expect(filterByPeriod(ss, '1개월', now).map((s) => s.id)).toEqual([1])
    expect(filterByPeriod(ss, '전체', now).map((s) => s.id)).toEqual([1, 2])
  })
  it('월말 기준일 오버플로를 막아 그 달 마지막 날로 클램프', () => {
    expect(periodCutoff('1개월', new Date(2026, 4, 31))).toEqual(new Date(2026, 3, 30)) // 5/31 → 4/30
    expect(periodCutoff('1개월', new Date(2026, 2, 31))).toEqual(new Date(2026, 1, 28)) // 3/31 → 2/28
  })
})

describe('topWeightOf', () => {
  it('건너뜀/0무게 제외 최고무게', () => {
    expect(topWeightOf([
      { status: 'done', weight: 60, reps: 10 },
      { status: 'skipped', weight: 99, reps: 0 },
      { status: 'done', weight: 62.5, reps: 9 },
    ])).toBe(62.5)
    expect(topWeightOf([{ status: 'done', weight: 0, reps: 15 }])).toBe(0)
  })
})

describe('buildExerciseGroups', () => {
  const exs: Exercise[] = [{ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }]
  const mk = (id: number, date: string, sets: SetRecord[]): Session =>
    ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets }] })
  it('증감·최고·점 구성', () => {
    const g = buildExerciseGroups([
      mk(2, '2026-06-16T09:00', [{ status: 'done', weight: 62.5, reps: 9 }]),
      mk(1, '2026-06-05T09:00', [{ status: 'done', weight: 57.5, reps: 10 }]),
    ], exs)
    expect(g).toHaveLength(1)
    expect(g[0].name).toBe('벤치프레스')
    expect(g[0].count).toBe(2)
    expect(g[0].best).toBe('62.5kg')
    expect(g[0].deltaKind).toBe('up')
    expect(g[0].points.map((p) => p.weight)).toEqual([57.5, 62.5]) // 오름차순
    expect(g[0].points[0].dateLabel).toBe('6/5')
    // 세션 행은 최신 먼저
    expect(g[0].sessions[0].dateShort).toBe('6월 16일')
  })
  it('1회면 첫 기록', () => {
    const g = buildExerciseGroups([mk(1, '2026-06-05T09:00', [{ status: 'done', weight: 57.5, reps: 10 }])], exs)
    expect(g[0].deltaKind).toBe('first')
  })
  it('맨몸 운동은 횟수 기준 증감·최고로 표시', () => {
    const bw: Exercise[] = [{ id: 9, name: '딥스', equipment: 'bodyweight', muscle: '가슴', incrementKg: 0 }]
    const b = (id: number, date: string, reps: number): Session =>
      ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: 9, targetWeight: 0, targetReps: reps, targetSets: 1, sets: [{ status: 'done', weight: 0, reps }] }] })
    const g = buildExerciseGroups([b(2, '2026-06-16T09:00', 20), b(1, '2026-06-05T09:00', 12)], bw)
    expect(g[0].best).toBe('20회')
    expect(g[0].deltaKind).toBe('up')
    expect(g[0].delta).toBe('▲ +8회')
  })
})

describe('lineChartGeometry', () => {
  it('빈 입력', () => { expect(lineChartGeometry([])).toEqual({ wLine: '', rLine: '', pts: [] }) })
  it('1점은 가운데 x=150', () => {
    const geo = lineChartGeometry([{ weight: 60, reps: 10, bw: false, dateLabel: '6/5' }])
    expect(geo.pts[0].x).toBe(150)
    expect(geo.pts[0].wLabel).toBe('60')
  })
  it('맨몸 라벨', () => {
    const geo = lineChartGeometry([{ weight: 0, reps: 15, bw: true, dateLabel: '6/5' }])
    expect(geo.pts[0].wLabel).toBe('맨몸')
  })
})

describe('buildBodySeries', () => {
  const metrics: BodyMetric[] = [ // 최신순(listBodyMetrics와 동일)
    { id: 3, date: '2026-07-03T09:00:00', weightKg: 71, bodyFatPct: 18 },
    { id: 2, date: '2026-07-01T09:00:00', skeletalMuscleKg: 33 },
    { id: 1, date: '2026-06-20T09:00:00', weightKg: 70.5 },
  ]
  it('지표가 있는 기록만 과거→최신으로', () => {
    expect(buildBodySeries(metrics, 'weightKg')).toEqual([
      { dateKey: '2026-06-20', value: 70.5 },
      { dateKey: '2026-07-03', value: 71 },
    ])
  })
  it('limit은 최근 N개 기준', () => {
    expect(buildBodySeries(metrics, 'weightKg', 1)).toEqual([{ dateKey: '2026-07-03', value: 71 }])
  })
  it('그 지표 기록이 없으면 빈 배열', () => {
    expect(buildBodySeries([metrics[1]], 'bodyFatPct')).toEqual([])
  })
})

describe('bodyChartGeometry', () => {
  it('빈 입력', () => { expect(bodyChartGeometry([])).toEqual({ line: '', pts: [] }) })
  it('1점은 가운데(x=150, y=세로 중앙)', () => {
    const geo = bodyChartGeometry([{ dateKey: '2026-06-20', value: 70.5 }])
    expect(geo.pts[0].x).toBe(150)
    expect(geo.pts[0].y).toBe(74)
    expect(geo.pts[0].label).toBe('70.5')
    expect(geo.pts[0].dateLabel).toBe('6/20')
  })
  it('min은 아래(118)·max는 위(30)로 매핑', () => {
    const geo = bodyChartGeometry([
      { dateKey: '2026-06-20', value: 70 },
      { dateKey: '2026-07-03', value: 72 },
    ])
    expect(geo.pts[0]).toMatchObject({ x: 18, y: 118 })
    expect(geo.pts[1]).toMatchObject({ x: 282, y: 30 })
    expect(geo.line).toBe('18,118 282,30')
  })
})

describe('buildPartGroups', () => {
  const exs: Exercise[] = [
    { id: 1, name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 },
    { id: 2, name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 },
  ]
  const s = (id: number, date: string, exId: number, w: number, reps: number): Session =>
    ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: exId, targetWeight: w, targetReps: reps, targetSets: 1, sets: [{ status: 'done', weight: w, reps }] }] })
  it('부위별 누적·세션 막대', () => {
    const g = buildPartGroups([
      s(1, '2026-06-02T09:00', 1, 50, 10), // 가슴 500
      s(2, '2026-06-16T09:00', 1, 60, 10), // 가슴 600
      s(3, '2026-06-14T09:00', 2, 90, 8),  // 하체 720
    ], exs)
    const chest = g.find((x) => x.muscle === '가슴')!
    expect(chest.count).toBe(2)
    expect(chest.total).toBe(1100)
    expect(chest.sessions.map((x) => x.volume)).toEqual([500, 600]) // 오름차순
    expect(Math.max(...chest.sessions.map((x) => x.barPct))).toBe(100)
    expect(chest.sessions[0].dateMini).toBe('6/2')
    // 부위 순서: 최근 수행 먼저(가슴 6/16 > 하체 6/14)
    expect(g[0].muscle).toBe('가슴')
  })
})

describe('en/lb 표시 문자열', () => {
  beforeEach(() => localStorage.clear())

  it('periodLabel: ko는 원문 그대로, en은 축약형', () => {
    expect(periodLabel('1개월')).toBe('1개월')
    localStorage.setItem('health:lang', 'en')
    expect(periodLabel('1개월')).toBe('1M')
    expect(periodLabel('전체')).toBe('All')
  })

  it('sessionTitle: en에서도 이름은 ko 캐논 유지, 개수만 영문', () => {
    localStorage.setItem('health:lang', 'en')
    const s = sess({ entries: [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] },
      { exerciseId: 2, targetWeight: 90, targetReps: 8, targetSets: 4, sets: [] },
      { exerciseId: 2, targetWeight: 90, targetReps: 8, targetSets: 4, sets: [] },
    ] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스 +2 more')
  })

  it('buildExerciseGroups: en+lb에서 delta·chips가 lb 변환+영문 단위', () => {
    localStorage.setItem('health:lang', 'en')
    localStorage.setItem('health:unit', 'lb')
    const exs: Exercise[] = [{ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }]
    const mk = (id: number, date: string, sets: SetRecord[]): Session =>
      ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets }] })
    const g = buildExerciseGroups([
      mk(2, '2026-06-16T09:00', [{ status: 'done', weight: 62.5, reps: 9 }]),
      mk(1, '2026-06-05T09:00', [{ status: 'done', weight: 60, reps: 10 }]),
    ], exs)
    expect(g[0].delta).toBe('▲ +5.5lb')
    expect(g[0].sessions[1].chips[0].w).toBe('132.3lb')
  })

  it('buildExerciseGroups: 운동을 못 찾으면 폴백도 en 번역(sessionTitle과 동일 키)', () => {
    localStorage.setItem('health:lang', 'en')
    const mk = (id: number, date: string, sets: SetRecord[]): Session =>
      ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: 99, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets }] })
    const g = buildExerciseGroups([mk(1, '2026-06-05T09:00', [{ status: 'done', weight: 60, reps: 10 }])], [])
    expect(g[0].name).toBe('Exercise')
  })
})
