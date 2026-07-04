import { describe, it, expect } from 'vitest'
import { toChosung, matchesQuery } from './chosung'

describe('toChosung', () => {
  it('완성 글자를 첫 자음으로 바꾼다', () => {
    expect(toChosung('벤치프레스')).toBe('ㅂㅊㅍㄹㅅ')
    expect(toChosung('바벨')).toBe('ㅂㅂ')
  })

  it('한글 아닌 글자는 그대로 둔다', () => {
    expect(toChosung('벤치 프레스')).toBe('ㅂㅊ ㅍㄹㅅ')
    expect(toChosung('Bench')).toBe('Bench')
    expect(toChosung('ㅂㅊ')).toBe('ㅂㅊ') // 이미 낱자면 유지
  })
})

describe('matchesQuery', () => {
  it('낱자 초성 하나로 그 초성이 든 운동을 모두 찾는다', () => {
    expect(matchesQuery('벤치프레스', 'ㅂ')).toBe(true)
    expect(matchesQuery('바벨 로우', 'ㅂ')).toBe(true)
    expect(matchesQuery('인클라인 벤치프레스', 'ㅂ')).toBe(true) // 중간 글자도 매칭
    expect(matchesQuery('덤벨 컬', 'ㅂ')).toBe(true)      // 덤'벨'
    expect(matchesQuery('스쿼트', 'ㅂ')).toBe(false)
  })

  it('초성 여러 개로 좁힌다', () => {
    expect(matchesQuery('벤치프레스', 'ㅂㅊ')).toBe(true)
    expect(matchesQuery('바벨 로우', 'ㅂㅊ')).toBe(false)
  })

  it('완성어 검색은 그대로 정확히 동작한다', () => {
    expect(matchesQuery('벤치프레스', '벤치')).toBe(true)
    expect(matchesQuery('바벨 로우', '벤치')).toBe(false)
  })

  it('한글 조합 중간 상태(벤ㅊ)도 매칭된다', () => {
    expect(matchesQuery('벤치프레스', '벤ㅊ')).toBe(true)
  })

  it('영어 이름은 대소문자 무시하고 부분 매칭', () => {
    expect(matchesQuery('Bench Press', 'bench')).toBe(true)
    expect(matchesQuery('Bench Press', 'PRESS')).toBe(true)
  })

  it('빈 검색어는 항상 true', () => {
    expect(matchesQuery('벤치프레스', '')).toBe(true)
    expect(matchesQuery('벤치프레스', '   ')).toBe(true)
  })
})
