import { describe, it, expect, beforeEach } from 'vitest'
import {
  savePreImportSnapshot, loadPreImportSnapshot, hasPreImportSnapshot, clearPreImportSnapshot,
} from './importSnapshot'

beforeEach(() => localStorage.clear())

describe('importSnapshot', () => {
  it('저장 → 로드 라운드트립', () => {
    savePreImportSnapshot('{"a":1}', new Date('2026-06-19T00:00:00Z'))
    const s = loadPreImportSnapshot()
    expect(s?.json).toBe('{"a":1}')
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

  it('깨진 값은 null(throw 안 함)', () => {
    localStorage.setItem('health:preImportSnapshot', 'not json{')
    expect(loadPreImportSnapshot()).toBeNull()
  })
})
