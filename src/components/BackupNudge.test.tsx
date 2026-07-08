import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BackupNudge from './BackupNudge'
import { markBackedUp, markSnapshotDone, markSnapshotNoticeShown, getNudgeSnoozedUntil } from '../lib/backupStatus'
import type { Session } from '../types'

// downloadBackupFile은 실제로 markBackedUp을 호출해 타임스탬프를 갱신한다(프로덕션 동작 재현).
// 테스트의 now와 동일한 시각을 하드코딩해야 한다 — outer scope 변수(now)를 factory에서
// 참조하면 vitest의 훅 규칙(hoisting) 위반이라 리터럴로 고정한다.
vi.mock('../lib/exportFile', () => ({
  downloadBackupFile: vi.fn(async () => {
    const { markBackedUp } = await import('../lib/backupStatus')
    markBackedUp(new Date('2026-07-08T12:00:00Z'))
  }),
}))

const S = (date: string): Session =>
  ({ id: 1, routineId: 1, date, entries: [], note: '' } as unknown as Session)
const now = new Date('2026-07-08T12:00:00Z')

describe('BackupNudge', () => {
  beforeEach(() => localStorage.clear())

  it('기록이 없으면 아무것도 렌더하지 않는다', () => {
    const { container } = render(<BackupNudge sessions={[]} now={now} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('백업 7일 경과면 넛지가 뜨고, 내보내기를 누르면 파일 다운로드 후 사라진다', async () => {
    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
    expect(screen.getByText(/백업한 지 7일이 지났어요/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('지금 내보내기'))
    const { downloadBackupFile } = await import('../lib/exportFile')
    expect(downloadBackupFile).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText(/백업한 지 7일이 지났어요/)).not.toBeInTheDocument())
  })

  it('X를 누르면 7일 스누즈되고 사라진다', () => {
    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
    fireEvent.click(screen.getByLabelText('닫기'))
    expect(getNudgeSnoozedUntil()).not.toBeNull()
    expect(screen.queryByText(/백업한 지/)).not.toBeInTheDocument()
  })

  it('첫 스냅샷 성공 후엔 안내 카드가 넛지보다 우선하고, 확인 시 다시 안 뜬다', () => {
    markSnapshotDone(new Date('2026-07-08T10:00:00Z'))
    render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
    expect(screen.getByText(/폰에 자동 백업/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    expect(screen.queryByText(/자동 백업/)).not.toBeInTheDocument()
  })
})
