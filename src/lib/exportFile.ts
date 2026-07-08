import { exportAllJson } from '../repo'
import { markBackedUp } from './backupStatus'

/** 백업 JSON을 파일로 다운로드하고 수동 백업 시각을 기록한다 (설정·홈 넛지 공용). */
export async function downloadBackupFile(now: Date = new Date()): Promise<void> {
  const json = await exportAllJson()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `health-backup-${now.toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  markBackedUp(now)
}
