import { describe, it, expect } from 'vitest'
import { serializeBackup, parseBackup, summarizeBackup, type BackupData } from './backup'

const data: BackupData = {
  version: 1,
  exercises: [{ id: 1, name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }],
  routines: [],
  sessions: [],
  settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' as const }],
}

describe('backup', () => {
  it('직렬화 → 파싱 라운드트립', () => {
    expect(parseBackup(serializeBackup(data))).toEqual(data)
  })

  it('activeWorkout가 있으면 라운드트립에 보존된다', () => {
    const withActive: BackupData = {
      ...data,
      activeWorkout: { routineId: 0, routineName: '자유 운동', restEndsAt: null, work: [] },
    }
    expect(parseBackup(serializeBackup(withActive))).toEqual(withActive)
  })

  it('잘못된 JSON은 throw', () => {
    expect(() => parseBackup('not json{')).toThrow()
  })

  it('필수 배열 키 없으면 throw', () => {
    expect(() => parseBackup(JSON.stringify({ version: 1, exercises: [] }))).toThrow(/routines/)
  })

  it('version이 없으면 throw(손상/비백업 파일 방어)', () => {
    expect(() => parseBackup(JSON.stringify({ exercises: [], routines: [], sessions: [], settings: [] }))).toThrow(/버전/)
  })

  it('현재보다 높은 version은 throw(미래 파일 방어)', () => {
    expect(() => parseBackup(JSON.stringify({ version: 999, exercises: [], routines: [], sessions: [], settings: [] }))).toThrow(/업데이트|최신/)
  })

  it('summarizeBackup은 개수와 마지막 기록일을 센다', () => {
    const d: BackupData = {
      ...data,
      sessions: [
        { id: 1, routineId: 0, date: '2026-06-01T00:00:00Z', entries: [], note: '' },
        { id: 2, routineId: 0, date: '2026-06-09T00:00:00Z', entries: [], note: '' },
      ],
    }
    const sum = summarizeBackup(d)
    expect(sum.exercises).toBe(1)
    expect(sum.sessions).toBe(2)
    expect(sum.lastSessionDate).toBe('2026-06-09T00:00:00Z')
    expect(sum.hasActiveWorkout).toBe(false)
  })
})
