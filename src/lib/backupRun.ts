import { exportAll } from '../repo'
import { serializeBackup } from '../logic/backup'
import { saveLocalSnapshot, isLocalSnapshotSupported } from './localSnapshot'

let running = false

/**
 * 자동 백업 한 사이클: 전체 기록을 만들어 켜져 있는 목적지에 저장한다.
 * 운동 종료 흐름에서 fire-and-forget으로 호출 — 어떤 실패도 밖으로 던지지 않는다.
 */
export async function runAutoBackup(): Promise<void> {
  if (running) return
  // 활성 목적지가 없으면(웹·iOS: 폰 저장 미지원) 낭비 export를 건너뛴다.
  // 2단계에서 드라이브 연결 시 조건에 `|| isDriveConnected()`를 추가한다.
  if (!isLocalSnapshotSupported()) return
  running = true
  try {
    const data = await exportAll()
    await saveLocalSnapshot(serializeBackup(data))
    // 2단계: 드라이브 연결 시 uploadDriveBackup(JSON.stringify(data)) 추가 예정
  } catch { /* 자동 백업 실패가 운동 종료를 방해하면 안 된다 */ }
  finally { running = false }
}
