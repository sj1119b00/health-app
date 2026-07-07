import type { SessionEntry, SetRecord } from '../types'
import {
  PROGRESSION_CONSECUTIVE, PROGRESSION_WINDOW, REP_TOL, STUCK_MARGIN,
  DELOAD_PCT, MAX_BUMP_STEPS, CEILING_RECENT_DAYS, CEIL_MIN, CEIL_MAX, WEIGHT_EPS,
  BIG_JUMP_FRAC, PATTERN_RECENT_N, PATTERN_MIN_SESSIONS,
} from './suggestionConstants'

/** 목표별 반복수 범위(더블 프로그레션 하한·상한). */
export interface RepRange { lo: number; hi: number }
import { elapsedDays } from './detraining'
import { roundToIncrement } from './prescription'

/** 실제로 가장 많이 든 무게(동률이면 높은 쪽). 수행 세트만 대상. */
export function representativeWeight(sets: SetRecord[]): number {
  const performed = sets.filter((s) => s.status !== 'skipped')
  const counts = new Map<number, number>()
  for (const s of performed) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1)
  let best = 0
  let bestCount = -1
  for (const [w, c] of counts) {
    if (c > bestCount || (c === bestCount && w > best)) { best = w; bestCount = c }
  }
  return best
}

/** 모든 세트를 목표 무게·횟수 이상으로, 스킵 없이, 목표 세트 수만큼 완수했는가. */
export function metTarget(entry: SessionEntry): boolean {
  return (
    entry.sets.length === entry.targetSets &&
    entry.sets.every((s) => s.status !== 'skipped' && s.weight >= entry.targetWeight && s.reps >= entry.targetReps)
  )
}

/** 최신순 엔트리 배열에서 최근 N회 연속 목표 달성이면 증량. */
export function shouldRaise(entriesNewestFirst: SessionEntry[]): boolean {
  if (entriesNewestFirst.length < PROGRESSION_CONSECUTIVE) return false
  return entriesNewestFirst.slice(0, PROGRESSION_CONSECUTIVE).every(metTarget)
}

// ── 기록 기반 자가학습 더블 프로그레션 ─────────────────────────
// 세션 저장 목표값(targetReps/targetWeight)에 의존하지 않는다 — 자유운동에선 가짜라서.
// 실제 weight×reps×status + 날짜만 본다. 전부 제안용(자동 적용 X).

const median = (xs: number[]): number => {
  const a = [...xs].sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
const clampN = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))
/** "같은 무게" 판정 band(kg). 절대 0.5kg, 단 증분의 절반 미만으로 캡(진짜 1증분은 절대 안 묶이게). */
const sameBand = (inc: number): number => Math.min(WEIGHT_EPS, 0.49 * inc)

/**
 * 작업무게: 빈도 ≥2인 최빈 무게(동률이면 높은 쪽). 모두 다르면(피라미드/탑싱글) 총 반복수가 가장 많은 무게.
 * representativeWeight와 달리 단발 저반복 헤비싱글이 작업무게를 납치하지 않는다(작업은 반복 많은 곳에서). skipped 제외.
 */
export function workingWeight(sets: SetRecord[]): number {
  const performed = sets.filter((s) => s.status !== 'skipped')
  if (performed.length === 0) return 0
  // 1) 빈도 ≥2인 최빈 무게(동률이면 높은 쪽) — 보통의 스트레이트 세트.
  const counts = new Map<number, number>()
  for (const s of performed) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1)
  let best = 0
  let bestCount = 1
  for (const [wt, c] of counts) {
    if (c >= 2 && (c > bestCount || (c === bestCount && wt > best))) { best = wt; bestCount = c }
  }
  if (bestCount >= 2) return best
  // 2) 전부 다른 무게(피라미드/탑싱글): 총 반복수가 가장 많은 무게(동률이면 높은 쪽).
  //    → 단발 저반복 헤비싱글이 작업무게를 납치하지 않는다(작업은 반복수 많은 곳에서 일어남).
  const repsByWeight = new Map<number, number>()
  for (const s of performed) repsByWeight.set(s.weight, (repsByWeight.get(s.weight) ?? 0) + s.reps)
  let wBest = 0
  let repsBest = -1
  for (const [wt, r] of repsByWeight) {
    if (r > repsBest || (r === repsBest && wt > wBest)) { wBest = wt; repsBest = r }
  }
  return wBest
}

/** 작업무게 부근 세트들의 reps 중앙값(MIN 아님 → 마지막 한 세트 노이즈에 강함). 없으면 null. */
export function sessionReps(entry: SessionEntry, inc: number): number | null {
  const W = workingWeight(entry.sets)
  const band = sameBand(inc)
  const at = entry.sets.filter((s) => s.status !== 'skipped' && Math.abs(s.weight - W) <= band)
  if (at.length === 0) return null
  return Math.round(median(at.map((s) => s.reps)))
}

/** 최근 세션 reps의 일관된 패턴(중앙값). 표본 부족하거나 들쭉날쭉(중앙값 ±REP_TOL 이탈 2회 이상)이면 null. */
function consistentReps(repsChrono: number[]): number | null {
  const recent = repsChrono.slice(-PATTERN_RECENT_N)
  if (recent.length < PATTERN_MIN_SESSIONS) return null
  const m = Math.round(median(recent))
  const near = recent.filter((r) => Math.abs(r - m) <= REP_TOL).length
  return near >= recent.length - 1 ? m : null
}

/**
 * 개인 천장 학습: 과거에 "무게를 올린" 시점의 직전(OLD) 무게 reps를 표본으로 모아 중앙값.
 * 증량 이력 없으면 콜드스타트(목표범위 상한 range.hi), lowConfidence. 클램프도 목표범위 기준.
 * 단(P0-4) 사용자의 일관된 작업 reps가 목표범위 밖이면(늘 5회 5×5·늘 20회+ 고반복) 범위로 강제하지
 * 않고 그 패턴을 따른다 — 코치가 아니라 기록앱("너를 따라간다"). patternOut이 그 표시.
 */
export function learnCeiling(
  history: { date: string; entry: SessionEntry }[], inc: number, range: RepRange,
): { ceiling: number; lowConfidence: boolean; patternOut: boolean } {
  const band = sameBand(inc)
  const chrono = [...history].reverse() // oldest → newest
  const pts = chrono
    .map((h) => ({ date: h.date, w: workingWeight(h.entry.sets), reps: sessionReps(h.entry, inc) }))
    .filter((p): p is { date: string; w: number; reps: number } => p.reps != null)

  const samples: number[] = []
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]
    const cur = pts[i]
    const gap = Math.abs(elapsedDays(prev.date, Date.parse(cur.date)))
    const realBump = cur.w >= prev.w + inc - band // 진짜 1증분 이상 ↑(부동소수 슬랙만)
    const sane = cur.w - prev.w <= MAX_BUMP_STEPS * inc // 오타/단위오류 점프 제외
    const recent = gap <= CEILING_RECENT_DAYS // 오래된 시기는 지금을 정의 못 함
    if (realBump && sane && recent) samples.push(prev.reps) // OLD 무게의 reps = 천장 표본
  }
  const pattern = consistentReps(pts.map((p) => p.reps))
  const patternOut = pattern != null && (pattern < range.lo || pattern > range.hi)
  if (samples.length === 0) {
    const cold = patternOut && pattern != null ? pattern : range.hi // 콜드 = 패턴 없으면 목표범위 상한
    return { ceiling: clampN(cold, CEIL_MIN, CEIL_MAX), lowConfidence: true, patternOut }
  }
  const sorted = [...samples].sort((a, b) => a - b)
  const core = sorted.length >= 4 ? sorted.slice(1, -1) : sorted // ≥4면 1상·1하 트림
  let c = Math.round(median(core))
  if (!patternOut) c = clampN(c, range.lo, range.hi + 4) // 목표범위 기준 band(개인차로 상한 약간 위까지 허용)
  return { ceiling: clampN(c, CEIL_MIN, CEIL_MAX), lowConfidence: samples.length === 1, patternOut }
}

/** 최신부터 같은 작업무게가 이어지는 구간의 reps(최신우선). band 밖이거나 null이면 멈춘다. */
export function sameWeightRun(history: { entry: SessionEntry }[], inc: number): number[] {
  const band = sameBand(inc)
  const W = workingWeight(history[0].entry.sets)
  const out: number[] = []
  for (const h of history) {
    if (Math.abs(workingWeight(h.entry.sets) - W) > band) break
    const r = sessionReps(h.entry, inc)
    if (r == null) break
    out.push(r)
  }
  return out
}

export type Decision =
  | { kind: 'deload'; weight: number; ceiling: number; lastReps: number; reason: 'decline' | 'stuck' | 'returned' }
  | { kind: 'bump'; weight: number; repsReset: number; ceiling: number; lastReps: number }
  | { kind: 'build'; ceiling: number; lastReps: number | null }

/**
 * 같은 작업무게의 reps 추이로 결정: decline → stuck-low → bump → build (먼저 맞는 것).
 * range는 목표별 반복수 범위. history는 최신우선. 디트레이닝(장기공백)은 호출 전 처리 전제.
 */
export function decideProgression(
  history: { date: string; entry: SessionEntry }[], inc: number, range: RepRange,
): Decision & { lowConfidence: boolean } {
  const base = workingWeight(history[0].entry.sets)
  const { ceiling: learned, lowConfidence, patternOut } = learnCeiling(history, inc, range)
  // P0-2: 증분이 현재 무게 대비 큰 점프(경량·고립, 예 레터럴 5→7.5kg=+50%)면 천장을 목표범위
  // 상한까지 올려 늦게 증량 → 점프 후 붕괴(톱니) 완화. 단 범위 밖 패턴(P0-4)은 그대로 따른다.
  const bigJump = base > 0 && inc > 0 && inc / base > BIG_JUMP_FRAC
  const ceiling = bigJump && !patternOut ? Math.max(learned, range.hi) : learned
  // P0-4: 저반복 패턴이면 하한도 천장 아래로 — 늘 5회(5×5)를 "너무 무거움(stuck)"으로 오판하지 않는다.
  const floor = Math.min(range.lo, ceiling)
  const run = sameWeightRun(history, inc)
  const r0 = run[0] ?? null
  const r1 = run[1] ?? null
  const enough = run.length >= PROGRESSION_WINDOW
  const deloadWeight = (): number => {
    const w = roundToIncrement(base * (1 - DELOAD_PCT), inc)
    return Math.max(inc, Math.min(w, base - inc)) // 항상 진짜 ≥1증분 하락
  }

  // (A) DECLINE — reps가 흔들림 이상으로 후퇴(중앙값 기반이라 마지막 한 세트엔 안 흔들림).
  if (enough && r0 != null && r1 != null && r0 < r1 - REP_TOL) {
    const gap = Math.abs(elapsedDays(history[1].date, Date.parse(history[0].date)))
    const reason = gap > CEILING_RECENT_DAYS ? 'returned' : 'decline'
    return { kind: 'deload', weight: deloadWeight(), ceiling, lastReps: r0, reason, lowConfidence }
  }
  // (B) STUCK-LOW — 정체인데 하한(floor)보다 낮음 = 너무 무거움(목표별·패턴 존중).
  if (enough && r0 != null && r1 != null && r0 <= r1 + REP_TOL && r0 <= floor - STUCK_MARGIN) {
    return { kind: 'deload', weight: deloadWeight(), ceiling, lastReps: r0, reason: 'stuck', lowConfidence }
  }
  // (C) BUMP — 천장(목표 reps)에 도달한 채 정체. 증량은 천장을 실제로 찍어야(조기발화 방지),
  //     정체 판정만 ±1회 슬랙. 리셋은 하한(저반복 패턴이면 그 천장).
  if (enough && r0 != null && r1 != null && r0 <= r1 + REP_TOL && r0 >= ceiling) {
    const weight = roundToIncrement(base + inc, inc)
    return { kind: 'bump', weight, repsReset: floor, ceiling, lastReps: r0, lowConfidence }
  }
  // (D) BUILD — 아직 천장 전, 또는 같은무게 기록 부족.
  return { kind: 'build', ceiling, lastReps: r0, lowConfidence }
}
