// 운동 화면 권한 안내(✕)를 닫으면 이만큼 다시 안 띄운다 — 매 운동마다 같은 안내를 두 번 닫지 않게(페르소나 시뮬 11/22).
const DAYS = 14
const key = (id: string) => `gritset.bannerSnooze.${id}.v1`

export function isSnoozed(id: string, now = Date.now()): boolean {
  const at = Number(localStorage.getItem(key(id)))
  return at > 0 && now - at < DAYS * 86400000
}

export function snooze(id: string, now = Date.now()): void {
  try { localStorage.setItem(key(id), String(now)) } catch { /* 저장 못 해도 이번 화면에선 닫힌다 */ }
}
