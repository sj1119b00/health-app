import { describe, it, expect, beforeEach } from 'vitest'
import { markBackedUp, getLastBackupAt, backupAgeLabel } from './backupStatus'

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
