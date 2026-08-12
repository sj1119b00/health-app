import { FREE_ROUTINE_ID, setVolume, type Session, type Exercise, type Routine, type SetRecord, type Muscle, type BodyMetric } from '../types'
import { sessionDateKey } from './calendar'
import { t, tn, type MsgKey } from '../i18n'
import { fmtWeight, kgToDisplay } from '../lib/weight'
import { dowLabel, monthDayLabel, shortMonthDay } from '../lib/dateFmt'

// 기록 화면(날짜별/운동별/부위별/신체) 표시용 순수 계산. 모두 기기 로컬 시간대 기준.

export type Period = '1개월' | '3개월' | '6개월' | '전체' // i18n-ok — 저장·비교값, 표시는 periodLabel()
export const PERIODS: Period[] = ['1개월', '3개월', '6개월', '전체'] // i18n-ok — 위와 동일

const PERIOD_KEY: Record<Period, MsgKey> = {
  '1개월': 'history.period.1m', // i18n-ok
  '3개월': 'history.period.3m', // i18n-ok
  '6개월': 'history.period.6m', // i18n-ok
  '전체': 'history.period.all', // i18n-ok
}
/** 기간 선택값의 표시 문자열(ko: 1개월/3개월/6개월/전체, en: 1M/3M/6M/All). */
export function periodLabel(p: Period): string {
  return t(PERIOD_KEY[p])
}

export interface SessionSummary { sets: number; volume: number }

export interface ExChip { w: string; r: string; top: boolean; skipped: boolean }
export interface ExSessionRow { dateShort: string; dow: string; chips: ExChip[] }
export interface ExTrendPoint { weight: number; reps: number; bw: boolean; dateLabel: string }
export type DeltaKind = 'up' | 'down' | 'flat' | 'first'
export interface ExGroup {
  exerciseId: number
  name: string
  count: number
  best: string
  delta: string
  deltaKind: DeltaKind
  points: ExTrendPoint[]
  sessions: ExSessionRow[]
}

export interface PartSessionRow {
  dateShort: string
  dow: string
  dateMini: string
  volume: number
  sets: number
  reps: number
  barPct: number
}
export interface PartGroup { muscle: Muscle; count: number; total: number; sessions: PartSessionRow[] }

export interface ChartPoint {
  x: number; wy: number; ry: number; wyLabel: number; ryLabel: number
  wLabel: string; rLabel: string; dateLabel: string
}
export interface ChartGeometry { wLine: string; rLine: string; pts: ChartPoint[] }

export { monthDayLabel, shortMonthDay }

/** 'YYYY-MM-DD' → 로컬 Date(자정) */
function parseKey(k: string): Date {
  return new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10))
}
export function dowKr(dateKey: string): string { return dowLabel(parseKey(dateKey).getDay()) }

/** 요약 카드 제목: 루틴 있으면 루틴명, 없으면(자유운동·삭제된 루틴) "첫 운동 외 N건". */
export function sessionTitle(session: Session, routines: Routine[], exercises: Exercise[]): string {
  if (session.routineId !== FREE_ROUTINE_ID) {
    const r = routines.find((x) => x.id === session.routineId)
    if (r) return r.name
  }
  const first = session.entries[0]
  if (!first) return t('history.title.fallback')
  const name = exercises.find((e) => e.id === first.exerciseId)?.name ?? t('history.exercise.fallback')
  const more = session.entries.length - 1
  return more > 0 ? tn('history.title.more', more, { name }) : name
}

/** 그날 세션의 총 세트·총 볼륨(건너뛴 세트 제외, 드롭세트는 합산). */
export function sessionSummary(session: Session): SessionSummary {
  let sets = 0
  let volume = 0
  for (const e of session.entries) for (const x of e.sets) {
    if (x.status === 'skipped') continue
    sets += 1
    volume += setVolume(x)
  }
  return { sets, volume }
}

export function periodCutoff(period: Period, now: Date): Date | null {
  const months = period === '1개월' ? 1 : period === '3개월' ? 3 : period === '6개월' ? 6 : 0 // i18n-ok — 비교값(위 Period 정의와 동일)
  if (months === 0) return null
  // 대상 월에 now의 일자가 없으면(예: 5/31의 한 달 전=4/31) JS Date가 다음 달로 넘치므로
  // 그 달 마지막 날로 클램프한다.
  const c = new Date(now.getFullYear(), now.getMonth() - months, 1)
  const lastDay = new Date(c.getFullYear(), c.getMonth() + 1, 0).getDate()
  c.setDate(Math.min(now.getDate(), lastDay))
  return c
}

export function filterByPeriod(sessions: Session[], period: Period, now: Date): Session[] {
  const cut = periodCutoff(period, now)
  if (!cut) return sessions
  return sessions.filter((s) => new Date(s.date) >= cut)
}

/** 건너뜀 제외, 0 초과 최고 무게(없으면 0=맨몸/미기록). */
export function topWeightOf(sets: SetRecord[]): number {
  let top = 0
  for (const x of sets) {
    if (x.status === 'skipped') continue
    if (x.weight > top) top = x.weight
  }
  return top
}

/** 한 세션·한 운동의 탑세트(최고 무게, 동률이면 더 많은 횟수). */
function topSet(sets: SetRecord[]): { weight: number; reps: number } {
  let weight = 0
  let reps = 0
  for (const x of sets) {
    if (x.status === 'skipped') continue
    if (x.weight > weight || (x.weight === weight && x.reps > reps)) { weight = x.weight; reps = x.reps }
  }
  return { weight, reps }
}

/** 운동별 카드 데이터. sessions는 데모/기간 필터를 끝낸 목록(정렬 무관). */
export function buildExerciseGroups(sessions: Session[], exercises: Exercise[]): ExGroup[] {
  const asc = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const map = new Map<number, { date: string; sets: SetRecord[] }[]>()
  for (const s of asc) for (const e of s.entries) {
    const arr = map.get(e.exerciseId) ?? []
    arr.push({ date: s.date, sets: e.sets })
    map.set(e.exerciseId, arr)
  }
  const groups: (ExGroup & { lastKey: string })[] = []
  for (const [exerciseId, recs] of map) {
    // 찾은 실제 운동 이름은 exName 미적용 상태(ko 캐논)로 둔다 — 정렬·검색 로직과 화면 표시를 분리하기 위해서다.
    // en 화면에서의 영어 표시 변환은 화면 렌더 쪽(Task 9)이 exName()으로 처리한다.
    // 못 찾은 경우의 폴백은 표시 문자열이므로 sessionTitle과 동일 키로 즉시 번역한다.
    const name = exercises.find((e) => e.id === exerciseId)?.name ?? t('history.exercise.fallback')
    const tops = recs.map((r) => topSet(r.sets))
    // 맨몸 운동(무게 0)은 무게로 증감을 낼 수 없으니 횟수 기준으로 증감·최고를 표시한다.
    const allBw = tops.every((t) => t.weight <= 0)
    const maxW = Math.max(0, ...tops.map((t) => t.weight))
    const maxR = Math.max(0, ...tops.map((t) => t.reps))
    let delta = t('history.delta.first')
    let deltaKind: DeltaKind = 'first'
    if (recs.length > 1) {
      if (allBw) {
        const dr = tops[tops.length - 1].reps - tops[0].reps
        if (dr > 0) { delta = `▲ +${tn('unit.repsN', dr)}`; deltaKind = 'up' }
        else if (dr < 0) { delta = `▼ ${tn('unit.repsN', dr)}`; deltaKind = 'down' }
        else { delta = t('history.delta.flat'); deltaKind = 'flat' }
      } else {
        const diff = Math.round((tops[tops.length - 1].weight - tops[0].weight) * 10) / 10
        if (diff > 0) { delta = `▲ +${fmtWeight(diff)}`; deltaKind = 'up' }
        else if (diff < 0) { delta = `▼ ${fmtWeight(diff)}`; deltaKind = 'down' }
        else { delta = t('history.delta.flat'); deltaKind = 'flat' }
      }
    }
    const points: ExTrendPoint[] = recs.map((r, i) => ({
      weight: tops[i].weight,
      reps: tops[i].reps,
      bw: tops[i].weight <= 0,
      dateLabel: shortMonthDay(sessionDateKey(r.date)),
    }))
    const sessionRows: ExSessionRow[] = [...recs].reverse().map((r) => {
      const tw = topWeightOf(r.sets)
      return {
        dateShort: monthDayLabel(sessionDateKey(r.date)),
        dow: dowKr(sessionDateKey(r.date)),
        chips: r.sets.filter((x) => x.status !== 'skipped').map((x) => ({
          w: x.weight > 0 ? fmtWeight(x.weight) : t('common.bodyweight'),
          r: tn('unit.repsN', x.reps),
          top: x.weight > 0 && x.weight === tw,
          skipped: false,
        })),
      }
    })
    groups.push({
      exerciseId, name, count: recs.length,
      best: allBw ? tn('unit.repsN', maxR) : fmtWeight(maxW),
      delta, deltaKind, points, sessions: sessionRows,
      lastKey: sessionDateKey(recs[recs.length - 1].date),
    })
  }
  groups.sort((a, b) => b.lastKey.localeCompare(a.lastKey))
  return groups.map(({ lastKey: _lastKey, ...g }) => g)
}

/** 이중 라인차트(무게·횟수) SVG 좌표. 디자인 좌표계(W=300, 무게 28~60, 횟수 104~136). */
export function lineChartGeometry(points: ExTrendPoint[]): ChartGeometry {
  const n = points.length
  if (n === 0) return { wLine: '', rLine: '', pts: [] }
  const W = 300, padL = 18, padR = 18
  const span = W - padL - padR
  const ws = points.map((p) => p.weight)
  const rs = points.map((p) => p.reps)
  const wMin = Math.min(...ws), wMax = Math.max(...ws)
  const rMin = Math.min(...rs), rMax = Math.max(...rs)
  const mapY = (v: number, mn: number, mx: number, top: number, bot: number) =>
    mx === mn ? Math.round((top + bot) / 2) : Math.round(bot - ((v - mn) / (mx - mn)) * (bot - top))
  const pts: ChartPoint[] = points.map((p, i) => {
    const x = n > 1 ? Math.round(padL + (i * span) / (n - 1)) : Math.round(W / 2)
    const wy = mapY(p.weight, wMin, wMax, 28, 60)
    const ry = mapY(p.reps, rMin, rMax, 104, 136)
    return { x, wy, ry, wyLabel: wy - 9, ryLabel: ry + 16, wLabel: p.bw ? t('common.bodyweight') : String(kgToDisplay(p.weight)), rLabel: `${p.reps}`, dateLabel: p.dateLabel }
  })
  return {
    wLine: pts.map((p) => `${p.x},${p.wy}`).join(' '),
    rLine: pts.map((p) => `${p.x},${p.ry}`).join(' '),
    pts,
  }
}

// ── 신체(체성분) 탭 ──────────────────────────────────────
export type BodyMetricField = 'weightKg' | 'skeletalMuscleKg' | 'bodyFatPct'

/** 최신순 체성분 기록에서 한 지표의 시계열(과거→최신, 최근 limit개)만 뽑는다. */
export function buildBodySeries(metrics: BodyMetric[], field: BodyMetricField, limit = 8): { dateKey: string; value: number }[] {
  const rows: { dateKey: string; value: number }[] = []
  for (const m of metrics) {
    const v = m[field]
    if (v == null) continue
    rows.push({ dateKey: sessionDateKey(m.date), value: v })
    if (rows.length === limit) break
  }
  return rows.reverse()
}

export interface BodyChartPoint { x: number; y: number; yLabel: number; label: string; dateLabel: string }
export interface BodyChartGeometry { line: string; pts: BodyChartPoint[] }

/** 체성분 단일 지표 라인차트 SVG 좌표. 디자인 좌표계(W=300, 값 y 30~118, 날짜줄은 화면에서 y≈144). */
export function bodyChartGeometry(points: { dateKey: string; value: number }[]): BodyChartGeometry {
  const n = points.length
  if (n === 0) return { line: '', pts: [] }
  const W = 300, padL = 18, padR = 18, top = 30, bot = 118
  const span = W - padL - padR
  const vs = points.map((p) => p.value)
  const mn = Math.min(...vs), mx = Math.max(...vs)
  const pts: BodyChartPoint[] = points.map((p, i) => {
    const x = n > 1 ? Math.round(padL + (i * span) / (n - 1)) : Math.round(W / 2)
    const y = mx === mn ? Math.round((top + bot) / 2) : Math.round(bot - ((p.value - mn) / (mx - mn)) * (bot - top))
    return { x, y, yLabel: y - 9, label: `${Math.round(p.value * 10) / 10}`, dateLabel: shortMonthDay(p.dateKey) }
  })
  return { line: pts.map((p) => `${p.x},${p.y}`).join(' '), pts }
}

/** 부위별 카드 데이터. sessions는 데모/기간 필터를 끝낸 목록(정렬 무관). */
export function buildPartGroups(sessions: Session[], exercises: Exercise[]): PartGroup[] {
  const muscleOf = new Map<number, Muscle>()
  for (const e of exercises) if (e.id != null) muscleOf.set(e.id, e.muscle)
  const asc = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const map = new Map<Muscle, Map<string, { volume: number; sets: number; reps: number }>>()
  for (const s of asc) {
    const dk = sessionDateKey(s.date)
    for (const e of s.entries) {
      const m = muscleOf.get(e.exerciseId)
      if (!m) continue
      const byDate = map.get(m) ?? new Map<string, { volume: number; sets: number; reps: number }>()
      map.set(m, byDate)
      const cur = byDate.get(dk) ?? { volume: 0, sets: 0, reps: 0 }
      for (const x of e.sets) {
        if (x.status === 'skipped') continue
        cur.sets += 1
        cur.reps += x.reps
        cur.volume += setVolume(x)
      }
      byDate.set(dk, cur)
    }
  }
  const groups: (PartGroup & { lastKey: string })[] = []
  for (const [muscle, byDate] of map) {
    const dks = [...byDate.keys()].sort()
    const maxVol = Math.max(1, ...dks.map((d) => byDate.get(d)!.volume))
    const sessionRows: PartSessionRow[] = dks.map((d) => {
      const v = byDate.get(d)!
      return {
        dateShort: monthDayLabel(d), dow: dowKr(d), dateMini: shortMonthDay(d),
        volume: v.volume, sets: v.sets, reps: v.reps,
        barPct: Math.max(8, Math.round((100 * v.volume) / maxVol)),
      }
    })
    groups.push({
      muscle, count: dks.length,
      total: dks.reduce((a, d) => a + byDate.get(d)!.volume, 0),
      sessions: sessionRows,
      lastKey: dks[dks.length - 1],
    })
  }
  groups.sort((a, b) => b.lastKey.localeCompare(a.lastKey))
  return groups.map(({ lastKey: _lastKey, ...g }) => g)
}
