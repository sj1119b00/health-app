import type { Session, Exercise, Muscle } from '../types'
import { setVolume } from '../types'
import { dateKey, sessionDateKey } from './calendar'
import { t, tn } from '../i18n'

// 진행 통계·운동별 추이 계산. 모두 기기 로컬 시간대 기준, 주는 월요일 시작.

export type StatsPeriod = 'week' | 'month'

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
function mondayOf(d: Date): Date {
  const m = startOfDay(d)
  const dow = m.getDay() // 0=일
  m.setDate(m.getDate() + (dow === 0 ? -6 : 1 - dow))
  return m
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** 큰 수를 "5.7k"처럼 줄인다(1000 미만은 그대로). */
export function formatVolume(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`
  return String(Math.round(v))
}

export interface MuscleShare { muscle: Muscle; volume: number; exercises: number }
export interface WeekVolume { label: string; volume: number }
export interface ProgressStats {
  daysWorked: number
  completedSets: number
  totalVolume: number
  /** 최근 6주(월요일 시작) 주간 총 볼륨, 과거→현재 순. */
  weeklyVolumes: WeekVolume[]
  /** 기간 내 부위별 볼륨·운동 수, 볼륨 내림차순. */
  muscleShare: MuscleShare[]
  /** 오늘(또는 어제)까지 연속으로 운동한 날 수. */
  streak: number
}

const inRange = (iso: string, lo: Date, hi: Date) => {
  const t = new Date(iso)
  return t >= lo && t < hi
}

export function computeProgressStats(
  sessions: Session[],
  exercises: Exercise[],
  now: Date,
  period: StatsPeriod,
): ProgressStats {
  const muscleById = new Map<number, Muscle>()
  for (const e of exercises) if (e.id != null) muscleById.set(e.id, e.muscle)

  // 기간 범위
  const [lo, hi] = period === 'week'
    ? [mondayOf(now), addDays(mondayOf(now), 7)]
    : [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 1)]

  let completedSets = 0
  let totalVolume = 0
  const workedDays = new Set<string>()
  const muscleVol = new Map<Muscle, number>()
  const muscleExs = new Map<Muscle, Set<number>>()

  for (const s of sessions) {
    if (!inRange(s.date, lo, hi)) continue
    workedDays.add(sessionDateKey(s.date))
    for (const e of s.entries) {
      const m = muscleById.get(e.exerciseId)
      for (const x of e.sets) {
        if (x.status === 'skipped') continue
        completedSets += 1
        const vol = setVolume(x)
        totalVolume += vol
        if (m) {
          muscleVol.set(m, (muscleVol.get(m) ?? 0) + vol)
          const set = muscleExs.get(m) ?? new Set<number>()
          set.add(e.exerciseId)
          muscleExs.set(m, set)
        }
      }
    }
  }

  // 최근 6주 주간 볼륨(기간과 무관, 항상 주간)
  const thisMon = mondayOf(now)
  const weeklyVolumes: WeekVolume[] = []
  for (let w = 5; w >= 0; w--) {
    const ws = addDays(thisMon, -w * 7)
    const we = addDays(ws, 7)
    let vol = 0
    for (const s of sessions) {
      if (!inRange(s.date, ws, we)) continue
      for (const e of s.entries) for (const x of e.sets) if (x.status !== 'skipped') vol += setVolume(x)
    }
    weeklyVolumes.push({ label: w === 0 ? t('stats.weekly.thisWeek') : tn('stats.weekly.weeksAgo', w), volume: vol })
  }

  const muscleShare: MuscleShare[] = [...muscleVol.entries()]
    .map(([muscle, volume]) => ({ muscle, volume, exercises: muscleExs.get(muscle)?.size ?? 0 }))
    .sort((a, b) => b.volume - a.volume)

  // 연속 운동일: 오늘(또는 어제)부터 하루씩 거슬러 올라가며 끊길 때까지.
  const allWorked = new Set<string>()
  for (const s of sessions) allWorked.add(sessionDateKey(s.date))
  let streak = 0
  let cursor = startOfDay(now)
  if (!allWorked.has(dateKey(cursor))) cursor = addDays(cursor, -1) // 오늘 아직 안 했으면 어제부터
  while (allWorked.has(dateKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }

  return { daysWorked: workedDays.size, completedSets, totalVolume, weeklyVolumes, muscleShare, streak }
}

export interface TrendPoint { dateKey: string; label: string; topWeight: number; reps: number }

/** 한 운동의 최근 세션별 '탑세트(최고 무게) ' 추이, 과거→현재 순(최대 limit개). */
export function computeExerciseTrend(exerciseId: number, sessions: Session[], limit = 8): TrendPoint[] {
  const points: TrendPoint[] = []
  for (const s of sessions) {
    let top: { weight: number; reps: number } | null = null
    for (const e of s.entries) {
      if (e.exerciseId !== exerciseId) continue
      for (const x of e.sets) {
        if (x.status === 'skipped' || x.weight <= 0) continue
        if (!top || x.weight > top.weight) top = { weight: x.weight, reps: x.reps }
      }
    }
    if (top) {
      const d = new Date(s.date)
      points.push({ dateKey: sessionDateKey(s.date), label: `${d.getMonth() + 1}/${d.getDate()}`, topWeight: top.weight, reps: top.reps })
    }
  }
  points.sort((a, b) => a.dateKey.localeCompare(b.dateKey))
  return points.slice(-limit)
}
