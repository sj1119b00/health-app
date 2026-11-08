import { afterEach, describe, expect, it } from 'vitest'
import { addForgotten, checkCandidate, loadForgotten, memoryHash, removeForgotten } from './memory'

afterEach(() => localStorage.clear())

describe('기억 후보 검사(스펙 9.3)', () => {
  it('keeps a goal the user said, digits included only when the user typed them', () => {
    expect(checkCandidate({ kind: 'goal', text: '벤치 65kg 넘기기' }, ['벤치 65kg 넘기는 게 목표야'])).toEqual({ kind: 'goal', text: '벤치 65kg 넘기기' }) // i18n-ok: 테스트 데이터
    expect(checkCandidate({ kind: 'goal', text: '벤치 65kg 넘기기' }, ['벤치를 더 들고 싶어'])).toBeNull() // i18n-ok: 테스트 데이터
  })
  it('rejects kinds outside the four, extra keys, links, markup and long text', () => {
    expect(checkCandidate({ kind: 'mood', text: '기분 좋음' }, [])).toBeNull() // i18n-ok: 테스트 데이터
    expect(checkCandidate({ kind: 'goal', text: '근육 늘리기', why: 'x' }, [])).toBeNull() // i18n-ok: 테스트 데이터
    expect(checkCandidate({ kind: 'preference', text: 'see https://x.io' }, [])).toBeNull()
    expect(checkCandidate({ kind: 'dislike', text: '<b>버피</b>' }, [])).toBeNull() // i18n-ok: 테스트 데이터
    expect(checkCandidate({ kind: 'condition', text: '가'.repeat(81) }, [])).toBeNull() // i18n-ok: 테스트 데이터
    expect(checkCandidate('goal', [])).toBeNull()
  })
  it('normalizes before hashing so the same memory is recognized', () => {
    expect(memoryHash('왼쪽 어깨 통증!')).toBe(memoryHash('  왼쪽   어깨 통증 ')) // i18n-ok: 테스트 데이터
    expect(memoryHash('버피 싫어')).not.toBe(memoryHash('스쿼트 싫어')) // i18n-ok: 테스트 데이터
  })
  it('remembers forgotten hashes on this phone and can undo', () => {
    addForgotten('abc'); addForgotten('abc'); addForgotten('def')
    expect(loadForgotten()).toEqual(['abc', 'def'])
    removeForgotten('abc')
    expect(loadForgotten()).toEqual(['def'])
  })
})
