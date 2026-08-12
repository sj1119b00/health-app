// 무게 단위(kg/lb) 표시 계층. 저장은 언제나 kg 캐논 — 여기서는 "보여줄 때"와
// "입력받을 때"만 변환한다. 단위 변경은 저장 후 새로고침이라 캐시 없이 매번 읽는다.
export type WeightUnit = 'kg' | 'lb'

const UNIT_KEY = 'health:unit'
const KG_PER_LB = 0.45359237 // 국제 정의값

export function getUnit(): WeightUnit {
  try { return localStorage.getItem(UNIT_KEY) === 'lb' ? 'lb' : 'kg' } catch { return 'kg' }
}

export function saveUnit(u: WeightUnit): void {
  try { localStorage.setItem(UNIT_KEY, u) } catch { /* 무시 */ }
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round2 = (n: number) => Math.round(n * 100) / 100

/** kg 값 → 현재 단위의 표시 숫자. lb는 1자리, kg는 2자리(1.25 스텝 보존) 반올림. */
export function kgToDisplay(kg: number): number {
  return getUnit() === 'lb' ? round1(kg / KG_PER_LB) : round2(kg)
}

/** 현재 단위의 입력 숫자 → 저장용 kg. 반올림 없이 정확 변환(표시 반올림이 왕복을 보장). */
export function displayToKg(v: number): number {
  return getUnit() === 'lb' ? v * KG_PER_LB : v
}

/** "60kg" / "132.3lb" — 목록·요약 등 문자열 표시용(공백 없이 붙임, 기존 표기 관례). */
export function fmtWeight(kg: number): string {
  return `${kgToDisplay(kg)}${getUnit()}`
}

/** 입력칸 뒤에 붙는 단위 라벨. */
export function unitLabel(): WeightUnit {
  return getUnit()
}

/** 운동별 kg 증량폭 → 현재 단위의 자연스러운 스텝. */
export function stepInDisplay(incrementKg: number): number {
  if (getUnit() === 'kg') return incrementKg
  if (incrementKg === 1.25) return 2.5
  if (incrementKg === 2.5) return 5
  if (incrementKg === 5) return 10
  return Math.max(2.5, Math.round(incrementKg / KG_PER_LB / 2.5) * 2.5)
}
