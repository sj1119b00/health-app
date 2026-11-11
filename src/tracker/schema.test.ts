import { describe, expect, it } from 'vitest'
import { parseTrackerChange, parseTrackerSpec } from './schema'
import type { Fact } from '../chat/types'
import type { Tracker } from './types'

const facts: Record<string, Fact> = { 'calc:protein.daily': { id: 'calc:protein.daily', kind: 'gRange', value: 115, hi: 160, label: 'x' } }
const ctx = (userTexts: string[] = ['단백질 기록 메뉴 만들어줘']) => ({ userTexts, facts }) // i18n-ok: 테스트 데이터
const protein = { name: '단백질', icon: 'protein', kind: 'nutrition', entryMode: 'multi', fields: [{ name: '단백질', type: 'number', unit: 'g', min: 0, max: 300 }, { name: '음식', type: 'text' }], goal: { field: 0, per: 'day', calc: 'calc:protein.daily' } } // i18n-ok: 테스트 데이터

describe('기록장 설계도 검사(스펙 17.3) — AI는 JSON 설계도만, 앱이 검사', () => {
  it('builds a protein tracker with an app-calculated goal and app-made keys', () => {
    const spec = parseTrackerSpec(protein, ctx())!
    expect(spec.fields.map((f) => f.key)).toEqual(['f1', 'f2'])
    expect(spec.fields[0]).toMatchObject({ type: 'number', unit: 'g', required: true, summary: 'sum' })
    expect(spec.goal).toEqual({ key: 'f1', per: 'day', lo: 115, hi: 160, source: 'calc', calcId: 'calc:protein.daily' })
  })
  it('rejects non-fitness kinds, unknown icons, code-ish text and too many fields', () => {
    expect(parseTrackerSpec({ ...protein, kind: 'budget' }, ctx())).toBeNull()
    expect(parseTrackerSpec({ ...protein, icon: 'money' }, ctx())).toBeNull()
    expect(parseTrackerSpec({ ...protein, name: '<script>' }, ctx())).toBeNull()
    expect(parseTrackerSpec({ ...protein, fields: Array.from({ length: 9 }, (_, i) => ({ name: `칸${i}`, type: 'check' })) }, ctx())).toBeNull() // i18n-ok: 테스트 데이터
    expect(parseTrackerSpec({ ...protein, fields: [{ name: '기분', type: 'choice', options: ['좋음'] }] }, ctx())).toBeNull() // i18n-ok: 테스트 데이터
  })
  it('a goal number must be something the user said; otherwise the tracker is made without a goal', () => {
    const said = parseTrackerSpec({ ...protein, goal: { field: 0, per: 'day', value: 120 } }, ctx(['하루 120g 목표로 단백질 기록 만들어줘']))! // i18n-ok: 테스트 데이터
    expect(said.goal).toMatchObject({ lo: 120, source: 'user' })
    const made = parseTrackerSpec({ ...protein, goal: { field: 0, per: 'day', value: 75 } }, ctx())!
    expect(made.goal).toBeUndefined()
  })
  it('changes keep field keys: rename, add, and remove = hide', () => {
    const t: Tracker = { uid: 't1', createdAt: '', updatedAt: '', ...parseTrackerSpec(protein, ctx())! }
    const out = parseTrackerChange({ trackerUid: 't1', renameFields: [{ key: 'f2', name: '먹은 것' }], addFields: [{ name: '물', type: 'number', unit: 'ml' }], removeFields: ['f2'] }, t, ctx())! // i18n-ok: 테스트 데이터
    expect(out.next.fields.map((f) => [f.key, f.name, f.hidden ?? false])).toEqual([['f1', '단백질', false], ['f2', '먹은 것', true], ['f3', '물', false]]) // i18n-ok: 테스트 데이터
    expect(out.rows.map((r) => r.kind)).toEqual(['rename', 'remove', 'add'])
    expect(parseTrackerChange({ trackerUid: 't1' }, t, ctx())).toBeNull() // 바뀌는 게 없으면 버림
  })
})
