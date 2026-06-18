// 코치마크(처음 사용 안내) 노출 기록. 투어별로 한 번 보면 다시 안 나온다.
const keyOf = (tourId: string) => `health:tour:${tourId}`

export function isTourSeen(tourId: string): boolean {
  try { return localStorage.getItem(keyOf(tourId)) != null } catch { return true }
}

export function markTourSeen(tourId: string): void {
  try { localStorage.setItem(keyOf(tourId), '1') } catch { /* 무시 */ }
}
