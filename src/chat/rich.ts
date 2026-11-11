import { exName } from '../data/exerciseNamesEn'
import { formatFact } from './format'
import type { Lang } from '../i18n'
import type { FactPack, Rich } from './types'

/** 모델 글 조각 → 평문(사실 토큰은 앱 값, 운동·루틴 토큰은 이름). 지난 상담 요약 저장·접근성 이름에 쓴다. */
export function richText(r: Rich, pack: Pick<FactPack, 'facts' | 'exercises' | 'routines'>, lang?: Lang): string {
  return r.map((s) => {
    if ('s' in s) return s.s
    if ('f' in s) { const f = pack.facts[s.f]; return f ? formatFact(f, lang) : '' }
    if ('ex' in s) return exName(pack.exercises.find((e) => e.id === s.ex)?.name ?? '')
    return pack.routines.find((x) => x.id === s.rt)?.name ?? ''
  }).join('').replace(/\s+/g, ' ').trim()
}
