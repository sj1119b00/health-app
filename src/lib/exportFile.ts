import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { exportAllJson } from '../repo'
import { markBackedUp } from './backupStatus'
import { t } from '../i18n'

/**
 * 'downloaded'=웹 다운로드, 'shared'=네이티브 공유 완료,
 * 'canceled'=사용자가 공유 시트를 닫음(조용히 넘어갈 것), 'failed'=진짜 오류(알릴 것).
 * canceled/failed 모두 백업으로 치지 않는다.
 */
export type ExportOutcome = 'downloaded' | 'shared' | 'canceled' | 'failed'

/**
 * 백업 JSON을 내보내고 수동 백업 시각을 기록한다 (설정·홈 넛지 공용).
 * 성공했을 때만 markBackedUp — 실패한 내보내기를 "백업 완료"로 표시하면
 * 홈 넛지가 사라져 유실을 못 막는다.
 */
export async function downloadBackupFile(now: Date = new Date()): Promise<ExportOutcome> {
  const json = await exportAllJson()
  const fileName = `GritSet-backup-${now.toISOString().slice(0, 10)}.json`

  // 네이티브(WebView)는 blob: 다운로드를 무시한다 — 파일로 쓴 뒤 공유 시트로 넘긴다.
  if (Capacitor.isNativePlatform()) return shareBackupFile(json, fileName, now)

  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
  markBackedUp(now)
  return 'downloaded'
}

async function shareBackupFile(json: string, fileName: string, now: Date): Promise<ExportOutcome> {
  try {
    // 캐시에 쓴다: 권한 불필요하고, 공유가 끝나면 OS가 알아서 정리한다.
    const { uri } = await Filesystem.writeFile({
      path: fileName, data: json, directory: Directory.Cache, encoding: Encoding.UTF8,
    })
    // 시트를 그냥 닫으면 reject('Share canceled'). 대상 앱을 고른 경우엔 앱이 백그라운드로 가
    // stopped=true가 되어 resolve되므로, 이 메시지는 진짜 취소만 뜻한다(SharePlugin.activityResult).
    await Share.share({ title: t('backup.shareTitle'), files: [uri] })
    markBackedUp(now)
    return 'shared'
  } catch (e) {
    return (e as Error)?.message === 'Share canceled' ? 'canceled' : 'failed'
  }
}
