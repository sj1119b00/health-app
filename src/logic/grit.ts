import type { Session } from '../types'
import { dateKey } from './calendar'

// 그릿 지수 규칙 상수 (설계: docs/superpowers/specs/2026-07-04-grit-index-design.md)
export const GRIT_GAIN = 6            // 하루 첫 유효 운동 +6
export const GRIT_GRACE_DAYS = 2      // 마지막 운동 후 2일까지 감소 없음
export const GRIT_DECAY = 2           // 3일째부터 하루 −2
export const GRIT_DECAY_LATE = 4      // 21일 초과부터 하루 −4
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
 *   restRun ≤ 2 → 0, 3~21 → −2, 22+ → −4. 최소 0.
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
