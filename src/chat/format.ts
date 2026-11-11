import { getLang, type Lang, type MsgKey } from '../i18n'
import { ko as KO } from '../i18n/ko'
import { en as EN } from '../i18n/en'
import { fmtWeight } from '../lib/weight'
import { dateKey } from '../logic/calendar'
import { monthDayLabel } from '../lib/dateFmt'
import type { Fact } from './types'

/**
 * 사실 값 표시(스펙 7.3): 단위·"주째" 같은 꼬리는 사실 종류마다 앱이 정한다(문구는 rdc.u.* 사전). 무게는 사용자 단위(kg/lb)로.
 * 모델 글의 {{f:id}} 토큰과 표·숫자 카드가 모두 이 함수로 그려 같은 숫자가 된다. lang을 주면 그 언어로(저장용 요약 등).
 */
const MINUS = '−'
const num = (v: number) => String(Math.round(v * 10) / 10)
function tl(lang: Lang, key: MsgKey, p: Record<string, string | number>): string {
  const e = lang === 'en' ? (EN[key] ?? KO[key]) : KO[key]
  const tpl = typeof e === 'string' ? e : e.other
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (p[k] != null ? String(p[k]) : m))
}
const RANGE_UNITS = new Set(['g/kg', 'reps', 'sets/wk', 'h', 'wk', 'x/wk'])

export function formatFact(f: Fact, lang: Lang = getLang()): string {
  const v = num(f.value), hi = f.hi === undefined ? undefined : num(f.hi)
  switch (f.kind) {
    case 'kg': return fmtWeight(f.value)
    case 'times': case 'perWeek': case 'reps': case 'sets': case 'setsPerWeek': case 'weeksRun': case 'days':
      return tl(lang, `rdc.u.${f.kind}` as MsgKey, { v })
    case 'date': {
      const d = new Date(f.value), md = monthDayLabel(dateKey(d))
      return d.getFullYear() === new Date().getFullYear() ? md : tl(lang, 'rdc.u.withYear', { y: d.getFullYear(), md })
    }
    case 'grit': return v
    case 'signed': return f.value > 0 ? `+${v}` : f.value < 0 ? `${MINUS}${num(-f.value)}` : '±0'
    case 'pct': return `${v}%`
    case 'gRange': return hi ? `${v}~${hi}g` : `${v}g`
    case 'range': {
      const unit = RANGE_UNITS.has(f.unit ?? '') ? f.unit! : 'reps'
      return tl(lang, `rdc.u.${hi ? 'r' : 'm'}.${unit}` as MsgKey, { lo: v, hi: hi ?? '' })
    }
    case 'tracker': return `${v}${f.unit ?? ''}`
  }
}
