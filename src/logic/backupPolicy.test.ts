import { describe, it, expect } from 'vitest'
import {
  latestBackupAt, snapshotFileName, pruneNames, homeBackupNotice,
  driveBackupFileName, SNAPSHOT_KEEP, type BackupTimes,
} from './backupPolicy'

const T = (m: string | null, s: string | null, d: string | null): BackupTimes =>
  ({ manualAt: m, snapshotAt: s, driveAt: d })

describe('latestBackupAt', () => {
  it('셋 중 가장 최근 ISO를 고른다', () => {
    expect(latestBackupAt(T('2026-07-01T00:00:00Z', '2026-07-05T00:00:00Z', null)))
      .toBe('2026-07-05T00:00:00Z')
  })
  it('전부 null이면 null', () => {
    expect(latestBackupAt(T(null, null, null))).toBeNull()
  })
})

describe('snapshotFileName', () => {
  it('로컬 날짜 기준 이름', () => {
    expect(snapshotFileName(new Date(2026, 6, 8, 9, 30))).toBe('GritSet-백업-2026-07-08.json')
  })
  it('한 자리 월·일 0 패딩', () => {
    expect(snapshotFileName(new Date(2026, 0, 3))).toBe('GritSet-백업-2026-01-03.json')
  })
})

describe('pruneNames', () => {
  it('사전순 내림차순으로 keep개를 남기고 나머지를 삭제 대상으로', () => {
    const names = [
      'GritSet-백업-2026-07-01.json', 'GritSet-백업-2026-07-03.json',
      'GritSet-백업-2026-07-02.json', 'GritSet-백업-2026-07-05.json',
      'GritSet-백업-2026-07-04.json', 'GritSet-백업-2026-07-06.json',
    ]
    expect(pruneNames(names, SNAPSHOT_KEEP)).toEqual(['GritSet-백업-2026-07-01.json'])
  })
  it('keep 이하면 빈 배열', () => {
    expect(pruneNames(['a.json'], 5)).toEqual([])
  })
})

describe('homeBackupNotice', () => {
  const now = new Date('2026-07-08T12:00:00Z')
  it('스냅샷이 있고 첫 안내를 아직 안 봤으면 first-snapshot', () => {
    expect(homeBackupNotice({
      times: T(null, '2026-07-08T10:00:00Z', null),
      firstSessionAt: '2026-07-08T09:00:00Z', snoozedUntil: null, noticeShown: false, driveIssue: null, now,
    })).toBe('first-snapshot')
  })
  it('마지막 백업 7일 경과면 stale', () => {
    expect(homeBackupNotice({
      times: T('2026-06-30T00:00:00Z', null, null),
      firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null, noticeShown: true, driveIssue: null, now,
    })).toBe('stale')
  })
  it('백업이 하나도 없으면 첫 기록으로부터 7일 경과 시 stale', () => {
    expect(homeBackupNotice({
      times: T(null, null, null),
      firstSessionAt: '2026-06-25T00:00:00Z', snoozedUntil: null, noticeShown: true, driveIssue: null, now,
    })).toBe('stale')
  })
  it('기록 자체가 없으면 null', () => {
    expect(homeBackupNotice({
      times: T(null, null, null), firstSessionAt: null,
      snoozedUntil: null, noticeShown: true, driveIssue: null, now,
    })).toBeNull()
  })
  it('7일 미경과면 null', () => {
    expect(homeBackupNotice({
      times: T('2026-07-05T00:00:00Z', null, null),
      firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null, noticeShown: true, driveIssue: null, now,
    })).toBeNull()
  })
  it('스누즈 중이면 stale 대신 null', () => {
    expect(homeBackupNotice({
      times: T('2026-06-01T00:00:00Z', null, null),
      firstSessionAt: '2026-05-01T00:00:00Z', snoozedUntil: '2026-07-10T00:00:00Z',
      noticeShown: true, driveIssue: null, now,
    })).toBeNull()
  })
  it('스누즈가 지났으면 다시 stale', () => {
    expect(homeBackupNotice({
      times: T('2026-06-01T00:00:00Z', null, null),
      firstSessionAt: '2026-05-01T00:00:00Z', snoozedUntil: '2026-07-07T00:00:00Z',
      noticeShown: true, driveIssue: null, now,
    })).toBe('stale')
  })
  it('first-snapshot이 stale보다 우선', () => {
    expect(homeBackupNotice({
      times: T(null, '2026-06-01T00:00:00Z', null),
      firstSessionAt: '2026-05-01T00:00:00Z', snoozedUntil: null, noticeShown: false, driveIssue: null, now,
    })).toBe('first-snapshot')
  })
  it('스누즈 만료 직후(밀리초 정밀도 무관)엔 다시 stale', () => {
    expect(homeBackupNotice({
      times: T('2026-06-01T00:00:00Z', null, null),
      firstSessionAt: '2026-05-01T00:00:00Z',
      snoozedUntil: '2026-07-08T12:00:00Z', // now와 같은 시각(초 단위 표기)
      noticeShown: true, driveIssue: null, now: new Date('2026-07-08T12:00:00.500Z'),
    })).toBe('stale')
  })
  it('정확히 7일 경과 시점부터 stale (>= 경계)', () => {
    expect(homeBackupNotice({
      times: T('2026-07-01T12:00:00Z', null, null),
      firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null,
      noticeShown: true, driveIssue: null, now: new Date('2026-07-08T12:00:00Z'),
    })).toBe('stale')
  })
})

describe('driveBackupFileName', () => {
  it('ISO에서 콜론·점을 -로 바꾼 이름 (사전순=시간순)', () => {
    expect(driveBackupFileName(new Date('2026-07-08T12:30:05.123Z')))
      .toBe('gritset-backup-2026-07-08T12-30-05-123Z.enc')
  })
})

describe('homeBackupNotice 드라이브 변형', () => {
  const now = new Date('2026-07-08T12:00:00Z')
  const base = {
    times: T(null, null, '2026-07-08T00:00:00Z'),
    firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null, noticeShown: true, now,
  }
  it('reauth 이슈가 최우선', () => {
    expect(homeBackupNotice({ ...base, noticeShown: false, driveIssue: 'reauth' })).toBe('drive-reauth')
  })
  it('quota', () => {
    expect(homeBackupNotice({ ...base, driveIssue: 'quota' })).toBe('drive-quota')
  })
  it('pending', () => {
    expect(homeBackupNotice({ ...base, driveIssue: 'pending' })).toBe('drive-pending')
  })
  it('이슈 없으면 기존 판정 유지', () => {
    expect(homeBackupNotice({ ...base, driveIssue: null })).toBeNull()
  })
})
