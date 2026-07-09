import { useState } from 'react'
import type { Session } from '../types'
import { homeBackupNotice } from '../logic/backupPolicy'
import {
  getBackupTimes, getNudgeSnoozedUntil, snoozeNudge,
  isSnapshotNoticeShown, markSnapshotNoticeShown, getDriveIssue,
} from '../lib/backupStatus'
import { downloadBackupFile } from '../lib/exportFile'

/** 홈 백업 안내 카드: 첫 자동저장 안내 또는 "백업 7일 경과" 넛지. 조건이 아니면 null. */
export default function BackupNudge({ sessions, now }: { sessions: Session[]; now: Date }) {
  const [, bump] = useState(0) // localStorage 변경 후 리렌더용
  const rerender = () => bump((n) => n + 1)

  const firstSessionAt = sessions.length
    ? sessions.map((s) => s.date).sort()[0]
    : null
  const notice = homeBackupNotice({
    times: getBackupTimes(),
    firstSessionAt,
    snoozedUntil: getNudgeSnoozedUntil(),
    noticeShown: isSnapshotNoticeShown(),
    driveIssue: getDriveIssue(),
    now,
  })
  if (notice === null) return null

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
      <button className="primary block" onClick={() => { void downloadBackupFile(now).then(rerender) }}>
        지금 내보내기
      </button>
    </div>
  )
}
