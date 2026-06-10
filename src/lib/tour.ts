// 코치마크(처음 사용 안내) 노출 기록. 투어별로 한 번 보면 다시 안 나온다.
const keyOf = (tourId: string) => `health:tour:${tourId}`

export function isTourSeen(tourId: string): boolean {
  try { return localStorage.getItem(keyOf(tourId)) != null } catch { return true }
}

export function markTourSeen(tourId: string): void {
  try { localStorage.setItem(keyOf(tourId), '1') } catch { /* 무시 */ }
}

/** 설정의 "안내 다시 보기": 저장된 투어 완료 기록을 모두 지운다. */
export function resetAllTours(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('health:tour:')) keys.push(k)
    }
    keys.forEach((k) => localStorage.removeItem(k))
  } catch { /* 무시 */ }
}
