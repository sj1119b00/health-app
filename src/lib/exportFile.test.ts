import { describe, it, expect, vi, beforeEach } from 'vitest'

// vi.mock 팩토리는 호이스팅되므로 참조할 mock은 vi.hoisted로 감싼다(localSnapshot.test.ts와 동일).
const { writeFileMock, shareMock } = vi.hoisted(() => ({
  writeFileMock: vi.fn(async () => ({ uri: 'file:///cache/GritSet-backup-2026-07-08.json' })),
  shareMock: vi.fn(async () => ({ activityType: 'com.kakao.talk' })),
}))
let native = false

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native, getPlatform: () => (native ? 'android' : 'web') },
}))
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: writeFileMock },
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: shareMock } }))

import { downloadBackupFile } from './exportFile'
import { getLastBackupAt } from './backupStatus'
import { db } from '../db'
import { ensureSettings } from '../repo'

describe('downloadBackupFile', () => {
  beforeEach(async () => {
    localStorage.clear()
    vi.clearAllMocks()
    native = false
    await db.delete(); await db.open(); await ensureSettings()
  })

  it('웹: a[download] 클릭으로 백업 파일을 내리고 markBackedUp 한다', async () => {
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download)
    })
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()

    expect(await downloadBackupFile(new Date(Date.UTC(2026, 6, 8)))).toBe('downloaded')
    expect(clicks).toEqual(['GritSet-backup-2026-07-08.json'])
    expect(getLastBackupAt()).not.toBeNull()
  })

  it('네이티브: blob 대신 파일로 쓰고 공유 시트를 띄운 뒤 markBackedUp 한다', async () => {
    native = true
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    expect(await downloadBackupFile(new Date(Date.UTC(2026, 6, 8)))).toBe('shared')
    expect(writeFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'GritSet-backup-2026-07-08.json', directory: 'CACHE', encoding: 'utf8' }),
    )
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({ files: ['file:///cache/GritSet-backup-2026-07-08.json'] }),
    )
    expect(click).not.toHaveBeenCalled() // 안드로이드 WebView에서 blob 다운로드는 조용히 죽는다
    expect(getLastBackupAt()).not.toBeNull()
  })

  // 취소와 오류를 나눠야 UI가 옳게 반응한다: 취소는 조용히, 오류는 알려야 한다.
  // (안드로이드 공유 시트는 대상 앱을 고르면 앱이 백그라운드로 가 resolve되고,
  //  시트를 그냥 닫았을 때만 'Share canceled'로 reject된다 — Capacitor SharePlugin의 stopped 플래그)
  it('네이티브: 공유를 취소하면 canceled — 백업했다고 표시하지 않는다', async () => {
    native = true
    shareMock.mockRejectedValueOnce(new Error('Share canceled'))

    expect(await downloadBackupFile(new Date(Date.UTC(2026, 6, 8)))).toBe('canceled')
    expect(getLastBackupAt()).toBeNull()
  })

  it('네이티브: 파일 쓰기가 실패하면 백업했다고 표시하지 않는다', async () => {
    native = true
    writeFileMock.mockRejectedValueOnce(new Error('write failed'))

    expect(await downloadBackupFile(new Date(Date.UTC(2026, 6, 8)))).toBe('failed')
    expect(shareMock).not.toHaveBeenCalled()
    expect(getLastBackupAt()).toBeNull()
  })
})
