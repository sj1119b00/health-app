import { describe, it, expect, vi, beforeEach } from 'vitest'

const tokenMock = vi.fn(async (_o: { silent: boolean }) => 'tok' as string | null)
const connectedMock = vi.fn(() => true)
vi.mock('./googleAuth', () => ({
  requestDriveToken: (o: { silent: boolean }) => tokenMock(o),
  isDriveConnected: () => connectedMock(),
}))

const uploadMock = vi.fn(async (_n: string, _c: string) => 'file-new')
const listMock = vi.fn(async () => [] as { id: string; name: string; size: number; createdTime: string }[])
const deleteMock = vi.fn(async (_id: string) => {})
const downloadMock = vi.fn(async (_id: string) => '')
vi.mock('./driveApi', async (importOriginal) => ({
  ...(await importOriginal()) as object, // DriveApiError는 진짜를 쓴다
  uploadAppDataFile: (_t: string, n: string, c: string) => uploadMock(n, c),
  listAppDataFiles: () => listMock(),
  deleteAppDataFile: (_t: string, id: string) => deleteMock(id),
  downloadAppDataFile: (_t: string, id: string) => downloadMock(id),
}))

import { uploadDriveBackup, downloadDriveBackup } from './driveBackup'
import { DriveApiError } from './driveApi'
import { getDriveBackupAt, getDriveIssue } from './backupStatus'
import { sealBackup } from '../logic/backupEnvelope'
import { APP_BACKUP_KEY } from '../logic/backupKey'

const F = (name: string, id: string) => ({ id, name, size: 1, createdTime: '' })

describe('uploadDriveBackup', () => {
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); connectedMock.mockReturnValue(true); tokenMock.mockResolvedValue('tok') })

  it('미연결이면 아무것도 안 하고 false', async () => {
    connectedMock.mockReturnValue(false)
    expect(await uploadDriveBackup('{}')).toBe(false)
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('성공: 봉투 업로드 + 시각 기록 + 이슈 해제', async () => {
    expect(await uploadDriveBackup('{"version":1}', new Date('2026-07-08T12:00:00Z'))).toBe(true)
    expect(uploadMock).toHaveBeenCalledTimes(1)
    expect(getDriveBackupAt()).not.toBeNull()
    expect(getDriveIssue()).toBeNull()
  })

  it('보존 3개 초과분 삭제', async () => {
    listMock.mockResolvedValueOnce([
      F('fitmate-backup-2026-07-08T00-00-00-000Z.enc', 'd'),
      F('fitmate-backup-2026-07-07T00-00-00-000Z.enc', 'c'),
      F('fitmate-backup-2026-07-06T00-00-00-000Z.enc', 'b'),
      F('fitmate-backup-2026-07-05T00-00-00-000Z.enc', 'a'),
    ])
    await uploadDriveBackup('{}')
    expect(deleteMock).toHaveBeenCalledTimes(1)
    expect(deleteMock).toHaveBeenCalledWith('a')
  })

  it('토큰 못 얻으면 pending', async () => {
    tokenMock.mockResolvedValue(null)
    expect(await uploadDriveBackup('{}')).toBe(false)
    expect(getDriveIssue()).toBe('pending')
  })

  it('interactive=true면 silent 실패 후 인터랙티브 토큰으로 재시도해 성공', async () => {
    tokenMock.mockImplementation(async (o: { silent: boolean }) => (o.silent ? null : 'tok'))
    expect(await uploadDriveBackup('{}', new Date(), true)).toBe(true)
    expect(uploadMock).toHaveBeenCalledTimes(1)
    expect(getDriveIssue()).toBeNull()
  })

  it('401이면 reauth', async () => {
    uploadMock.mockRejectedValueOnce(new DriveApiError(401, 'unauthorized'))
    await uploadDriveBackup('{}')
    expect(getDriveIssue()).toBe('reauth')
  })

  it('403 quota면 quota', async () => {
    uploadMock.mockRejectedValueOnce(new DriveApiError(403, 'storageQuotaExceeded'))
    await uploadDriveBackup('{}')
    expect(getDriveIssue()).toBe('quota')
  })

  it('DriveApiError가 아닌 에러도 pending', async () => {
    uploadMock.mockRejectedValueOnce(new Error('network down'))
    expect(await uploadDriveBackup('{}')).toBe(false)
    expect(getDriveIssue()).toBe('pending')
  })

  it('보존 정리 실패해도 업로드 성공은 그대로', async () => {
    listMock.mockRejectedValueOnce(new Error('list failed'))
    expect(await uploadDriveBackup('{}')).toBe(true)
    expect(getDriveIssue()).toBeNull()
    expect(getDriveBackupAt()).not.toBeNull()
  })
})

describe('downloadDriveBackup', () => {
  it('봉투를 열어 평문을 돌려준다', async () => {
    tokenMock.mockResolvedValue('tok')
    downloadMock.mockResolvedValueOnce(await sealBackup('{"version":1}', APP_BACKUP_KEY))
    expect(await downloadDriveBackup('file-1')).toBe('{"version":1}')
  })
})
