import { ko, type MsgKey } from './ko'
import { en } from './en'

export type { MsgKey }
export type Lang = 'ko' | 'en'

const LANG_KEY = 'health:lang'
const UNIT_KEY = 'health:unit'

export function getLang(): Lang {
  try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ko' } catch { return 'ko' }
}

/** 언어를 고른 적 있는가. 저장소 실패 시 true(선택 화면을 띄우지 않는 쪽이 안전). */
export function hasChosenLang(): boolean {
  try { return localStorage.getItem(LANG_KEY) != null } catch { return true }
}

/** lb를 쓰는 지역(미국·라이베리아·미얀마)인가. 'en-US' 같은 태그에서 지역만 본다. */
export function isLbRegion(tag: string): boolean {
  const m = /-([A-Za-z]{2})(?:-|$)/.exec(tag)
  const region = m ? m[1].toUpperCase() : ''
  return region === 'US' || region === 'LR' || region === 'MM'
}

/** 언어 저장 + 단위가 미정이면 지역으로 자동 결정. 새로고침은 호출부 책임. */
export function chooseLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang)
    document.documentElement.lang = lang
    if (localStorage.getItem(UNIT_KEY) == null) {
      const lb = lang === 'en' && isLbRegion(navigator.language)
      localStorage.setItem(UNIT_KEY, lb ? 'lb' : 'kg')
    }
  } catch { /* 무시 */ }
}

function interpolate(tpl: string, params?: Record<string, string | number>): string {
  if (!params) return tpl
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] != null ? String(params[k]) : m))
}

/** 현재 언어의 문구. en에 없으면 ko 폴백(빈 화면 방지). */
export function t(key: MsgKey, params?: Record<string, string | number>): string {
  const entry = getLang() === 'en' ? (en[key] ?? ko[key]) : ko[key]
  const tpl = typeof entry === 'string' ? entry : entry.other
  return interpolate(tpl, params)
}

/** 개수 문구. {n}에 count가 자동으로 들어간다. */
export function tn(key: MsgKey, count: number, params?: Record<string, string | number>): string {
  const entry = getLang() === 'en' ? (en[key] ?? ko[key]) : ko[key]
  const tpl = typeof entry === 'string' ? entry : (count === 1 ? entry.one : entry.other)
  return interpolate(tpl, { n: count, ...params })
}
