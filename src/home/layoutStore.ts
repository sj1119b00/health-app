import type { HomeLayout } from './blueprint'

/** AI 홈 배치·숨김·고정 — 기기 안(localStorage)에만. 기록 DB와 분리해 지워도 운동 기록엔 영향 없음. */
const KEY = 'gritset.homeLayout.v1'
const SEEN = 'gritset.homeLayout.seen'
export const LAYOUT_EVENT = 'gritset-home-layout'

export function loadLayout(): HomeLayout | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return v && Array.isArray(v.items) && typeof v.composedAt === 'string' ? { hidden: [], pinned: [], ...v } : null
  } catch { return null }
}
export function saveLayout(layout: HomeLayout | null): void {
  try {
    if (layout) localStorage.setItem(KEY, JSON.stringify(layout))
    else localStorage.removeItem(KEY)
  } catch { /* 저장 실패해도 이번 화면은 그대로 보인다 */ }
  window.dispatchEvent(new Event(LAYOUT_EVENT))
}
/** "이번 주 배치" 라벨 강조·배치 등장 모션은 새 배치를 처음 볼 때 한 번만 */
export function isLayoutSeen(composedAt: string): boolean {
  try { return localStorage.getItem(SEEN) === composedAt } catch { return true }
}
export function markLayoutSeen(composedAt: string): void {
  try { localStorage.setItem(SEEN, composedAt) } catch { /* noop */ }
}
