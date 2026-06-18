import { describe, it, expect } from 'vitest'
import { serializeBackup, parseBackup, type BackupData } from './backup'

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
})
