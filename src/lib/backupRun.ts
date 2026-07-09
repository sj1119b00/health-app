import { exportAll } from '../repo'
import { serializeBackup } from '../logic/backup'
import { saveLocalSnapshot, isLocalSnapshotSupported } from './localSnapshot'
import { isDriveConnected } from './googleAuth'
import { uploadDriveBackup } from './driveBackup'

let running = false

/**
 * 자동 백업 한 사이클: 전체 기록을 만들어 켜져 있는 목적지에 저장한다.
 * 운동 종료 흐름에서 fire-and-forget으로 호출 — 어떤 실패도 밖으로 던지지 않는다.
 */
export async function runAutoBackup(): Promise<void> {
  if (running) return
  // 활성 목적지가 없으면(폰 저장도 미지원이고 드라이브도 미연결) 낭비 export를 건너뛴다.
  if (!isLocalSnapshotSupported() && !isDriveConnected()) return
  running = true
  try {
    const data = await exportAll()
    await saveLocalSnapshot(serializeBackup(data))
    if (isDriveConnected()) await uploadDriveBackup(JSON.stringify(data)) // 드라이브는 compact JSON (스펙)
  } catch { /* 자동 백업 실패가 운동 종료를 방해하면 안 된다 */ }
  finally { running = false }
}
