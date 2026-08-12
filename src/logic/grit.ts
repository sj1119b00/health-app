import type { Session } from '../types'
import { dateKey } from './calendar'
import { t, type MsgKey } from '../i18n'

// 그릿 지수 규칙 상수 (설계: docs/superpowers/specs/2026-07-04-grit-index-design.md)
export const GRIT_GAIN = 6            // 하루 최대 상승치. 연속제 도입 전 날들은 고정 +6
export const GRIT_GRACE_DAYS = 3      // 마지막 운동 후 3일까지 감소 없음
export const GRIT_DECAY = 4           // 4일째부터 하루 −4
export const GRIT_DECAY_LATE = 8      // 21일 초과부터 하루 −8
export const GRIT_LATE_AFTER_DAYS = 21

// 연속제 적립 시작일(로컬 dateKey). 이 날부터 운동한 날마다 +1→+2→…→+6(맥스 유지),
// 쉰 날이 GRIT_RAMP_RESET_REST일 이상이면 다음 운동은 +1부터 다시.
// 이전 날들은 기존 규칙(+6)을 유지해 이미 쌓인 점수가 소급으로 변하지 않는다
// (그릿은 저장 기록의 순수 리플레이 — 시행일 전 배포 필수).
export const GRIT_RAMP_FROM = '2026-07-07'
export const GRIT_RAMP_RESET_REST = 3 // 이 일수 이상 통째로 쉬면 상승폭이 +1로 리셋

export interface GritTier { name: string; min: number }

// 칭호 구간. 내려가면 강등된다.
export const GRIT_TIERS: GritTier[] = [
  { name: '시동', min: 0 },      // i18n-ok — 비교값, 표시는 gritTierLabel()
  { name: '꾸준', min: 50 },     // i18n-ok — 위와 동일
  { name: '성실', min: 150 },    // i18n-ok — 위와 동일
  { name: '독종', min: 300 },    // i18n-ok — 위와 동일
  { name: '강철', min: 600 },    // i18n-ok — 위와 동일
  { name: '괴물', min: 1000 },   // i18n-ok — 위와 동일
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

const GRIT_TIER_KEY: Record<string, MsgKey> = {
  '시동': 'grit.tier.ignition', // i18n-ok
  '꾸준': 'grit.tier.steady', // i18n-ok
  '성실': 'grit.tier.committed', // i18n-ok
  '독종': 'grit.tier.relentless', // i18n-ok
  '강철': 'grit.tier.steel', // i18n-ok
  '괴물': 'grit.tier.beast', // i18n-ok
}
/** 칭호(캐논 한국어) → 표시 문자열. gritTier()가 돌려주는 name은 저장·비교값이라 그대로 두고, 화면에 보일 때만 여기를 거친다. */
export function gritTierLabel(name: string): string {
  return t(GRIT_TIER_KEY[name] ?? 'grit.tier.ignition')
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
 * - 하루 1회 적립. 무게·횟수·시간 무관.
 *   GRIT_RAMP_FROM 전날까지 +6 고정, 그날부터는 연속제: 운동일 체인 n번째 = +min(n, 6).
 *   체인은 쉰 날이 3일 이상이면 끊겨 +1부터 다시(1~2일 휴식은 유지). 시행일 전
 *   운동일도 체인 길이에는 센다(꾸준하던 사람이 시행일에 +1로 강등되지 않게).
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
  let chain = 0 // 현재 이어지고 있는 운동일 수(3일 이상 쉬면 0부터)
  const cursor = new Date(start)
  while (cursor <= end) {
    const k = dateKey(cursor)
    if (worked.has(k)) {
      chain = restRun >= GRIT_RAMP_RESET_REST ? 1 : chain + 1
      score += k < GRIT_RAMP_FROM ? GRIT_GAIN : Math.min(chain, GRIT_GAIN)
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

/**
 * 운동 저장 완료 시 연출에 보여줄 '이번 완료로 오른 값'.
 *   before = 저장 직전 세션들, after = 저장 후 세션들(오늘 세션 포함).
 * gain = 오늘 총점(after) − 어제 마감 총점(before, yesterday까지). 오늘 이미 적립돼 있으면
 * (같은 날 두 번째 운동) 0 → 연출 생략. 기준을 어제로 잡는 이유: '오늘'을 쉰 날로 리플레이하면
 * 오늘치 감소까지 미리 까여, 운동으로 그 감소가 되돌려지는 만큼이 상승분에 얹혀 부풀려진다
 * (4일 쉬고 체인 리셋 +1인데 +5로 보이던 버그). 지난 휴식으로 이미 깎인 어제 점수에서
 * +리셋값만큼 오르는, 진짜 하루 변화만 보여준다.
 */
export function gritGainForSave(before: Session[], after: Session[], today: Date): number {
  const todayKey = dateKey(today)
  const alreadyWorkedToday = before.some(s => s.origin === 'workout' && dateKey(new Date(s.date)) === todayKey)
  if (alreadyWorkedToday) return 0
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  return gritToday(after, today) - gritToday(before, yesterday)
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
  if (d === null) return t('grit.state.startPrompt')
  if (d === 0) return t('grit.state.doneToday')
  if (d < GRIT_GRACE_DAYS) return t('grit.state.graceEarly', { d })
  // 유예 마지막 날: 오늘 쉬면 내일부터 감소 + 상승폭 리셋. 수치는 숨기고 강하게 오늘 운동만 유도.
  if (d === GRIT_GRACE_DAYS) return t('grit.state.graceLast')
  if (d <= GRIT_LATE_AFTER_DAYS) return t('grit.state.declining', { d })
  return t('grit.state.decliningFast', { d })
}
