import type { Session } from '../types'
import { dateKey } from './calendar'

// 그릿 지수 규칙 상수 (설계: docs/superpowers/specs/2026-07-04-grit-index-design.md)
export const GRIT_GAIN = 6            // 하루 최대 상승치. 시간제 도입 전 날들은 고정 +6
export const GRIT_GRACE_DAYS = 3      // 마지막 운동 후 3일까지 감소 없음
export const GRIT_DECAY = 4           // 4일째부터 하루 −4
export const GRIT_DECAY_LATE = 8      // 21일 초과부터 하루 −8
export const GRIT_LATE_AFTER_DAYS = 21

// 시간제 적립 시작일(로컬 dateKey). 이 날부터 하루 총 운동 시간에 따라 +1~+6.
// 이전 날들은 기존 규칙(+6)을 유지해 이미 쌓인 점수가 소급으로 변하지 않는다.
// 배포 "다음 날"로 잡는다: 당일로 잡으면 구버전으로 이미 +6 적립·표시된 그날 점수가
// 업데이트 도착 순간 시간제로 재계산되어 말없이 내려간다(그릿은 저장 기록의 순수 리플레이).
export const GRIT_DURATION_FROM = '2026-07-07'

// (분 상한, 상승치) 오름차순. 마지막 구간(50분 초과)은 GRIT_GAIN.
const DURATION_STEPS: [number, number][] = [[20, 1], [30, 2], [35, 3], [40, 4], [50, 5]]

/** 하루 총 운동 시간(초) → 상승치. ≤20분 1 · ≤30분 2 · ≤35분 3 · ≤40분 4 · ≤50분 5 · 초과 6. */
export function gritGainForDuration(totalSec: number): number {
  const min = totalSec / 60
  for (const [cap, gain] of DURATION_STEPS) if (min <= cap) return gain
  return GRIT_GAIN
}

export interface GritTier { name: string; min: number }

// 칭호 구간. 내려가면 강등된다.
export const GRIT_TIERS: GritTier[] = [
  { name: '시동', min: 0 },
  { name: '꾸준', min: 50 },
  { name: '성실', min: 150 },
  { name: '독종', min: 300 },
  { name: '강철', min: 600 },
  { name: '괴물', min: 1000 },
]

/** 점수 → 현재 칭호 + 다음 칭호(최고면 null). */
export function gritTier(score: number): { name: string; next: GritTier | null } {
  let cur = GRIT_TIERS[0]
  let next: GritTier | null = null
  for (let i = 0; i < GRIT_TIERS.length; i++) {
    if (score >= GRIT_TIERS[i].min) cur = GRIT_TIERS[i]
    else { next = GRIT_TIERS[i]; break }
  }
  return { name: cur.name, next }
}

export interface GritPoint { date: string; score: number }

/** dateKey(로컬 YYYY-MM-DD) → 로컬 자정 Date */
function dayFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * 세션 기록을 하루 단위로 리플레이해 그릿 곡선을 만든다.
 * - origin==='workout' 세션만 적립 대상(옛/import/백필 미적립).
 * - 하루 1회 적립. 무게·횟수 무관.
 *   GRIT_DURATION_FROM 전날까지 +6 고정, 그날부터는 하루 총 운동 시간별 +1~+6.
 * - 운동 안 한 날: 마지막 운동 후 연속 휴식일 restRun 기준으로 감소.
 *   restRun ≤ 3 → 0, 4~21 → −4, 22+ → −8. 최소 0.
 */
export function gritSeries(sessions: Session[], today: Date): GritPoint[] {
  const worked = new Set<string>()
  const secByDay = new Map<string, number>() // 하루 총 운동 시간(초). 시간 미기록 세션은 0으로 침
  for (const s of sessions) {
    if (s.origin !== 'workout') continue
    const k = dateKey(new Date(s.date))
    worked.add(k)
    secByDay.set(k, (secByDay.get(k) ?? 0) + (s.durationSec ?? 0))
  }
  if (worked.size === 0) return []

  const todayKey = dateKey(today)
  const firstKey = [...worked].sort()[0]
  const start = dayFromKey(firstKey)
  const end = dayFromKey(todayKey)

  const out: GritPoint[] = []
  let score = 0
  let restRun = 0
  const cursor = new Date(start)
  while (cursor <= end) {
    const k = dateKey(cursor)
    if (worked.has(k)) {
      score += k < GRIT_DURATION_FROM ? GRIT_GAIN : gritGainForDuration(secByDay.get(k) ?? 0)
      restRun = 0
    } else {
      restRun++
      const decay = restRun > GRIT_LATE_AFTER_DAYS ? GRIT_DECAY_LATE : restRun > GRIT_GRACE_DAYS ? GRIT_DECAY : 0
      score = Math.max(0, score - decay)
    }
    out.push({ date: k, score })
    cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

/** 현재 그릿(시리즈 마지막 값, 이력 없으면 0). */
export function gritToday(sessions: Session[], today: Date): number {
  const s = gritSeries(sessions, today)
  return s.length ? s[s.length - 1].score : 0
}

/** 마지막 workout 세션 이후 경과일(오늘=0). 이력 없으면 null. */
export function daysSinceLastWorkout(sessions: Session[], today: Date): number | null {
  let last: string | null = null
  for (const s of sessions) {
    if (s.origin !== 'workout') continue
    const k = dateKey(new Date(s.date))
    if (!last || k > last) last = k
  }
  if (!last) return null
  const a = dayFromKey(last).getTime()
  const b = dayFromKey(dateKey(today)).getTime()
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/** 홈/상세 상태 문구. 감소는 은은하게 안내(비난 없음). */
export function gritStateLine(sessions: Session[], today: Date): string {
  const d = daysSinceLastWorkout(sessions, today)
  if (d === null) return '오늘 운동하면 그릿이 쌓여요'
  if (d === 0) return '오늘 운동 완료! 내일도 이어가요'
  if (d < GRIT_GRACE_DAYS) return `휴식 ${d}일째 — 아직 그대로예요 · 오늘 운동하면 올라요`
  // 유예 마지막 날: 오늘 쉬면 내일부터 감소. 강하게 오늘 운동을 유도.
  if (d === GRIT_GRACE_DAYS) return '오늘 운동 안 하면 그릿이 떨어져요 · 오늘 꼭 운동하세요'
  if (d <= GRIT_LATE_AFTER_DAYS) return `휴식 ${d}일째 — 그릿이 천천히 내려가고 있어요`
  return `휴식 ${d}일째 — 감소가 빨라졌어요`
}
