/**
 * 일반 기준표(스펙 7.2a): 기록에서 나오지 않는 숫자(단백질 g/kg, 권장 반복·세트·회복)도 모델이 지어내지 않게 앱이 갖고 있다.
 * 값은 운동과학 조사(docs/research/2026-06-11-strength-science-formulas.md, 메모리 strength-science-research)의 검증 상수에서만.
 * 단백질은 그 조사에 없어 1차 출처(Morton 2018 메타분석)를 확인해 더했다(내 판단, 스펙 문서에 기록).
 * 쓰인 블록 아래에는 "일반 기준 · 출처" 줄이 자동으로 붙는다.
 */
export interface Knowledge { lo: number; hi?: number; unit: 'g/kg' | 'reps' | 'sets/wk' | 'h' | 'wk' | 'x/wk'; src: string }

export const KNOWLEDGE: Record<string, Knowledge> = {
  'k:protein.gPerKg': { lo: 1.6, hi: 2.2, unit: 'g/kg', src: 'Morton 2018, BJSM meta-analysis' },
  'k:reps.strength': { lo: 1, hi: 5, unit: 'reps', src: 'ACSM 2026 position stand' },
  'k:reps.hypertrophy': { lo: 6, hi: 12, unit: 'reps', src: 'ACSM 2026 position stand' },
  'k:reps.endurance': { lo: 12, unit: 'reps', src: 'ACSM 2026 position stand' },
  'k:sets.perMuscleWeek': { lo: 10, unit: 'sets/wk', src: 'ACSM 2026 · Schoenfeld 2021' },
  'k:freq.perMuscleWeek': { lo: 2, unit: 'x/wk', src: 'ACSM 2026 position stand' },
  'k:recovery.hours': { lo: 24, hi: 36, unit: 'h', src: 'MacDougall 1995 · Phillips 1999' },
  'k:detrain.weeks': { lo: 3, unit: 'wk', src: 'Bosquet 2013 meta-analysis' },
}

const round5 = (g: number) => Math.round(g / 5) * 5
/** 체중 × 1.6~2.2g/kg, 5g 단위 */
export function proteinRange(weightKg: number): { lo: number; hi: number } {
  const k = KNOWLEDGE['k:protein.gPerKg']
  return { lo: round5(weightKg * k.lo), hi: round5(weightKg * k.hi!) }
}
/** 하루 범위를 끼니 수로 나눔(5g 단위) */
export function mealRange(day: { lo: number; hi: number }, meals: number): { lo: number; hi: number } {
  return { lo: round5(day.lo / meals), hi: round5(day.hi / meals) }
}
