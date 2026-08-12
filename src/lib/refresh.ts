// 캐시와 서비스워커를 비우고 네트워크에서 최신 버전을 다시 받아온다.
// IndexedDB(운동 데이터)는 건드리지 않으므로 기록은 그대로 유지된다.
export async function hardRefresh(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.unregister()))
    }
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
  } catch {
    // 무시하고 어쨌든 새로고침
  } finally {
    // 캐시 무시하고 새로 로드
    window.location.reload()
  }
}

/** 언어·단위 변경 후 전체 반영용 새로고침. location.reload를 직접 부르면 테스트에서 막을 수 없어 래핑. */
export function reloadApp(): void {
  location.reload()
}
