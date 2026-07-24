import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import BackupNudge from './BackupNudge'
import AppDialog from './AppDialog'
import { clearDialogs } from '../lib/dialog'
import { markBackedUp, markSnapshotDone, markSnapshotNoticeShown, getNudgeSnoozedUntil, getDriveIssue, setDriveIssue } from '../lib/backupStatus'
import type { Session } from '../types'

// downloadBackupFile은 실제로 markBackedUp을 호출해 타임스탬프를 갱신한다(프로덕션 동작 재현).
// 테스트의 now와 동일한 시각을 하드코딩해야 한다 — outer scope 변수(now)를 factory에서
// 참조하면 vitest의 훅 규칙(hoisting) 위반이라 리터럴로 고정한다.
vi.mock('../lib/exportFile', () => ({
  downloadBackupFile: vi.fn(async () => {
    const { markBackedUp } = await import('../lib/backupStatus')
    markBackedUp(new Date('2026-07-08T12:00:00Z'))
    return 'downloaded' as const
  }),
}))
vi.mock('../lib/googleAuth', () => ({
  isDriveAvailable: vi.fn(() => false),
  isDriveConnected: vi.fn(() => false),
  connectDrive: vi.fn(async () => null as { email: string } | null),
}))
vi.mock('../lib/driveBackup', () => ({
  uploadDriveBackup: vi.fn(async () => true),
}))
vi.mock('../repo', () => ({
  exportAll: vi.fn(async () => ({ version: 1 })),
}))

const S = (date: string): Session =>
  ({ id: 1, routineId: 1, date, entries: [], note: '' } as unknown as Session)
const now = new Date('2026-07-08T12:00:00Z')

function renderNudge(sessions: Session[]) {
  return render(<MemoryRouter><BackupNudge sessions={sessions} now={now} /><AppDialog /></MemoryRouter>)
}

describe('BackupNudge', () => {
  beforeEach(() => { localStorage.clear(); clearDialogs() })

  it('기록이 없으면 아무것도 렌더하지 않는다', () => {
    const { container } = renderNudge([])
    expect(container).toBeEmptyDOMElement()
  })

  it('백업 7일 경과면 넛지가 뜨고, 내보내기를 누르면 파일 다운로드 후 사라진다', async () => {
    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    renderNudge([S('2026-06-01T00:00:00Z')])
    expect(screen.getByText(/백업한 지 7일이 지났어요/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('지금 내보내기'))
    const { downloadBackupFile } = await import('../lib/exportFile')
    expect(downloadBackupFile).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText(/백업한 지 7일이 지났어요/)).not.toBeInTheDocument())
  })

  // 내보내기가 실패하면 넛지는 남아 있어야 하고(백업 안 됐으니), 실패를 알려야 한다.
  it('내보내기가 실패하면 알려주고 넛지가 그대로 남는다', async () => {
    const { downloadBackupFile } = await import('../lib/exportFile')
    vi.mocked(downloadBackupFile).mockResolvedValueOnce('failed')

    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    renderNudge([S('2026-06-01T00:00:00Z')])
    fireEvent.click(screen.getByText('지금 내보내기'))

    // 실패 알림이 FitMate 알림창(시트)으로 뜬다
    expect(await screen.findByText('내보내기를 못 했어요')).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    expect(screen.getByText(/백업한 지 7일이 지났어요/)).toBeInTheDocument()
  })

  it('X를 누르면 7일 스누즈되고 사라진다', () => {
    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    renderNudge([S('2026-06-01T00:00:00Z')])
    fireEvent.click(screen.getByLabelText('닫기'))
    expect(getNudgeSnoozedUntil()).not.toBeNull()
    expect(screen.queryByText(/백업한 지/)).not.toBeInTheDocument()
  })

  it('첫 스냅샷 성공 후엔 안내 카드가 넛지보다 우선하고, 확인 시 다시 안 뜬다', () => {
    markSnapshotDone(new Date('2026-07-08T10:00:00Z'))
    renderNudge([S('2026-06-01T00:00:00Z')])
    expect(screen.getByText(/폰에 자동 백업/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    expect(screen.queryByText(/자동 백업/)).not.toBeInTheDocument()
  })

  it('드라이브 백업이 밀려 있으면 한 탭 배너', () => {
    setDriveIssue('pending')
    renderNudge([S('2026-06-01T00:00:00Z')])
    expect(screen.getByText(/드라이브 백업이 밀려 있어요/)).toBeInTheDocument()
    expect(screen.getByText('지금 백업')).toBeInTheDocument()
  })

  it('pending 배너의 "지금 백업"은 인터랙티브 토큰으로 업로드를 재시도한다', async () => {
    const { uploadDriveBackup } = await import('../lib/driveBackup')
    setDriveIssue('pending')
    renderNudge([S('2026-06-01T00:00:00Z')])
    fireEvent.click(screen.getByText('지금 백업'))
    await waitFor(() => expect(uploadDriveBackup).toHaveBeenCalled())
    expect(vi.mocked(uploadDriveBackup).mock.calls[0][2]).toBe(true)
  })

  it('재연결 필요 배너', () => {
    setDriveIssue('reauth')
    renderNudge([S('2026-06-01T00:00:00Z')])
    expect(screen.getByText(/드라이브 연결이 풀렸어요/)).toBeInTheDocument()
    expect(screen.getByText('다시 연결')).toBeInTheDocument()
  })

  it('재연결 성공하면 이슈가 풀리고 배너가 사라진다', async () => {
    const { connectDrive } = await import('../lib/googleAuth')
    vi.mocked(connectDrive).mockResolvedValueOnce({ email: 'user@gmail.com' })
    setDriveIssue('reauth')
    renderNudge([S('2026-06-01T00:00:00Z')])
    fireEvent.click(screen.getByText('다시 연결'))
    await waitFor(() => expect(screen.queryByText(/드라이브 연결이 풀렸어요/)).not.toBeInTheDocument())
    expect(connectDrive).toHaveBeenCalledTimes(1)
    expect(getDriveIssue()).toBeNull()
  })

  it('재연결 실패하면 알림을 띄우고 배너는 그대로 남는다', async () => {
    const { connectDrive } = await import('../lib/googleAuth')
    vi.mocked(connectDrive).mockResolvedValueOnce(null)
    setDriveIssue('reauth')
    renderNudge([S('2026-06-01T00:00:00Z')])
    fireEvent.click(screen.getByText('다시 연결'))
    expect(await screen.findByText('연결에 실패했어요')).toBeInTheDocument()
    expect(screen.getByText('팝업이 차단됐는지 확인해 주세요.')).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    expect(screen.getByText(/드라이브 연결이 풀렸어요/)).toBeInTheDocument()
  })

  it('용량 부족 배너', () => {
    setDriveIssue('quota')
    renderNudge([S('2026-06-01T00:00:00Z')])
    expect(screen.getByText(/드라이브 용량이 부족해요/)).toBeInTheDocument()
  })
})
