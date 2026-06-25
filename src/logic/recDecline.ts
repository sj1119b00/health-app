import type { Settings } from '../types'

/** 무게 추천을 연속으로 안 쓰면(원래 무게로 시작) 이 횟수에서 끄기 제안. */
export const REC_DECLINE_LIMIT = 3

/** 추천을 적용함(수락) → 거절 연속 카운트 리셋. 이미 0이면 동일 객체 반환. */
export function onRecAccept(s: Settings): Settings {
  return (s.recDeclineStreak ?? 0) === 0 ? s : { ...s, recDeclineStreak: 0 }
}

/**
 * 추천을 안 씀(거절). 영구 면제면 아무것도 안 함.
 * 연속이 한도에 도달하면 끄기 팝업(ask=true)과 함께 카운트를 0으로 리셋한다.
 */
export function onRecDecline(s: Settings): { next: Settings; ask: boolean } {
  if (s.recNeverAskDisable) return { next: s, ask: false }
  const streak = (s.recDeclineStreak ?? 0) + 1
  if (streak >= REC_DECLINE_LIMIT) return { next: { ...s, recDeclineStreak: 0 }, ask: true }
  return { next: { ...s, recDeclineStreak: streak }, ask: false }
}
