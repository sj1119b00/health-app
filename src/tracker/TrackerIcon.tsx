import type { TrackerIcon as IconKey } from './types'

/** 기록장 아이콘(고정 목록 — 설계도는 이 이름 중 하나만 고른다) */
const PATHS: Record<IconKey, string> = {
  protein: 'M8 3h8l-1 4H9z M9 7h6l1 13a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z M9.5 12h5',
  water: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  sleep: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  pill: 'M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7z M8.5 8.5l7 7',
  mood: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8 M9 9.5h.01 M15 9.5h.01',
  scale: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8.5 10a3.5 3.5 0 0 1 7 0 M12 10l1.5-2',
  meal: 'M7 3v8 M5 3v5a2 2 0 0 0 4 0V3 M7 11v10 M17 3c-1.7 0-3 2-3 5s1.3 4 3 4v9',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  steps: 'M8 3c1.7 0 2.5 2 2.5 4.5S9.5 12 8 12s-2.5-2-2.5-4.5S6.3 3 8 3z M6 14h4v2a2 2 0 0 1-4 0z M16 7c1.7 0 2.5 2 2.5 4.5S17.5 16 16 16s-2.5-2-2.5-4.5S14.3 7 16 7z M14 18h4v1a2 2 0 0 1-4 0z',
  note: 'M6 3h10l3 3v15H6z M9 9h7 M9 13h7 M9 17h4',
}

export function TrackerIcon({ icon, size = 20 }: { icon: IconKey; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[icon]} />
    </svg>
  )
}
