// 백업 관련 순수 판단: 파일명·보존·넛지. 실행(IO)은 lib 쪽 어댑터가 한다.

export const SNAPSHOT_KEEP = 5 // 폰 파일 보관 개수 (FitNotes 전례)
export const DRIVE_KEEP = 3 // 드라이브 보관 개수
export const NUDGE_AFTER_DAYS = 7 // 백업 n일 경과 시 홈 넛지

export interface BackupTimes {
  manualAt: string | null // 수동 내보내기 (health:lastBackupAt)
  snapshotAt: string | null // 폰 자동저장 (health:lastSnapshotAt)
  driveAt: string | null // 드라이브 업로드 (health:lastDriveBackupAt)
}

export function latestBackupAt(t: BackupTimes): string | null {
  const all = [t.manualAt, t.snapshotAt, t.driveAt].filter((x): x is string => x != null)
  if (all.length === 0) return null
  return all.sort()[all.length - 1]
}

/** 폰 자동저장 파일명. 로컬 날짜 기준 — 같은 날 재운동은 덮어쓴다. */
export function snapshotFileName(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `GritSet-백업-${y}-${m}-${d}.json` // i18n-ok: 폰 파일명 규칙 고정(이관 금지). GritSet 개명 시 전환 — appId가 바뀌어 구 앱 파일은 MediaStore상 안 보이므로 신구 병행 매칭 불필요
}

export type DriveIssue = 'pending' | 'reauth' | 'quota'

/** 드라이브 백업 파일명. ISO에서 파일명 금지 문자를 치환 — 사전순=시간순 유지. */
export function driveBackupFileName(now: Date): string {
  return `gritset-backup-${now.toISOString().replace(/[:.]/g, '-')}.enc` // 구 fitmate-backup-*도 목록·복원엔 그대로 잡힘(드라이브 목록은 프리픽스 무관), 사전순도 f<g라 프루닝 순서 유지
}

/** 보존 개수를 넘는 오래된 파일명 목록(삭제 대상). 파일명이 날짜라 사전순=시간순. */
export function pruneNames(names: string[], keep: number): string[] {
  return names.slice().sort().reverse().slice(keep)
}

export type HomeBackupNotice =
  | 'first-snapshot' | 'stale'
  | 'drive-pending' | 'drive-reauth' | 'drive-quota'
  | null

/** 홈에 보여줄 백업 안내. 드라이브 이슈 > 첫 스냅샷 안내 > 7일 경과 넛지 > 없음. */
export function homeBackupNotice(a: {
  times: BackupTimes
  firstSessionAt: string | null // 데모 제외 가장 오래된 세션 (없으면 null)
  snoozedUntil: string | null
  noticeShown: boolean // 첫 스냅샷 안내를 이미 봤는가
  driveIssue: DriveIssue | null
  now: Date
}): HomeBackupNotice {
  // 드라이브 문제는 행동이 필요하므로 최우선 (조용히 죽어있지 않기 — 스펙)
  if (a.driveIssue === 'reauth') return 'drive-reauth'
  if (a.driveIssue === 'quota') return 'drive-quota'
  if (a.driveIssue === 'pending') return 'drive-pending'
  if (a.times.snapshotAt != null && !a.noticeShown) return 'first-snapshot'
  if (a.firstSessionAt == null) return null // 기록이 없으면 넛지도 없음
  if (a.snoozedUntil != null && a.now.getTime() < new Date(a.snoozedUntil).getTime()) return null
  const base = latestBackupAt(a.times) ?? a.firstSessionAt // 백업 전무 = 첫 기록 시점 기준
  const days = (a.now.getTime() - new Date(base).getTime()) / 86_400_000
  return days >= NUDGE_AFTER_DAYS ? 'stale' : null
}
