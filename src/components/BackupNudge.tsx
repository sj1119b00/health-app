import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Session } from '../types'
import { homeBackupNotice } from '../logic/backupPolicy'
import {
  getBackupTimes, getNudgeSnoozedUntil, snoozeNudge,
  isSnapshotNoticeShown, markSnapshotNoticeShown, getDriveIssue, clearDriveIssue,
} from '../lib/backupStatus'
import { downloadBackupFile } from '../lib/exportFile'
import { connectDrive, isDriveAvailable, isDriveConnected } from '../lib/googleAuth'
import { exportAll } from '../repo'
import { uploadDriveBackup } from '../lib/driveBackup'
import { appAlert } from '../lib/dialog'

/** 홈 백업 안내 카드: 첫 자동저장 안내, 드라이브 이슈, 또는 "백업 7일 경과" 넛지. 조건이 아니면 null. */
export default function BackupNudge({ sessions, now }: { sessions: Session[]; now: Date }) {
  const navigate = useNavigate()
  const [, bump] = useState(0) // localStorage 변경 후 리렌더용
  const rerender = () => bump((n) => n + 1)
  const [busy, setBusy] = useState(false)

  async function doExport() {
    const outcome = await downloadBackupFile(now)
    rerender() // 성공했으면 넛지가 사라지고, 아니면 그대로 남는다
    // 취소는 사용자가 알고 한 일이라 조용히. 오류는 알려야 백업했다고 오해하지 않는다.
    if (outcome === 'failed') await appAlert('내보내기를 못 했어요', { message: '설정 > 데이터 내보내기의 "복사하기"로 옮겨 주세요.' })
  }

  const firstSessionAt = sessions.length
    ? sessions.map((s) => s.date).sort()[0]
    : null
  const snoozedUntil = getNudgeSnoozedUntil()
  const notice = homeBackupNotice({
    times: getBackupTimes(),
    firstSessionAt,
    snoozedUntil,
    noticeShown: isSnapshotNoticeShown(),
    driveIssue: getDriveIssue(),
    now,
  })
  if (notice === null) return null

  // homeBackupNotice는 스누즈를 드라이브 이슈에 적용하지 않는다(조용히 죽어있지 않기 — 스펙).
  // 문제 상태 배너 전용으로 여기서만 스누즈를 적용한다.
  if (notice.startsWith('drive-') && snoozedUntil != null && now.getTime() < new Date(snoozedUntil).getTime()) return null

  if (notice === 'drive-pending' || notice === 'drive-reauth' || notice === 'drive-quota') {
    const text = notice === 'drive-pending' ? '드라이브 백업이 밀려 있어요'
      : notice === 'drive-reauth' ? '드라이브 연결이 풀렸어요'
      : '드라이브 용량이 부족해요 — 공간을 비워 주세요'
    const action = async () => {
      if (busy) return
      setBusy(true)
      try {
        if (notice === 'drive-reauth') {
          const acct = await connectDrive()
          if (acct) { clearDriveIssue(); rerender() }
          else await appAlert('연결에 실패했어요', { message: '팝업이 차단됐는지 확인해 주세요.' })
        } else {  // drive-pending (quota has no button)
          const json = JSON.stringify(await exportAll())
          await uploadDriveBackup(json, new Date(), true)
          rerender()
        }
      } finally { setBusy(false) }
    }
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span style={{ fontSize: 18 }}>☁️</span>
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--slate-600)' }}>{text}</span>
        {notice !== 'drive-quota' && (
          <button className="hchip" style={{ background: 'var(--accent)', color: '#fff' }} onClick={() => void action()} disabled={busy}>
            {notice === 'drive-reauth' ? '다시 연결' : '지금 백업'}
          </button>
        )}
        <button aria-label="닫기" className="hchip muted-chip" onClick={() => { snoozeNudge(now, 1); rerender() }}>✕</button>
      </div>
    )
  }

  if (notice === 'first-snapshot') {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span style={{ fontSize: 18 }}>✅</span>
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--slate-600)' }}>
          이제 운동을 끝낼 때마다 기록이 폰에 자동 백업돼요. 설정 › 데이터에서 확인할 수 있어요.
        </span>
        <button className="hchip muted-chip" onClick={() => { markSnapshotNoticeShown(); rerender() }}>확인</button>
      </div>
    )
  }

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="between" style={{ alignItems: 'flex-start' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>백업한 지 7일이 지났어요</span>
        <button aria-label="닫기" onClick={() => { snoozeNudge(now); rerender() }}
          style={{ background: 'none', border: 'none', padding: '4px 6px', margin: '-4px -6px', fontSize: 15, fontWeight: 700, color: 'var(--slate-400)' }}>✕</button>
      </div>
      <p className="small-muted" style={{ margin: '4px 0 10px' }}>
        폰이 바뀌거나 문제가 생겨도 기록을 지키려면 백업해 두세요.
      </p>
      <button className="primary block" onClick={() => { void doExport() }}>
        지금 내보내기
      </button>
      {isDriveAvailable() && !isDriveConnected() && (
        <button className="block" onClick={() => navigate('/settings')}
          style={{ marginTop: 6, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}>
          ☁️ 드라이브 연동하면 자동으로 백업돼요
        </button>
      )}
    </div>
  )
}
