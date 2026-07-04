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

// (다음 태스크에서) gritSeries / gritToday / gritGainToday / gritStateLine 추가
