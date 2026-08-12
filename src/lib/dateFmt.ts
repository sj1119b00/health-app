import { getLang } from '../i18n'

// 언어 인지 날짜 표기. dateKey는 'YYYY-MM-DD'(historyView·calendar 공통 형식).
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토']
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MON_EN_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function dowLabel(dayIndex: number): string {
  return (getLang() === 'en' ? DOW_EN : DOW_KO)[dayIndex]
}
export function monthDayLabel(dateKey: string): string {
  const m = +dateKey.slice(5, 7), d = +dateKey.slice(8, 10)
  return getLang() === 'en' ? `${MON_EN[m - 1]} ${d}` : `${m}월 ${d}일`
}
export function shortMonthDay(dateKey: string): string {
  return `${+dateKey.slice(5, 7)}/${+dateKey.slice(8, 10)}`
}
export function monthTitle(year: number, month0: number): string {
  return getLang() === 'en' ? `${MON_EN_FULL[month0]} ${year}` : `${year}년 ${month0 + 1}월`
}
