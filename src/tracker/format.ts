import { getLang, t, type MsgKey } from '../i18n'
import { dateKey } from '../logic/calendar'
import { shortMonthDay } from '../lib/dateFmt'
import { fieldStats, streak } from './summary'
import type { EntryValue, Tracker, TrackerEntry, TrackerField, TrackerGoal } from './types'

/** 기록장 화면 공통 표시 도우미 — 숫자는 앱 계산 값만 그린다 */
export const visibleFields = (tr: Pick<Tracker, 'fields'>) => tr.fields.filter((f) => !f.hidden)
const isNumeric = (f: TrackerField) => f.type === 'number' || f.type === 'rating'

export function fmtNum(v: number, decimals?: number): string {
  return new Intl.NumberFormat(getLang() === 'ko' ? 'ko-KR' : 'en-US', { maximumFractionDigits: decimals ?? 1 }).format(v)
}
export const withUnit = (v: number, f?: TrackerField) => `${fmtNum(v, f?.decimals)}${f?.unit ?? ''}`
export function goalValue(g: TrackerGoal, f?: TrackerField): string {
  return g.hi !== undefined ? `${fmtNum(g.lo, f?.decimals)}~${fmtNum(g.hi, f?.decimals)}${f?.unit ?? ''}` : withUnit(g.lo, f)
}
/** 요약·막대·카드에 쓰는 대표 칸: 목표 칸 → 첫 숫자(별점) 칸 → 첫 체크 칸 */
export function primaryField(tr: Tracker): TrackerField | undefined {
  const vis = visibleFields(tr)
  return vis.find((f) => f.key === tr.goal?.key) ?? vis.find(isNumeric) ?? vis.find((f) => f.type === 'check')
}
export const kindLabel = (k: Tracker['kind']) => t(`rdt.kind.${k}` as MsgKey)
export const typeLabel = (ft: TrackerField['type']) => t(`rdt.ft.${ft}` as MsgKey)
export const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
export const todayKey = () => dateKey(new Date())

/** 기록 한 줄: 오른쪽 굵은 값(대표 숫자) + 나머지 칸을 · 로 */
export function entryLine(tr: Tracker, e: TrackerEntry): { main?: string; rest: string } {
  const main = primaryField(tr)
  const part = (f: TrackerField, v: EntryValue | undefined): string | null => {
    if (v === undefined || v === '' || v === false) return null
    if (f.type === 'check') return f.name
    if (f.type === 'rating') return `${f.name} ${v}/5`
    if (typeof v === 'number') return `${f.name} ${withUnit(v, f)}`
    return String(v)
  }
  const mainV = main && main.type !== 'check' ? e.values[main.key] : undefined
  const rest = visibleFields(tr).filter((f) => !(f === main && typeof mainV === 'number')).map((f) => part(f, e.values[f.key])).filter((x): x is string => !!x)
  return { ...(typeof mainV === 'number' ? { main: main!.type === 'rating' ? `${mainV}/5` : withUnit(mainV, main) } : {}), rest: rest.join(' · ') }
}

/** 스테퍼 한 번에 움직일 양: 소수 칸은 소수 자리, 아니면 최근 값 크기에 맞춰 */
export function stepFor(f: TrackerField, last?: number): number {
  if (f.decimals) return 10 ** -f.decimals
  const x = Math.abs(last ?? f.max ?? 10)
  return x >= 1000 ? 100 : x >= 100 ? 50 : x >= 20 ? 5 : 1
}

/** 목록 한 줄 요약: 오늘(또는 최근 7일) 값 / 목표 · 연속 기록 — 전부 앱 계산 */
export function summaryLine(tr: Tracker, entries: TrackerEntry[], now: Date): string {
  const pf = primaryField(tr), g = tr.goal && pf?.key === tr.goal.key ? tr.goal : undefined
  const parts: string[] = []
  if (pf && pf.type !== 'check') {
    const st = fieldStats(tr, entries, pf.key, now)
    if (g) parts.push(`${t(g.per === 'week' ? 'rdt.last7' : 'rdt.today')} ${fmtNum((g.per === 'week' ? st.sum7 : st.today) ?? 0, pf.decimals)} / ${withUnit(g.lo, pf)}`)
    else if (st.today !== undefined) parts.push(`${t('rdt.today')} ${withUnit(st.today, pf)}`)
  }
  if (!parts.length) parts.push(entries.length ? t('rdt.list.lastDay', { date: shortMonthDay(entries[entries.length - 1].date) }) : t('rdt.list.never'))
  const n = streak(entries, now)
  if (n > 0) parts.push(t('rdt.streak', { n }))
  return parts.join(' · ')
}
