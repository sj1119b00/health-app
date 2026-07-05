import type { Session } from '../types'
import { dateKey } from './calendar'

// 그릿 지수 규칙 상수 (설계: docs/superpowers/specs/2026-07-04-grit-index-design.md)
export const GRIT_GAIN = 6            // 하루 첫 유효 운동 +6
export const GRIT_GRACE_DAYS = 3      // 마지막 운동 후 3일까지 감소 없음
export const GRIT_DECAY = 4           // 4일째부터 하루 −4
export const GRIT_DECAY_LATE = 8      // 21일 초과부터 하루 −8
export const GRIT_LATE_AFTER_DAYS = 21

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
 * - 하루 첫 운동만 +6(하루 1회). 무게·횟수 무관.
 * - 운동 안 한 날: 마지막 운동 후 연속 휴식일 restRun 기준으로 감소.
 *   restRun ≤ 3 → 0, 4~21 → −4, 22+ → −8. 최소 0.
 */
export function gritSeries(sessions: Session[], today: Date): GritPoint[] {
  const worked = new Set<string>()
  for (const s of sessions) {
    if (s.origin !== 'workout') continue
    worked.add(dateKey(new Date(s.date)))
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
      score += GRIT_GAIN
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
  if (d === null) return '오늘 운동하면 +6이 쌓여요'
  if (d === 0) return '오늘 운동 완료! 내일도 +6'
  if (d < GRIT_GRACE_DAYS) return `휴식 ${d}일째 — 아직 그대로예요 · 오늘 운동하면 +6`
  // 유예 마지막 날: 오늘 쉬면 내일부터 감소. 강하게 오늘 운동을 유도.
  if (d === GRIT_GRACE_DAYS) return '오늘 운동 안 하면 그릿이 떨어져요 · 오늘 꼭 운동하세요'
  if (d <= GRIT_LATE_AFTER_DAYS) return `휴식 ${d}일째 — 그릿이 천천히 내려가고 있어요`
  return `휴식 ${d}일째 — 감소가 빨라졌어요`
}

/** 오늘 운동으로 방금 적립된 값. 세션 추가 후 호출: 오늘 workout 세션이 정확히 1개면 6, 그 외 0. */
export function gritGainToday(sessions: Session[], today: Date): number {
  const tk = dateKey(today)
  let n = 0
  for (const s of sessions) {
    if (s.origin === 'workout' && dateKey(new Date(s.date)) === tk) n++
  }
  return n === 1 ? GRIT_GAIN : 0
}
