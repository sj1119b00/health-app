import { Capacitor, registerPlugin } from '@capacitor/core'
import { snapshotFileName, pruneNames, SNAPSHOT_KEEP } from '../logic/backupPolicy'
import { markSnapshotDone } from './backupStatus'

interface LocalBackupPlugin {
  write(o: { fileName: string; data: string }): Promise<{ uri: string }>
  list(): Promise<{ files: string[] }>
  remove(o: { fileName: string }): Promise<void>
}

const LocalBackup = registerPlugin<LocalBackupPlugin>('LocalBackup')

// 주의: isNativePlatform()은 iOS에서도 true — 안드로이드 전용 플러그인은 OS를 확인한다.
const isAndroid = () => Capacitor.getPlatform() === 'android'

export function isLocalSnapshotSupported(): boolean {
  return isAndroid()
}

/**
 * 백업 JSON을 폰의 Documents/GritSet/에 저장한다 (안드로이드 전용, 실패는 조용히).
 * 같은 날은 덮어쓰고, 최근 SNAPSHOT_KEEP개만 남긴다.
 */
export async function saveLocalSnapshot(json: string, now: Date = new Date()): Promise<boolean> {
  if (!isAndroid()) return false
  try {
    await LocalBackup.write({ fileName: snapshotFileName(now), data: json })
    try {
      const { files } = await LocalBackup.list()
      for (const f of pruneNames(files, SNAPSHOT_KEEP)) await LocalBackup.remove({ fileName: f })
    } catch { /* 정리 실패는 저장 성공에 영향 없음 */ }
    markSnapshotDone(now)
    return true
  } catch {
    return false // API<29 unsupported 포함 — 자동저장 미지원 기기
  }
}
