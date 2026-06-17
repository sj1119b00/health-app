const KEY = 'health:lastBackupAt'

/** 마지막 백업 시각을 기기에 기록한다(백업 JSON에는 포함하지 않음). */
export function markBackedUp(now: Date = new Date()): void {
  try { localStorage.setItem(KEY, now.toISOString()) } catch { /* 무시 */ }
}

export function getLastBackupAt(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}

/** 백업 섹션에 작게 표시할 라벨. */
export function backupAgeLabel(lastIso: string | null, now: Date = new Date()): string {
  if (!lastIso) return '아직 안 함'
  const t = new Date(lastIso).getTime()
  if (Number.isNaN(t)) return '아직 안 함'
  const days = Math.floor((now.getTime() - t) / 86_400_000)
  return days <= 0 ? '오늘' : `${days}일 전`
}
