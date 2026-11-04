import { describe, expect, it } from 'vitest'
import type { Exercise, Session } from '../types'
import { weeks, exerciseSeries, personalBests, partTotals, partOf, mondayOf } from './homeData'

const ex = (id: number, muscle: Exercise['muscle']): Exercise => ({ id, name: `e${id}`, muscle, equipment: 'freeweight', incrementKg: 2.5 })
const EX = [ex(1, '가슴'), ex(2, '하체'), ex(3, '이두'), ex(4, '복근')]
const s = (date: string, entries: [number, number, number, ('done' | 'skipped')?][]): Session => ({
  routineId: 1, date: `${date}T19:00:00`, note: '',
  entries: entries.map(([exerciseId, weight, reps, status]) => ({ exerciseId, targetWeight: weight, targetReps: reps, targetSets: 1, sets: [{ status: status ?? 'done', weight, reps }] })),
})
// 2026-11-04 = 수요일
const NOW = new Date(2026, 10, 4, 9, 0)

describe('homeData', () => {
  it('weeks start on Monday and compare the running week with the same point of last week', () => {
    const data = [s('2026-10-26', [[1, 60, 8]]), s('2026-10-28', [[1, 60, 8]]), s('2026-10-30', [[1, 62.5, 8]]), s('2026-11-02', [[1, 62.5, 8]]), s('2026-11-03', [[2, 100, 5]])]
    const [prev, cur] = weeks(data, NOW, 2)
    expect(mondayOf(NOW).getDate()).toBe(2)
    expect(cur.days).toBe(2)
    expect(prev.days).toBe(3)
    // 지난주 월·화까지(오늘=수요일 이전): 10/26만
    expect(prev.soFar.days).toBe(1)
    expect(cur.dayIdx).toEqual([0, 1])
  })

  it('skipped sets do not count toward sets or volume', () => {
    const [w] = weeks([s('2026-11-02', [[1, 60, 8], [1, 60, 8, 'skipped']])], NOW, 1)
    expect(w.sets).toBe(1)
    expect(w.volume).toBe(480)
  })

  it('exercise series is the weekly best weight and skips empty weeks', () => {
    const data = [s('2026-10-19', [[1, 55, 8]]), s('2026-11-02', [[1, 60, 8]]), s('2026-11-03', [[1, 62.5, 6]])]
    expect(exerciseSeries(data, 1, NOW, 4)).toEqual([55, 62.5])
  })

  it('personal bests keep the first date the best weight was reached', () => {
    const pb = personalBests([s('2026-10-20', [[1, 60, 8]]), s('2026-10-27', [[1, 60, 6]]), s('2026-10-29', [[2, 100, 5]])])
    expect(pb.find((p) => p.exerciseId === 1)).toMatchObject({ weight: 60, date: '2026-10-20T19:00:00' })
    expect(pb[0].exerciseId).toBe(2) // 최근 갱신 순
  })

  it('maps biceps/triceps to arms and abs to core', () => {
    expect(partOf(EX[2])).toBe('arms')
    expect(partOf(EX[3])).toBe('core')
    const t = partTotals([s('2026-11-02', [[1, 60, 8], [3, 20, 10], [4, 0, 15]])], EX, NOW, 7)
    expect(t).toEqual({ chest: 1, arms: 1, core: 1 })
  })
})

// 회귀(통합 QA 2026-11-04): 앱을 쓰기 전의 빈 주까지 평균내 "평소 주 2회"(실제 주 3회)로 낮게 나오던 문제
import { usualDaysPerWeek } from './homeData'
describe('usualDaysPerWeek', () => {
  const mk = (d: string) => s(d, [[1, 60, 8]])
  it('averages only the weeks since the first workout, excluding the running week', () => {
    // 5주 전부터 매주 월·수·금 3회(10/5 주~11/1 주까지 4주) + 이번 주 화요일 1회
    const days = ['2026-10-05', '2026-10-07', '2026-10-09', '2026-10-12', '2026-10-14', '2026-10-16', '2026-10-19', '2026-10-21', '2026-10-23', '2026-10-26', '2026-10-28', '2026-10-30', '2026-11-03']
    expect(usualDaysPerWeek(days.map(mk), NOW)).toBe(3)
  })
  it('is 0 with no history and with only this week', () => {
    expect(usualDaysPerWeek([], NOW)).toBe(0)
    expect(usualDaysPerWeek([mk('2026-11-03')], NOW)).toBe(0)
  })
})
