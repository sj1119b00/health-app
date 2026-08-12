import { sealBackup, openBackup } from '../logic/backupEnvelope'
import { APP_BACKUP_KEY } from '../logic/backupKey'
import { driveBackupFileName, pruneNames, DRIVE_KEEP } from '../logic/backupPolicy'
import { requestDriveToken, isDriveConnected } from './googleAuth'
import {
  uploadAppDataFile, listAppDataFiles, deleteAppDataFile, downloadAppDataFile,
  DriveApiError, type DriveFile,
} from './driveApi'
import { markDriveBackupDone, setDriveIssue, clearDriveIssue } from './backupStatus'
import { t } from '../i18n'

// [진단용] 마지막 백업 실패의 실제 원인. 이슈 플래그는 사용자 문구로 뭉뚱그려 원인을 감추므로,
// 지금 백업 실패 시 이 원문(HTTP 상태·구글 응답)을 화면에 드러내 무엇이 막는지 확인한다.
let lastDriveErrorDetail = ''
export function getLastDriveErrorDetail(): string { return lastDriveErrorDetail }

/**
 * 백업 JSON을 암호화해 드라이브 appDataFolder에 올린다.
 * 반드시 사용자 제스처 흐름 안에서 호출(토큰 재발급 제약). 실패는 이슈 플래그로 남긴다.
 */
export async function uploadDriveBackup(compactJson: string, now: Date = new Date(), interactive = false): Promise<boolean> {
  if (!isDriveConnected()) { lastDriveErrorDetail = t('drive.detail.notConnected'); return false }
  let token = await requestDriveToken({ silent: true })
  if (!token && interactive) token = await requestDriveToken({ silent: false })
  if (!token) { lastDriveErrorDetail = t('drive.detail.noToken'); setDriveIssue('pending'); return false }
  try {
    const envelope = await sealBackup(compactJson, APP_BACKUP_KEY, now)
    await uploadAppDataFile(token, driveBackupFileName(now), envelope)
    try {
      const files = await listAppDataFiles(token)
      const del = new Set(pruneNames(files.map((f) => f.name), DRIVE_KEEP))
      for (const f of files.filter((x) => del.has(x.name))) await deleteAppDataFile(token, f.id)
    } catch { /* 보존 정리 실패는 업로드 성공에 영향 없음 */ }
    markDriveBackupDone(now)
    clearDriveIssue()
    lastDriveErrorDetail = ''
    return true
  } catch (e) {
    lastDriveErrorDetail = e instanceof DriveApiError
      ? t('drive.detail.uploadRejected', { status: e.status, msg: String(e.message).slice(0, 400) })
      : `${(e as Error)?.name || 'Error'}: ${(e as Error)?.message || String(e)}`
    if (e instanceof DriveApiError && e.status === 401) setDriveIssue('reauth')
    else if (e instanceof DriveApiError && e.status === 403 && /quota/i.test(e.message)) setDriveIssue('quota')
    else setDriveIssue('pending')
    return false
  }
}

async function requireToken(): Promise<string> {
  const tok = (await requestDriveToken({ silent: true })) ?? (await requestDriveToken({ silent: false }))
  if (!tok) throw new Error(t('drive.tokenRequiredError'))
  return tok
}

/** 복원 화면용 백업 목록 (최신 먼저 — 설정의 제스처 안에서 호출). */
export async function listDriveBackups(): Promise<DriveFile[]> {
  return listAppDataFiles(await requireToken())
}

/** 봉투를 내려받아 열어 평문 백업 JSON을 돌려준다. EnvelopeError는 호출부에서 메시지 처리. */
export async function downloadDriveBackup(id: string): Promise<string> {
  const envelope = await downloadAppDataFile(await requireToken(), id)
  return openBackup(envelope, APP_BACKUP_KEY)
}
