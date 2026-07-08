import { describe, it, expect, vi, beforeEach } from 'vitest'

const { saveMock, supportedMock } = vi.hoisted(() => ({
  saveMock: vi.fn(async (_json: string) => true),
  supportedMock: vi.fn(() => true),
}))
vi.mock('./localSnapshot', () => ({
  saveLocalSnapshot: (j: string) => saveMock(j),
  isLocalSnapshotSupported: () => supportedMock(),
}))

import { runAutoBackup } from './backupRun'
import { db } from '../db'
import { ensureSettings } from '../repo'

describe('runAutoBackup', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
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

  it('폰 저장 미지원(웹/iOS)이면 export 자체를 건너뛴다', async () => {
    supportedMock.mockReturnValueOnce(false)
    await runAutoBackup()
    expect(saveMock).not.toHaveBeenCalled()
  })
})
