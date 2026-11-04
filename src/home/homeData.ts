import { setVolume, type BodyMetric, type Exercise, type Session } from '../types'

/** 홈 위젯이 쓰는 기록 집계. 숫자는 전부 여기서(앱) 계산한다 — AI는 숫자를 만들지 않는다. */

export type Part = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core'
export const PARTS: Part[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core']

export function partOf(e: Pick<Exercise, 'muscle'>): Part {
  switch (e.muscle) {
    case '가슴': return 'chest' // i18n-ok: 데이터 키
    case '등': return 'back' // i18n-ok: 데이터 키
    case '하체': return 'legs' // i18n-ok: 데이터 키
    case '어깨': return 'shoulders' // i18n-ok: 데이터 키
    case '복근': return 'core' // i18n-ok: 데이터 키
    default: return 'arms' // 이두·삼두
  }
}

const doneSets = (s: Session) => s.entries.flatMap((e) => e.sets.filter((x) => x.status !== 'skipped'))
export const setCount = (s: Session) => doneSets(s).length
export const volumeOf = (s: Session) => doneSets(s).reduce((a, x) => a + setVolume(x), 0)
const dayIndex = (d: Date) => (d.getDay() + 6) % 7

export function mondayOf(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - dayIndex(x))
  return x
}
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

export interface WeekStat {
  start: Date
  sessions: Session[]
  days: number
  sets: number
  volume: number
  /** 월요일 기준 운동한 요일 인덱스(0=월) */
  dayIdx: number[]
  /** 이번 주(진행 중)와 공정하게 비교하려고, 오늘 요일 이전까지만 센 값 */
  soFar: { days: number; sets: number; volume: number }
}

/**
 * 평소 주당 운동 일수: 지난 n주(이번 주 제외) 중 첫 기록이 있는 주부터만 평균낸다.
 * 앱을 쓰기 전의 빈 주까지 0으로 넣으면 "평소 주 N회"가 실제보다 낮게 나온다(5주 내내 주 3회 → 8주 평균 2회).
 */
export function usualDaysPerWeek(sessions: Session[], now: Date, n = 8): number {
  if (!sessions.length) return 0
  const first = mondayOf(new Date(Math.min(...sessions.map((s) => Date.parse(s.date)))))
  const active = weeks(sessions, now, n + 1).slice(0, n).filter((w) => w.start >= first)
  return active.length ? Math.round(active.reduce((a, w) => a + w.days, 0) / active.length) : 0
}

export function weeks(sessions: Session[], now: Date, n: number): WeekStat[] {
  const w0 = mondayOf(now), today = dayIndex(now)
  return Array.from({ length: n }, (_, i) => {
    const start = addDays(w0, -(n - 1 - i) * 7), end = addDays(start, 7)
    const ss = sessions.filter((s) => { const d = new Date(s.date); return d >= start && d < end })
    const so = ss.filter((s) => dayIndex(new Date(s.date)) < today)
    return {
      start, sessions: ss,
      days: new Set(ss.map((s) => dayIndex(new Date(s.date)))).size,
      sets: ss.reduce((a, s) => a + setCount(s), 0),
      volume: ss.reduce((a, s) => a + volumeOf(s), 0),
      dayIdx: [...new Set(ss.map((s) => dayIndex(new Date(s.date))))].sort(),
      soFar: { days: new Set(so.map((s) => dayIndex(new Date(s.date)))).size, sets: so.reduce((a, s) => a + setCount(s), 0), volume: so.reduce((a, s) => a + volumeOf(s), 0) },
    }
  })
}

/** 주별 최고 무게(기록 없는 주는 뺀다) */
export function exerciseSeries(sessions: Session[], exerciseId: number, now: Date, nWeeks = 26): number[] {
  return weeks(sessions, now, nWeeks).map((w) => {
    let best = 0
    for (const s of w.sessions) for (const e of s.entries) if (e.exerciseId === exerciseId)
      for (const x of e.sets) if (x.status !== 'skipped') best = Math.max(best, x.weight)
    return best
  }).filter((v) => v > 0)
}

export interface PersonalBest { exerciseId: number; weight: number; reps: number; date: string }
/** 운동별 최고 무게와 처음 달성한 날. 최근 갱신 순. */
export function personalBests(sessions: Session[]): PersonalBest[] {
  const best = new Map<number, PersonalBest>()
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date)))
    for (const e of s.entries) for (const x of e.sets) {
      if (x.status === 'skipped' || x.weight <= 0) continue
      const cur = best.get(e.exerciseId)
      if (!cur || x.weight > cur.weight) best.set(e.exerciseId, { exerciseId: e.exerciseId, weight: x.weight, reps: x.reps, date: s.date })
    }
  return [...best.values()].sort((a, b) => b.date.localeCompare(a.date))
}

/** 최근 days일 부위별 완료 세트 수 */
export function partTotals(sessions: Session[], exercises: Exercise[], now: Date, days: number): Partial<Record<Part, number>> {
  const since = addDays(now, -days), byId = new Map(exercises.map((e) => [e.id, e]))
  const out: Partial<Record<Part, number>> = {}
  for (const s of sessions) {
    if (new Date(s.date) < since || new Date(s.date) > now) continue
    for (const e of s.entries) {
      const meta = byId.get(e.exerciseId)
      if (!meta) continue
      const n = e.sets.filter((x) => x.status !== 'skipped').length
      if (n) out[partOf(meta)] = (out[partOf(meta)] ?? 0) + n
    }
  }
  return out
}

/** 최근 days일 운동별 완료 세트 수(많은 순) */
export function exerciseSetTotals(sessions: Session[], now: Date, days: number): { exerciseId: number; sets: number }[] {
  const since = addDays(now, -days), m = new Map<number, number>()
  for (const s of sessions) if (new Date(s.date) >= since)
    for (const e of s.entries) { const n = e.sets.filter((x) => x.status !== 'skipped').length; if (n) m.set(e.exerciseId, (m.get(e.exerciseId) ?? 0) + n) }
  return [...m.entries()].map(([exerciseId, sets]) => ({ exerciseId, sets })).sort((a, b) => b.sets - a.sets)
}

/** 자주 한 운동(선그래프 기본 대상) — 기록 주 수가 많은 순 */
export function mainExercises(sessions: Session[], now: Date, nWeeks = 26): number[] {
  const count = new Map<number, number>()
  for (const w of weeks(sessions, now, nWeeks)) {
    const ids = new Set(w.sessions.flatMap((s) => s.entries.filter((e) => e.sets.some((x) => x.status !== 'skipped' && x.weight > 0)).map((e) => e.exerciseId)))
    ids.forEach((id) => count.set(id, (count.get(id) ?? 0) + 1))
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}

export function bodySeries(metrics: BodyMetric[], key: 'weightKg' | 'skeletalMuscleKg'): number[] {
  return [...metrics].sort((a, b) => a.date.localeCompare(b.date)).map((m) => m[key]).filter((v): v is number => typeof v === 'number' && v > 0)
}

/** 요일(0=월) × 시간대(0 아침 ~11, 1 점심 ~16, 2 저녁 ~21, 3 밤) 운동 횟수 */
export function dayHourGrid(sessions: Session[]): number[][] {
  const grid = Array.from({ length: 7 }, () => [0, 0, 0, 0])
  for (const s of sessions) {
    const d = new Date(s.date), h = d.getHours()
    grid[dayIndex(d)][h < 11 ? 0 : h < 16 ? 1 : h < 21 ? 2 : 3]++
  }
  return grid
}
