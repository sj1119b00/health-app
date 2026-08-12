import type { BackupTimes, DriveIssue } from '../logic/backupPolicy'
import { t, tn } from '../i18n'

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
  if (!lastIso) return t('backup.age.never')
  const at = new Date(lastIso).getTime()
  if (Number.isNaN(at)) return t('backup.age.never')
  const days = Math.floor((now.getTime() - at) / 86_400_000)
  return days <= 0 ? t('backup.age.today') : tn('backup.age.daysAgo', days)
}

const KEY_SNAPSHOT = 'health:lastSnapshotAt'
const KEY_DRIVE = 'health:lastDriveBackupAt'
const KEY_SNOOZE = 'health:nudgeSnoozedUntil'
const KEY_NOTICE = 'health:snapshotNoticeShown'

function setIso(key: string, now: Date): void {
  try { localStorage.setItem(key, now.toISOString()) } catch { /* 무시 */ }
}
function getIso(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

/** 폰 자동저장 성공 시각 (기기 로컬 — 백업 JSON 미포함) */
export function markSnapshotDone(now: Date = new Date()): void { setIso(KEY_SNAPSHOT, now) }
export function getSnapshotAt(): string | null { return getIso(KEY_SNAPSHOT) }

/** 드라이브 업로드 성공 시각 (2단계에서 기록) */
export function markDriveBackupDone(now: Date = new Date()): void { setIso(KEY_DRIVE, now) }
export function getDriveBackupAt(): string | null { return getIso(KEY_DRIVE) }

/** 홈 넛지 스누즈: X 누르면 days일 뒤까지 조용히 */
export function snoozeNudge(now: Date = new Date(), days = 7): void {
  setIso(KEY_SNOOZE, new Date(now.getTime() + days * 86_400_000))
}
export function getNudgeSnoozedUntil(): string | null { return getIso(KEY_SNOOZE) }

/** 첫 스냅샷 성공 후 홈에서 한 번 보여주는 안내 플래그 */
export function isSnapshotNoticeShown(): boolean {
  try { return localStorage.getItem(KEY_NOTICE) === '1' } catch { return true }
}
export function markSnapshotNoticeShown(): void {
  try { localStorage.setItem(KEY_NOTICE, '1') } catch { /* 무시 */ }
}

export function getBackupTimes(): BackupTimes {
  return { manualAt: getLastBackupAt(), snapshotAt: getSnapshotAt(), driveAt: getDriveBackupAt() }
}

const KEY_DRIVE_ISSUE = 'health:driveIssue'

/** 드라이브 백업 문제 상태 — 배너·설정에 노출해 조용한 실패를 막는다 */
export function setDriveIssue(issue: DriveIssue): void {
  try { localStorage.setItem(KEY_DRIVE_ISSUE, issue) } catch { /* 무시 */ }
}
export function getDriveIssue(): DriveIssue | null {
  try {
    const v = localStorage.getItem(KEY_DRIVE_ISSUE)
    return v === 'pending' || v === 'reauth' || v === 'quota' ? v : null
  } catch { return null }
}
export function clearDriveIssue(): void {
  try { localStorage.removeItem(KEY_DRIVE_ISSUE) } catch { /* 무시 */ }
}
