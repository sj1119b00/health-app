import { describe, it, expect } from 'vitest'
import { serializeBackup, parseBackup, type BackupData } from './backup'

const data: BackupData = {
  version: 1,
  exercises: [{ id: 1, name: '벤치', kind: 'weighted', bodyPart: 'upper', incrementKg: 2.5 }],
  routines: [],
  sessions: [],
  settings: [{ id: 1, defaultIncrementUpper: 2.5, defaultIncrementLower: 5, defaultRestSeconds: 90 }],
}

describe('backup', () => {
  it('직렬화 → 파싱 라운드트립', () => {
    expect(parseBackup(serializeBackup(data))).toEqual(data)
  })

  it('잘못된 JSON은 throw', () => {
    expect(() => parseBackup('not json{')).toThrow()
  })

  it('필수 배열 키 없으면 throw', () => {
    expect(() => parseBackup(JSON.stringify({ version: 1, exercises: [] }))).toThrow(/routines/)
  })
})
