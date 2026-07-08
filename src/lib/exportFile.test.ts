import { describe, it, expect, vi, beforeEach } from 'vitest'
import { downloadBackupFile } from './exportFile'
import { getLastBackupAt } from './backupStatus'
import { db } from '../db'
import { ensureSettings } from '../repo'

describe('downloadBackupFile', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.delete(); await db.open(); await ensureSettings()
  })

  it('a[download] 클릭으로 백업 파일을 내리고 markBackedUp 한다', async () => {
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download)
    })
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()

    await downloadBackupFile(new Date(Date.UTC(2026, 6, 8)))
    expect(clicks).toEqual(['health-backup-2026-07-08.json'])
    expect(getLastBackupAt()).not.toBeNull()
  })
})
