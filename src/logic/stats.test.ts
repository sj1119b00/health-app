import { describe, it, expect } from 'vitest'
import { computeProgressStats, computeExerciseTrend, formatVolume } from './stats'
import type { Session, Exercise, SessionEntry } from '../types'

const ex: Exercise[] = [
  { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 },
  { id: 2, name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 },
]
const session = (id: number, date: string, entries: SessionEntry[]): Session => ({ id, routineId: 1, date, entries, note: '' })

describe('formatVolume', () => {
  it('1000 미만은 그대로, 이상은 "N.Nk"', () => {
    expect(formatVolume(0)).toBe('0')
    expect(formatVolume(940)).toBe('940')
    expect(formatVolume(1000)).toBe('1.0k')
    expect(formatVolume(5650)).toBe('5.7k')
  })
})

describe('computeExerciseTrend', () => {
  it('세션별 탑세트(최고 무게)를 과거→현재 순으로 모은다', () => {
    const sessions = [
      session(2, '2026-06-08T08:30:00.000Z', [{ exerciseId: 1, targetWeight: 65, targetReps: 10, targetSets: 1, sets: [{ status: 'done', weight: 65, reps: 10 }] }]),
      session(1, '2026-06-01T08:30:00.000Z', [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 2, sets: [{ status: 'done', weight: 60, reps: 10 }, { status: 'done', weight: 62.5, reps: 8 }] }]),
    ]
    const t = computeExerciseTrend(1, sessions)
    expect(t.map((p) => p.topWeight)).toEqual([62.5, 65])
  })
  it('건너뛴 세트·다른 운동은 제외', () => {
    const sessions = [session(1, '2026-06-01T08:30:00.000Z', [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 2, sets: [{ status: 'skipped', weight: 0, reps: 0 }, { status: 'done', weight: 50, reps: 10 }] },
      { exerciseId: 2, targetWeight: 80, targetReps: 8, targetSets: 1, sets: [{ status: 'done', weight: 80, reps: 8 }] },
    ])]
    expect(computeExerciseTrend(1, sessions).map((p) => p.topWeight)).toEqual([50])
  })
})

describe('computeProgressStats', () => {
  const now = new Date(2026, 5, 22, 12, 0) // 2026-06-22 (월)
  it('이번 주 요약·부위 비중·연속일·주간 6칸', () => {
    const sessions = [session(1, new Date(2026, 5, 22, 8, 30).toISOString(), [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 2, sets: [{ status: 'done', weight: 60, reps: 10 }, { status: 'done', weight: 60, reps: 10 }] }, // 가슴 1200
      { exerciseId: 2, targetWeight: 80, targetReps: 8, targetSets: 1, sets: [{ status: 'done', weight: 80, reps: 8 }] }, // 하체 640
    ])]
    const s = computeProgressStats(sessions, ex, now, 'week')
    expect(s.daysWorked).toBe(1)
    expect(s.completedSets).toBe(3)
    expect(s.totalVolume).toBe(1840)
    expect(s.muscleShare.map((m) => m.muscle)).toEqual(['가슴', '하체']) // 볼륨 내림차순
    expect(s.muscleShare[0].exercises).toBe(1)
    expect(s.streak).toBe(1)
    expect(s.weeklyVolumes).toHaveLength(6)
    expect(s.weeklyVolumes[5].label).toBe('이번주')
    expect(s.weeklyVolumes[5].volume).toBe(1840)
  })
  it('지난주 기록은 이번 주 요약에서 빠진다', () => {
    const sessions = [session(1, new Date(2026, 5, 15, 8, 30).toISOString(), [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 1, sets: [{ status: 'done', weight: 60, reps: 10 }] },
    ])]
    const s = computeProgressStats(sessions, ex, now, 'week')
    expect(s.daysWorked).toBe(0)
    expect(s.completedSets).toBe(0)
    expect(s.weeklyVolumes[4].volume).toBe(600) // 1주전 칸에 잡힘
  })
})
