import { describe, it, expect, vi, beforeEach } from 'vitest'

const { saveMock, supportedMock } = vi.hoisted(() => ({
  saveMock: vi.fn(async (_json: string) => true),
  supportedMock: vi.fn(() => true),
}))
vi.mock('./localSnapshot', () => ({
  saveLocalSnapshot: (j: string) => saveMock(j),
  isLocalSnapshotSupported: () => supportedMock(),
}))

const driveUploadMock = vi.fn(async (_j: string) => true)
let driveConnected = false
vi.mock('./googleAuth', () => ({ isDriveConnected: () => driveConnected }))
vi.mock('./driveBackup', () => ({ uploadDriveBackup: (j: string) => driveUploadMock(j) }))

import { runAutoBackup } from './backupRun'
import { db } from '../db'
import { ensureSettings } from '../repo'

describe('runAutoBackup', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    driveConnected = false
    await db.delete(); await db.open(); await ensureSettings()
  })

  it('전체 백업 JSON을 만들어 스냅샷 어댑터에 넘긴다', async () => {
    await runAutoBackup()
    expect(saveMock).toHaveBeenCalledTimes(1)
    const json = saveMock.mock.calls[0][0]
    const parsed = JSON.parse(json)
    expect(parsed.version).toBe(1)
    expect(Array.isArray(parsed.sessions)).toBe(true)
  })

  it('어댑터가 던져도 밖으로 throw하지 않는다', async () => {
    saveMock.mockRejectedValueOnce(new Error('boom'))
    await expect(runAutoBackup()).resolves.toBeUndefined()
  })

  it('폰 저장 미지원 + 드라이브 미연결이면 export 자체를 건너뛴다', async () => {
    supportedMock.mockReturnValueOnce(false)
    await runAutoBackup()
    expect(saveMock).not.toHaveBeenCalled()
  })

  it('드라이브 연결 시 compact JSON으로 업로드까지 한다', async () => {
    driveConnected = true
    await runAutoBackup()
    expect(driveUploadMock).toHaveBeenCalledTimes(1)
    const json = driveUploadMock.mock.calls[0][0]
    expect(json).not.toContain('\n') // compact — pretty 아님
    expect(JSON.parse(json).version).toBe(1)
  })

  it('폰 저장 미지원이어도 드라이브 연결돼 있으면 업로드한다', async () => {
    supportedMock.mockReturnValueOnce(false)
    driveConnected = true
    await runAutoBackup()
    // 구 가드(if (!isLocalSnapshotSupported()) return)였다면 여기서 조기 종료돼 실패한다.
    expect(driveUploadMock).toHaveBeenCalledTimes(1)
  })

  it('미연결이면 드라이브 단계는 건너뛴다', async () => {
    driveConnected = false
    await runAutoBackup()
    expect(driveUploadMock).not.toHaveBeenCalled()
  })
})
