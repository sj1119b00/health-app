import type { Session } from '../types'
import { dateKey, sessionDateKey } from './calendar'
import { t, tn } from '../i18n'
import { dowLabel } from '../lib/dateFmt'

// 홈 주간 요약/증감 계산. 월요일 시작, 모두 로컬 시간대 기준.

function mondayOf(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = m.getDay() // 0=일
  m.setDate(m.getDate() + (dow === 0 ? -6 : 1 - dow))
  return m
}

export interface WeekDay {
  dateKey: string
  label: string
  worked: boolean
  isToday: boolean
  routineNames: string[]
}
export interface ExerciseChange { name: string; prev: number; cur: number }
export interface HomeStats {
  daysWorked: number
  sets: number
  prevDaysWorked: number
  prevSets: number
  days: WeekDay[]
  exerciseChanges: ExerciseChange[]
  /** routineId → 가장 최근 수행 세션 ISO 날짜(전체 기간). */
  lastPerformed: Record<number, string>
}

export function computeHomeStats(
  sessions: Session[],
  routineName: (id: number) => string,
  exName: (id: number) => string,
  now: Date,
): HomeStats {
  const thisMon = mondayOf(now)
  const nextMon = new Date(thisMon); nextMon.setDate(thisMon.getDate() + 7)
  const lastMon = new Date(thisMon); lastMon.setDate(thisMon.getDate() - 7)
  const todayKey = dateKey(now)

  const inRange = (iso: string, lo: Date, hi: Date) => { const t = new Date(iso); return t >= lo && t < hi }

  let sets = 0
  let prevSets = 0
  const workedDays = new Set<string>()
  const prevWorkedDays = new Set<string>()
  const namesByDay = new Map<string, Set<string>>()
  const curTop = new Map<number, number>()
  const prevTop = new Map<number, number>()
  const lastPerformed: Record<number, string> = {}

  for (const s of sessions) {
    if (!lastPerformed[s.routineId] || s.date > lastPerformed[s.routineId]) lastPerformed[s.routineId] = s.date

    const thisW = inRange(s.date, thisMon, nextMon)
    const lastW = inRange(s.date, lastMon, thisMon)
    if (!thisW && !lastW) continue

    const k = sessionDateKey(s.date)
    for (const e of s.entries) {
      const done = e.sets.filter((x) => x.status !== 'skipped')
      if (thisW) {
        sets += done.length
        for (const x of done) curTop.set(e.exerciseId, Math.max(curTop.get(e.exerciseId) ?? 0, x.weight))
      } else {
        prevSets += done.length
        for (const x of done) prevTop.set(e.exerciseId, Math.max(prevTop.get(e.exerciseId) ?? 0, x.weight))
      }
    }
    if (thisW) {
      workedDays.add(k)
      const set = namesByDay.get(k) ?? new Set<string>()
      set.add(routineName(s.routineId))
      namesByDay.set(k, set)
    } else {
      prevWorkedDays.add(k)
    }
  }

  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(thisMon); d.setDate(thisMon.getDate() + i)
    const k = dateKey(d)
    return { dateKey: k, label: dowLabel(d.getDay()), worked: workedDays.has(k), isToday: k === todayKey, routineNames: [...(namesByDay.get(k) ?? [])] }
  })

  // 이번주·지난주 둘 다 한 운동만 무게 변화(중립 데이터) 표시. 변화 큰 순.
  const exerciseChanges: ExerciseChange[] = []
  for (const [id, cur] of curTop) {
    const prev = prevTop.get(id)
    if (prev != null && cur > 0 && prev > 0) exerciseChanges.push({ name: exName(id), prev, cur })
  }
  exerciseChanges.sort((a, b) => Math.abs(b.cur - b.prev) - Math.abs(a.cur - a.prev))

  return { daysWorked: workedDays.size, sets, prevDaysWorked: prevWorkedDays.size, prevSets, days, exerciseChanges, lastPerformed }
}

/** "오늘 / 어제 / N일 전 / 아직 안 함" 라벨(로컬 날짜 기준). */
export function lastPerformedLabel(iso: string | undefined, now: Date): string {
  if (!iso) return t('home.lastPerformed.never')
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return t('home.lastPerformed.never')
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const days = Math.floor((b - a) / 86_400_000)
  if (days <= 0) return t('home.lastPerformed.today')
  if (days === 1) return t('home.lastPerformed.yesterday')
  return tn('home.lastPerformed.daysAgo', days)
}
