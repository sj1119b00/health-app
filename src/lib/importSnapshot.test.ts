import { describe, it, expect, beforeEach } from 'vitest'
import {
  savePreImportSnapshot, saveMergeSnapshot, loadPreImportSnapshot, hasPreImportSnapshot, clearPreImportSnapshot,
} from './importSnapshot'

beforeEach(() => localStorage.clear())

describe('importSnapshot', () => {
  it('저장 → 로드 라운드트립', () => {
    savePreImportSnapshot('{"a":1}', new Date('2026-06-19T00:00:00Z'))
    const s = loadPreImportSnapshot()
    expect(s).toMatchObject({ kind: 'replace', json: '{"a":1}' })
    expect(s?.at).toBe('2026-06-19T00:00:00.000Z')
    expect(hasPreImportSnapshot()).toBe(true)
  })

  it('없으면 null', () => {
    expect(loadPreImportSnapshot()).toBeNull()
    expect(hasPreImportSnapshot()).toBe(false)
  })

  it('clear 후 null', () => {
    savePreImportSnapshot('x')
    clearPreImportSnapshot()
    expect(loadPreImportSnapshot()).toBeNull()
  })

  it('합치기 스냅샷은 추가된 id만 담는다', () => {
    const added = { exercises: [], routines: [3], sessions: [7, 8], bodyMetrics: [], aiChats: [], aiMemory: [], trackers: [], trackerEntries: [], meals: [] }
    saveMergeSnapshot(added)
    expect(loadPreImportSnapshot()).toMatchObject({ kind: 'merge', added })
  })

  it('옛 형식(전체 JSON만 있는 스냅샷)은 쓰지 않고 치운다 — 통째로 되돌려 이후 기록을 지우던 것', () => {
    localStorage.setItem('health:preImportSnapshot', JSON.stringify({ at: '2026-06-19T00:00:00Z', json: '{}' }))
    expect(loadPreImportSnapshot()).toBeNull()
    expect(localStorage.getItem('health:preImportSnapshot')).toBeNull()
  })

  it('깨진 값은 null(throw 안 함)', () => {
    localStorage.setItem('health:preImportSnapshot', 'not json{')
    expect(loadPreImportSnapshot()).toBeNull()
  })
})
