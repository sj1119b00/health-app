import { db } from '../db'
import { listAllSessions, listExercises, listRoutines, listBodyMetrics, getSettings } from '../repo'
import { getDemoRoutineId } from '../lib/demo'
import { getLang, t, type Lang, type MsgKey } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { dateKey } from '../logic/calendar'
import { gritToday } from '../logic/grit'
import { interviewSignals } from '../routineChange/plan'
import { PARTS, mondayOf, partOf, weeks, type Part } from '../home/homeData'
import { dayKeys, daysLogged, fieldStats, goalDays, streak } from '../tracker/summary'
import { listTrackers } from '../tracker/store'
import { listChats, listMemory } from './store'
import { KNOWLEDGE, mealRange, proteinRange } from './knowledge'
import type { AgentContext } from '../agent/types'
import type { BodyMetric, Exercise, Routine, Session, Settings } from '../types'
import type { Tracker, TrackerEntry } from '../tracker/types'
import type { AIChatRecord, AIMemoryItem, Fact, FactKind, FactPack, Series } from './types'

/**
 * Fact Pack(스펙 7.2): 전 기간 기록을 앱이 계산한 사실 묶음. 모델은 사실 id만 고르고 숫자는 앱이 그린다.
 * 기록 필터는 홈과 같다(체험 루틴 기록 제외) — 같은 답 안·홈 카드와 숫자가 어긋나지 않게.
 * data = 프롬프트에 넣는 모양(크기 목표 40,000자, 넘으면 덜 한 운동의 주별 시계열부터 줄인다). 1RM은 넣지 않는다(재구현 금지).
 */
export interface FactPackInput {
  sessions: Session[]; exercises: Exercise[]; routines: Routine[]; settings: Settings; body: BodyMetric[]
  memory: AIMemoryItem[]; summaries: AIChatRecord[]; trackers: Tracker[]; entries: TrackerEntry[]
  demoRoutineId: number | null; now: Date; lang: Lang
}
const DAY = 864e5
export const PACK_TARGET = 40000
const r1 = (v: number) => Math.round(v * 10) / 10

export function buildFactPack(input: FactPackInput): FactPack {
  const { now } = input
  const nowMs = now.getTime()
  const sessions = input.sessions
    .filter((s) => s.routineId !== input.demoRoutineId && Number.isFinite(Date.parse(s.date)) && Date.parse(s.date) <= nowMs)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  const routines = input.routines.filter((r) => r.id !== input.demoRoutineId && !r.aiArchived)
  const byId = new Map(input.exercises.filter((e) => e.id !== undefined).map((e) => [e.id!, e]))
  const facts: Record<string, Fact> = {}
  const series: Record<string, Series> = {}
  const put = (id: string, kind: FactKind, value: number, label: string, extra: Partial<Fact> = {}) => { facts[id] = { id, kind, value, label, ...extra } }
  const L = (key: MsgKey, p?: Record<string, string | number>) => t(key, p)
  const name = (id: number) => exName(byId.get(id)?.name ?? '')
  const done = (s: Session, id?: number) => s.entries.filter((e) => id === undefined || e.exerciseId === id).flatMap((e) => e.sets.filter((x) => x.status !== 'skipped' && x.reps > 0 && x.weight >= 0))
  const inWin = (s: Session, from: number, to: number) => { const at = Date.parse(s.date); return at > nowMs - to * DAY && at <= nowMs - from * DAY }
  const days = (ss: Session[]) => new Set(ss.map((s) => dateKey(new Date(s.date)))).size

  // ── 요약·빈도(운동한 날 수 기준 — 홈 "평소 주 N회"와 같은 셈) ──
  const n = sessions.length
  put('sum:sessions', 'times', n, L('rdc.f.sessions'))
  if (n) {
    const first = Date.parse(sessions[0].date), last = Date.parse(sessions[n - 1].date)
    put('sum:first', 'date', first, L('rdc.f.first'))
    put('sum:last', 'date', last, L('rdc.f.last'))
    const dayStart = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }
    put('sum:daysSince', 'days', Math.max(0, Math.round((dayStart(nowMs) - dayStart(last)) / DAY)), L('rdc.f.daysSince'))
    put('freq:all', 'perWeek', r1(days(sessions) / Math.max(1, (nowMs - first) / (7 * DAY))), L('rdc.f.freqAll'))
    put('freq:4w', 'perWeek', r1(days(sessions.filter((s) => inWin(s, 0, 28))) / 4), L('rdc.f.freq'))
    put('freq:prev4w', 'perWeek', r1(days(sessions.filter((s) => inWin(s, 28, 56))) / 4), L('rdc.f.freq'))
  }

  // 주별 운동한 날 수(최근 8주, 이번 주 포함) — 막대 블록 weeklyCount
  series['freq:weekly'] = { id: 'freq:weekly', label: L('rdc.f.freq'), unit: 'times', points: weeks(sessions, now, 8).map((w) => ({ at: dateKey(w.start), v: w.days })) }

  // ── 운동별(실제로 한 운동 전부) ──
  const signals = interviewSignals({ date: dateKey(now), sessions, routines, catalog: input.exercises, facts: [], consultation: [] } as AgentContext)
  const exIds = [...new Set(sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)))].filter((id) => byId.has(id))
  const counts = new Map<number, number>()
  for (const id of exIds) {
    const tops = sessions.flatMap((s) => {
      const st = done(s, id)
      if (!st.length) return []
      const w = Math.max(...st.map((x) => x.weight))
      return [{ at: Date.parse(s.date), w, r: Math.max(...st.filter((x) => x.weight === w).map((x) => x.reps)) }]
    })
    if (!tops.length) continue
    counts.set(id, tops.length)
    const ex = name(id)
    const prW = Math.max(...tops.map((x) => x.w))
    if (prW > 0) {
      put(`ex:${id}:pr`, 'kg', prW, L('rdc.f.pr', { ex }))
      put(`ex:${id}:prDate`, 'date', tops.find((x) => x.w === prW)!.at, L('rdc.f.prDate', { ex }))
    } else put(`ex:${id}:bestReps`, 'reps', Math.max(...tops.map((x) => x.r)), L('rdc.f.bestReps', { ex }))
    const last = tops[tops.length - 1]
    put(`ex:${id}:last`, 'kg', last.w, L('rdc.f.exLast', { ex }))
    put(`ex:${id}:lastReps`, 'reps', last.r, L('rdc.f.exLastReps', { ex }))
    put(`ex:${id}:sessions`, 'times', tops.length, L('rdc.f.exSessions', { ex }))
    for (const [suffix, from, to] of [['4w', 0, 28], ['Prev4w', 28, 56]] as const) {
      const win = tops.filter((x) => x.at > nowMs - to * DAY && x.at <= nowMs - from * DAY)
      if (!win.length) continue
      const w = Math.max(...win.map((x) => x.w))
      put(`ex:${id}:top${suffix}`, 'kg', w, L('rdc.f.top', { ex }))
      put(`ex:${id}:reps${suffix}`, 'reps', Math.max(...win.filter((x) => x.w === w).map((x) => x.r)), L('rdc.f.reps', { ex }))
    }
    put(`ex:${id}:sets4w`, 'sets', sessions.filter((s) => inWin(s, 0, 28)).reduce((a, s) => a + done(s, id).length, 0), L('rdc.f.exSets', { ex }))
    const stalled = signals.find((s) => s.type === 'stalled' && s.exerciseId === id)
    if (stalled && stalled.type === 'stalled') put(`ex:${id}:plateau`, 'weeksRun', stalled.weeks, L('rdc.f.plateau', { ex }), { tone: 'warn' })
    // 주별 최고 무게(최근 26주, 기록 있는 주만)
    if (prW > 0) {
      const byWeek = new Map<string, number>()
      for (const x of tops) if (x.at > nowMs - 26 * 7 * DAY) { const k = dateKey(mondayOf(new Date(x.at))); byWeek.set(k, Math.max(byWeek.get(k) ?? 0, x.w)) }
      const points = [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([at, v]) => ({ at, v }))
      let i = points.length - 1
      while (i > 0 && points[i - 1].v === points[points.length - 1].v) i--
      series[`ex:${id}:weekly`] = { id: `ex:${id}:weekly`, label: L('rdc.f.top', { ex }), unit: 'kg', points, ...(points.length - i >= 2 ? { flatFrom: i } : {}) }
    }
  }

  // ── 부위별 주 평균 세트(최근 4주 / 그 전 4주) ──
  const partSets = (from: number, to: number) => {
    const out: Partial<Record<Part, number>> = {}
    for (const s of sessions) if (inWin(s, from, to)) for (const e of s.entries) {
      const meta = byId.get(e.exerciseId); if (!meta) continue
      const k = e.sets.filter((x) => x.status !== 'skipped').length
      if (k) out[partOf(meta)] = (out[partOf(meta)] ?? 0) + k
    }
    return out
  }
  const cur = partSets(0, 28), prev = partSets(28, 56)
  for (const p of PARTS) {
    const part = t(`hw.part.${p}` as MsgKey)
    put(`part:${p}:sets4w`, 'setsPerWeek', r1((cur[p] ?? 0) / 4), L('rdc.f.partSets', { part }))
    put(`part:${p}:setsPrev4w`, 'setsPerWeek', r1((prev[p] ?? 0) / 4), L('rdc.f.partSets', { part }))
  }

  // ── 그릿 ──
  if (n) {
    const g = gritToday(sessions, now)
    put('grit:now', 'grit', g, L('rdc.f.gritNow'))
    put('grit:delta7', 'signed', g - gritToday(sessions, new Date(nowMs - 7 * DAY)), L('rdc.f.gritDelta'))
  }

  // ── 신체·계산(체중 × 기준표) ──
  const metrics = input.body.filter((m) => Number.isFinite(Date.parse(m.date))).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  const lastOf = <K extends keyof BodyMetric>(k: K) => [...metrics].reverse().find((m) => m[k] != null)
  const lw = lastOf('weightKg'), weight = lw?.weightKg ?? input.settings.bodyWeightKg
  if (weight) {
    put('body:weight', 'kg', weight, L('rdc.f.weight'))
    if (lw) put('body:weightDate', 'date', Date.parse(lw.date), L('rdc.f.weightDate'))
    const day = proteinRange(weight)
    put('calc:protein.daily', 'gRange', day.lo, L('rdc.f.proteinDaily'), { hi: day.hi })
    const m3 = mealRange(day, 3), m4 = mealRange(day, 4)
    put('calc:protein.meal3', 'gRange', m3.lo, L('rdc.f.proteinMeal3'), { hi: m3.hi })
    put('calc:protein.meal4', 'gRange', m4.lo, L('rdc.f.proteinMeal4'), { hi: m4.hi })
  }
  const muscle = lastOf('skeletalMuscleKg')?.skeletalMuscleKg ?? input.settings.skeletalMuscleKg
  if (muscle) put('body:muscle', 'kg', muscle, L('rdc.f.muscle'))
  const fat = lastOf('bodyFatPct')?.bodyFatPct
  if (fat != null) put('body:fat', 'pct', fat, L('rdc.f.fat'))
  const wSeries = metrics.filter((m) => m.weightKg != null).slice(-24).map((m) => ({ at: dateKey(new Date(m.date)), v: m.weightKg! }))
  if (wSeries.length) series['body:weight'] = { id: 'body:weight', label: L('rdc.f.weight'), unit: 'kg', points: wSeries }

  // ── 일반 기준표 ──
  for (const [id, k] of Object.entries(KNOWLEDGE)) put(id, 'range', k.lo, L(`rdc.${id.replace(":", ".")}` as MsgKey), { ...(k.hi !== undefined ? { hi: k.hi } : {}), unit: k.unit })

  // ── 내 기록장(앱 요약) ──
  const trackers = input.trackers.filter((tr) => !tr.archived)
  for (const tr of trackers) {
    const es = input.entries.filter((e) => e.trackerUid === tr.uid)
    for (const f of tr.fields.filter((x) => !x.hidden && (x.type === 'number' || x.type === 'rating' || x.type === 'check'))) {
      const st = fieldStats(tr, es, f.key, now), unit = f.type === 'number' ? f.unit ?? '' : '', nm = tr.name.includes(f.name) ? tr.name : `${tr.name} · ${f.name}` // "단백질 기록 단백질"처럼 겹치지 않게
      const base = `tr:${tr.uid}:${f.key}`
      if (st.today !== undefined) put(`${base}:today`, 'tracker', st.today, L('rdc.f.trToday', { name: nm }), { unit })
      if (st.avg7 !== undefined) put(`${base}:avg7`, 'tracker', st.avg7, L('rdc.f.trAvg7', { name: nm }), { unit })
      if (st.sum7 !== undefined) put(`${base}:sum7`, 'tracker', st.sum7, L('rdc.f.trSum7', { name: nm }), { unit })
      if (st.avg28 !== undefined) put(`${base}:avg28`, 'tracker', st.avg28, L('rdc.f.trAvg28', { name: nm }), { unit })
      for (const [span, vals] of [['daily7', st.daily7], ['daily28', st.daily28]] as const) {
        const keys = dayKeys(now, vals.length)
        series[`${base}:${span}`] = { id: `${base}:${span}`, label: nm, unit: 'tracker', trackerUnit: unit, points: vals.map((v, i) => ({ at: keys[i], v: v ?? 0 })) }
      }
    }
    put(`tr:${tr.uid}:days7`, 'days', daysLogged(es, now, 7), L('rdc.f.trDays7', { name: tr.name }))
    put(`tr:${tr.uid}:streak`, 'days', streak(es, now), L('rdc.f.trStreak', { name: tr.name }))
    if (tr.goal) put(`tr:${tr.uid}:goalDays7`, 'days', goalDays(tr, es, now, 7), L('rdc.f.trGoalDays7', { name: tr.name }))
  }

  // ── 프롬프트 데이터 ──
  const val = (f: Fact) => (f.kind === 'date' ? dateKey(new Date(f.value)) : f.hi !== undefined ? [f.value, f.hi] : f.kind === 'range' ? `${f.value}+` : f.value)
  const pick = (prefix: string) => Object.fromEntries(Object.values(facts).filter((f) => f.id.startsWith(prefix)).map((f) => [f.id, val(f)]))
  const exData = exIds.filter((id) => counts.has(id)).map((id) => {
    const e = byId.get(id)!
    return {
      id, name: name(id), part: partOf(e), equipment: e.equipment, ...(e.isolation ? { isolation: true } : {}),
      sessions: counts.get(id)!,
      facts: pick(`ex:${id}:`),
      weekly: (series[`ex:${id}:weekly`]?.points ?? []).slice(-8).map((p) => [p.at, p.v]),
      signals: signals.filter((s) => 'exerciseId' in s && s.exerciseId === id).map((s) => s.type),
    }
  })
  const setsOf = (sets: Session['entries'][number]['sets']) => sets.filter((x) => x.status !== 'skipped').map((x) => (x.drops?.length ? [x.weight, x.reps, x.drops.map((d) => [d.weight, d.reps])] : [x.weight, x.reps]))
  const routineName = (rid: number) => input.routines.find((r) => r.id === rid)?.name ?? null
  const textFields = (tr: Tracker) => new Set(tr.fields.filter((f) => f.type === 'text').map((f) => f.key))
  const data: Record<string, unknown> = {
    today: dateKey(now), lang: input.lang,
    summary: { ...pick('sum:'), ...pick('freq:') },
    exercises: exData,
    parts: pick('part:'),
    routines: routines.map((r) => ({ id: r.id, name: r.name, exercises: r.exercises.map((e) => ({ exerciseId: e.exerciseId, name: name(e.exerciseId), targetWeight: e.targetWeight, targetReps: e.targetReps, targetSets: e.targetSets, restSeconds: e.restSeconds, ...(e.setTargets?.length ? { setTargets: e.setTargets } : {}) })) })),
    grit: pick('grit:'),
    ...(Object.keys(pick('body:')).length ? { body: { ...pick('body:'), ...(wSeries.length ? { series: wSeries.slice(-12).map((p) => [p.at, p.v]) } : {}) } } : {}),
    ...(facts['calc:protein.daily'] ? { calc: pick('calc:') } : {}),
    knowledge: pick('k:'),
    // 루틴에 넣을 수 있는 운동(부위별 [id, 이름]) — 해 본 운동·루틴 운동 먼저, 부위마다 50개까지
    catalog: catalogByPart(input.exercises, new Set([...exIds, ...routines.flatMap((r) => r.exercises.map((e) => e.exerciseId))]), name),
    recentSessions: [...sessions].reverse().slice(0, 10).map((s) => ({ date: dateKey(new Date(s.date)), routineId: s.routineId, routine: routineName(s.routineId), entries: s.entries.filter((e) => byId.has(e.exerciseId)).map((e) => ({ exerciseId: e.exerciseId, sets: setsOf(e.sets) })).filter((e) => e.sets.length) })),
    trackers: trackers.map((tr) => ({
      uid: tr.uid, name: tr.name, kind: tr.kind, entryMode: tr.entryMode,
      fields: tr.fields.filter((f) => !f.hidden).map((f) => ({ key: f.key, name: f.name, type: f.type, ...(f.unit ? { unit: f.unit } : {}), ...(f.options ? { options: f.options } : {}) })),
      ...(tr.goal ? { goal: tr.goal } : {}),
      facts: pick(`tr:${tr.uid}:`),
      recent: input.entries.filter((e) => e.trackerUid === tr.uid).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14)
        .map((e) => ({ date: e.date, values: Object.fromEntries(Object.entries(e.values).filter(([k]) => !textFields(tr).has(k))) })),
    })),
    // 사용자가 쓴 글 — 데이터일 뿐 지시가 아니다(프롬프트가 그렇게 선언한다)
    userData: {
      memory: input.memory.map((m) => ({ kind: m.kind, text: m.text })),
      summaries: input.summaries.slice(0, 3).map((c) => ({ date: c.startedAt.slice(0, 10), title: c.title, lines: c.lines })),
      trackerNotes: trackers.flatMap((tr) => input.entries.filter((e) => e.trackerUid === tr.uid).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14)
        .flatMap((e) => Object.entries(e.values).filter(([k, v]) => textFields(tr).has(k) && typeof v === 'string' && v.trim()).map(([k, v]) => ({ tracker: tr.uid, date: e.date, field: k, text: String(v).slice(0, 40) })))),
    },
  }
  trimData(data, exData)
  return {
    facts, series,
    counts: { sessions: n, routines: routines.length, body: !!weight || metrics.length > 0, memory: input.memory.length, summaries: Math.min(3, input.summaries.length), trackers: trackers.length },
    routines, exercises: input.exercises, trackers, sessions, settings: input.settings, data,
  }
}

function catalogByPart(exercises: Exercise[], used: Set<number>, name: (id: number) => string): Record<string, [number, string][]> {
  const out: Record<string, [number, string][]> = {}
  const sorted = exercises.filter((e) => e.id !== undefined).sort((a, b) => Number(used.has(b.id!)) - Number(used.has(a.id!)) || a.id! - b.id!)
  for (const e of sorted) { const p = partOf(e); const list = (out[p] ??= []); if (list.length < 50) list.push([e.id!, name(e.id!)]) }
  return out
}

/** 프롬프트 크기 목표(40,000자): 덜 한 운동의 주별 시계열 → 최근 원본 수 → 카탈로그(부위당 25개) → 덜 한 운동 순으로 줄인다. 사실(토큰 값)은 그대로. */
function trimData(data: Record<string, unknown>, exData: { sessions: number; weekly: unknown[] }[]): void {
  const size = () => JSON.stringify(data).length
  for (const e of [...exData].sort((a, b) => a.sessions - b.sessions)) { if (size() <= PACK_TARGET) return; e.weekly = [] }
  for (const keep of [5, 3]) { if (size() <= PACK_TARGET) return; data.recentSessions = (data.recentSessions as unknown[]).slice(0, keep) }
  if (size() > PACK_TARGET) for (const list of Object.values(data.catalog as Record<string, unknown[]>)) list.splice(25)
  const order = [...exData].sort((a, b) => a.sessions - b.sessions)
  while (size() > PACK_TARGET && exData.length > 12) exData.splice(exData.indexOf(order.shift()!), 1)
}

/** DB에서 모은 Fact Pack(지난 상담 요약은 끝난 것 최근 3개, 기억 전부). */
export async function collectFactPack(now = new Date()): Promise<FactPack> {
  const [sessions, exercises, routines, settings, body, memory, chats, trackers, entries] = await Promise.all([
    listAllSessions(), listExercises(), listRoutines(), getSettings(), listBodyMetrics(), listMemory(), listChats(), listTrackers(), db.trackerEntries.toArray(),
  ])
  return buildFactPack({ sessions, exercises, routines, settings, body, memory, summaries: chats.filter((c) => c.status === 'complete').slice(0, 3), trackers, entries, demoRoutineId: getDemoRoutineId(), now, lang: getLang() })
}
