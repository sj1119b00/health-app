import { describe, it, expect } from 'vitest'
import { computeHomeStats, lastPerformedLabel } from './homeStats'
import type { Session, SetRecord } from '../types'

const NOW = new Date(2026, 5, 17, 12, 0, 0) // 2026-06-17 수요일 정오

const done = (weight: number, reps: number): SetRecord => ({ status: 'done', weight, reps })
function isoDaysAgo(n: number): string {
  const d = new Date(NOW); d.setDate(NOW.getDate() - n); return d.toISOString()
}
function session(daysAgo: number, routineId: number, entries: Session['entries']): Session {
  return { routineId, date: isoDaysAgo(daysAgo), note: '', entries }
}

const rName = (id: number) => `R${id}`
const eName = (id: number) => `E${id}`

describe('computeHomeStats', () => {
  const today = session(0, 1, [
    { exerciseId: 10, targetWeight: 60, targetReps: 10, targetSets: 1, sets: [done(60, 10)] },
    { exerciseId: 20, targetWeight: 80, targetReps: 5, targetSets: 2, sets: [done(80, 5), done(80, 5)] },
  ])
  const weekAgo = session(7, 1, [
    { exerciseId: 10, targetWeight: 55, targetReps: 8, targetSets: 1, sets: [done(55, 8)] },
  ])

  it('이번주/지난주 운동한 날·세트 수를 센다', () => {
    const st = computeHomeStats([today, weekAgo], rName, eName, NOW)
    expect(st.daysWorked).toBe(1)
    expect(st.sets).toBe(3)
    expect(st.prevDaysWorked).toBe(1)
    expect(st.prevSets).toBe(1)
  })

  it('두 주 모두 한 운동만 무게 변화로 잡는다', () => {
    const st = computeHomeStats([today, weekAgo], rName, eName, NOW)
    expect(st.exerciseChanges).toEqual([{ name: 'E10', prev: 55, cur: 60 }])
  })

  it('요일 7칸 + 운동한 날 루틴 이름', () => {
    const st = computeHomeStats([today, weekAgo], rName, eName, NOW)
    expect(st.days).toHaveLength(7)
    expect(st.days.some((d) => d.worked && d.routineNames.includes('R1'))).toBe(true)
  })

  it('루틴별 마지막 수행일은 가장 최근 세션', () => {
    const st = computeHomeStats([today, weekAgo], rName, eName, NOW)
    expect(st.lastPerformed[1]).toBe(isoDaysAgo(0))
  })
})

describe('lastPerformedLabel', () => {
  it('없으면 아직 안 함', () => expect(lastPerformedLabel(undefined, NOW)).toBe('아직 안 함'))
  it('오늘/어제/N일 전', () => {
    expect(lastPerformedLabel(isoDaysAgo(0), NOW)).toBe('오늘')
    expect(lastPerformedLabel(isoDaysAgo(1), NOW)).toBe('어제')
    expect(lastPerformedLabel(isoDaysAgo(3), NOW)).toBe('3일 전')
  })
})
