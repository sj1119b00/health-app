import { ko, type MsgKey } from './ko'
import { en } from './en'

export type { MsgKey }
export type Lang = 'ko' | 'en'
/** 저장되는 선호값 — 'system'이면 기기 언어를 따라간다. */
export type LangPref = 'system' | Lang

const LANG_KEY = 'health:lang'
const UNIT_KEY = 'health:unit'

/** 기기 언어에서 ko/en만 뽑는다. 'ko'로 시작하지 않으면 전부 en. */
function systemLang(): Lang {
  try { return navigator.language?.toLowerCase().startsWith('ko') ? 'ko' : 'en' } catch { return 'en' }
}

/** 저장된 원본 선호값('system'/'ko'/'en'). 미선택 상태도 명시적으로 'system'. */
export function getLangPref(): LangPref {
  try {
    const v = localStorage.getItem(LANG_KEY)
    return v === 'ko' || v === 'en' ? v : 'system'
  } catch { return 'system' }
}

/** 실제로 표시할 언어. 선호값이 'system'이면 기기 언어로 해석한다. */
export function getLang(): Lang {
  const pref = getLangPref()
  return pref === 'system' ? systemLang() : pref
}

/** 언어를 고른 적 있는가(설정에서 'system'을 명시적으로 고른 것도 포함). 저장소 실패 시 true(선택 화면을 띄우지 않는 쪽이 안전). */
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
export function chooseLang(pref: LangPref): void {
  try {
    localStorage.setItem(LANG_KEY, pref)
    const resolved = pref === 'system' ? systemLang() : pref
    document.documentElement.lang = resolved
    if (localStorage.getItem(UNIT_KEY) == null) {
      const lb = resolved === 'en' && isLbRegion(navigator.language)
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
