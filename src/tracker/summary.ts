import { dateKey as localDate } from '../logic/calendar'
import type { Tracker, TrackerEntry, TrackerField } from './types'

/** 기록장 요약 — 숫자는 전부 앱이 계산한다(스펙 17.3). 날짜는 기기 시간 기준 YYYY-MM-DD. */
const DAY = 864e5
export function dayKeys(now: Date, days: number): string[] {
  return Array.from({ length: days }, (_, i) => localDate(new Date(now.getTime() - (days - 1 - i) * DAY)))
}
const isNum = (f: TrackerField) => f.type === 'number' || f.type === 'rating'
/** 칸 하나의 하루 값: 합계(기본)·평균·마지막. 체크 칸은 체크한 횟수. */
export function dailyValue(field: TrackerField, dayEntries: TrackerEntry[]): number | null {
  if (field.type === 'check') { const n = dayEntries.filter((e) => e.values[field.key] === true).length; return dayEntries.length ? n : null }
  const vals = dayEntries.map((e) => e.values[field.key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (!vals.length) return null
  const mode = field.summary ?? (field.type === 'rating' ? 'avg' : 'sum')
  if (mode === 'last') return vals[vals.length - 1]
  const sum = vals.reduce((a, b) => a + b, 0)
  return round(mode === 'avg' ? sum / vals.length : sum)
}
const round = (v: number) => Math.round(v * 10) / 10
const avg = (xs: number[]) => (xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined)

export interface FieldStats { today?: number; avg7?: number; sum7?: number; avg28?: number; daily7: (number | null)[]; daily28: (number | null)[] }
export function fieldStats(t: Tracker, entries: TrackerEntry[], key: string, now: Date): FieldStats {
  const field = t.fields.find((f) => f.key === key)
  if (!field || !(isNum(field) || field.type === 'check')) return { daily7: [], daily28: [] }
  const byDay = (d: string) => entries.filter((e) => e.date === d)
  const daily28 = dayKeys(now, 28).map((d) => dailyValue(field, byDay(d)))
  const daily7 = daily28.slice(-7)
  const got7 = daily7.filter((v): v is number => v !== null), got28 = daily28.filter((v): v is number => v !== null)
  const today = daily7[6]
  return { ...(today !== null ? { today } : {}), ...(got7.length ? { avg7: avg(got7), sum7: round(got7.reduce((a, b) => a + b, 0)) } : {}), ...(got28.length ? { avg28: avg(got28) } : {}), daily7, daily28 }
}
/** 최근 days일 중 적은 날 수 */
export function daysLogged(entries: TrackerEntry[], now: Date, days: number): number {
  const keys = new Set(dayKeys(now, days))
  return new Set(entries.filter((e) => keys.has(e.date)).map((e) => e.date)).size
}
/** 연속 기록 일수: 오늘부터 거꾸로(오늘 아직 안 적었으면 어제부터) */
export function streak(entries: TrackerEntry[], now: Date): number {
  const days = new Set(entries.map((e) => e.date))
  let d = new Date(now), n = 0
  if (!days.has(localDate(d))) d = new Date(d.getTime() - DAY)
  while (days.has(localDate(d))) { n++; d = new Date(d.getTime() - DAY) }
  return n
}
/** 최근 days일 중 하루 목표를 채운 날 수(한 주 목표면 7일 합으로 0 또는 1) */
export function goalDays(t: Tracker, entries: TrackerEntry[], now: Date, days: number): number {
  const g = t.goal
  if (!g) return 0
  const field = t.fields.find((f) => f.key === g.key)
  if (!field) return 0
  if (g.per === 'week') return (fieldStats(t, entries, g.key, now).sum7 ?? 0) >= g.lo ? 1 : 0
  return dayKeys(now, days).filter((d) => { const v = dailyValue(field, entries.filter((e) => e.date === d)); return v !== null && v >= g.lo }).length
}
