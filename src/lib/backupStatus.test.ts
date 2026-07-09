import { describe, it, expect, beforeEach } from 'vitest'
import {
  markSnapshotDone, getSnapshotAt, markDriveBackupDone, getDriveBackupAt,
  snoozeNudge, getNudgeSnoozedUntil, isSnapshotNoticeShown, markSnapshotNoticeShown,
  getBackupTimes, markBackedUp, getLastBackupAt, backupAgeLabel,
  setDriveIssue, getDriveIssue, clearDriveIssue,
} from './backupStatus'

beforeEach(() => localStorage.clear())

describe('backupStatus', () => {
  it('기록 전에는 null, 라벨은 "아직 안 함"', () => {
    expect(getLastBackupAt()).toBeNull()
    expect(backupAgeLabel(null)).toBe('아직 안 함')
  })

  it('markBackedUp 후 ISO가 저장된다', () => {
    const now = new Date('2026-06-17T09:00:00.000Z')
    markBackedUp(now)
    expect(getLastBackupAt()).toBe(now.toISOString())
  })

  it('같은 날이면 "오늘"', () => {
    const last = new Date('2026-06-17T01:00:00.000Z').toISOString()
    expect(backupAgeLabel(last, new Date('2026-06-17T23:00:00.000Z'))).toBe('오늘')
  })

  it('3일 지나면 "3일 전"', () => {
    const last = new Date('2026-06-14T09:00:00.000Z').toISOString()
    expect(backupAgeLabel(last, new Date('2026-06-17T09:00:00.000Z'))).toBe('3일 전')
  })

  it('손상된 값이면 "아직 안 함"', () => {
    expect(backupAgeLabel('not-a-date')).toBe('아직 안 함')
  })
})

describe('백업 시각 확장 키', () => {
  beforeEach(() => localStorage.clear())

  it('스냅샷 시각 기록·조회', () => {
    expect(getSnapshotAt()).toBeNull()
    markSnapshotDone(new Date('2026-07-08T10:00:00Z'))
    expect(getSnapshotAt()).toBe('2026-07-08T10:00:00.000Z')
  })

  it('드라이브 시각 기록·조회', () => {
    markDriveBackupDone(new Date('2026-07-08T11:00:00Z'))
    expect(getDriveBackupAt()).toBe('2026-07-08T11:00:00.000Z')
  })

  it('넛지 스누즈는 now+days', () => {
    snoozeNudge(new Date('2026-07-08T00:00:00Z'), 7)
    expect(getNudgeSnoozedUntil()).toBe('2026-07-15T00:00:00.000Z')
  })

  it('첫 스냅샷 안내 플래그', () => {
    expect(isSnapshotNoticeShown()).toBe(false)
    markSnapshotNoticeShown()
    expect(isSnapshotNoticeShown()).toBe(true)
  })

  it('getBackupTimes는 세 키를 모은다', () => {
    markBackedUp(new Date('2026-07-01T00:00:00Z'))
    markSnapshotDone(new Date('2026-07-02T00:00:00Z'))
    expect(getBackupTimes()).toEqual({
      manualAt: '2026-07-01T00:00:00.000Z',
      snapshotAt: '2026-07-02T00:00:00.000Z',
      driveAt: null,
    })
  })

  it('드라이브 이슈 플래그', () => {
    expect(getDriveIssue()).toBeNull()
    setDriveIssue('pending')
    expect(getDriveIssue()).toBe('pending')
    setDriveIssue('reauth')
    expect(getDriveIssue()).toBe('reauth')
    clearDriveIssue()
    expect(getDriveIssue()).toBeNull()
  })
})
