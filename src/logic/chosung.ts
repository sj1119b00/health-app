// 한글 초성 검색: "ㅂ"만 쳐도 벤치·바벨처럼 그 초성이 든 운동을 찾게 해준다.

// 완성형 한글(가~힣)의 첫 자음 19개(호환 자모). IME가 낱자로 입력하는 문자와 동일.
const LEAD = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const HANGUL_BASE = 0xac00 // '가'
const HANGUL_LAST = 0xd7a3 // '힣'

/** 완성 글자는 첫 자음으로, 나머지(낱자·공백·영문)는 그대로. 예: "벤치" → "ㅂㅊ" */
export function toChosung(s: string): string {
  let out = ''
  for (const ch of s) {
    const code = ch.charCodeAt(0)
    if (code >= HANGUL_BASE && code <= HANGUL_LAST) {
      out += LEAD[Math.floor((code - HANGUL_BASE) / 588)]
    } else {
      out += ch
    }
  }
  return out
}

/** 운동 이름이 검색어에 맞는지. 완성어 부분일치 또는 초성 일치면 true. */
export function matchesQuery(name: string, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (q === '') return true
  const n = name.toLowerCase()
  return n.includes(q) || toChosung(n).includes(toChosung(q))
}
