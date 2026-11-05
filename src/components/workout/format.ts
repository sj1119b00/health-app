import { t, tn } from '../../i18n'
import { fmtWeight, kgToDisplay } from '../../lib/weight'

/** 세트 한 줄에 보일 "무게 × 횟수"(드롭이면 "100×3 → 80×3" 체인, 맨몸이면 "맨몸 × 10회"). */
export function setValueText(weighted: boolean, d: { weight: number; reps: number; drops?: { weight: number; reps: number }[] }): string {
  if (d.drops && d.drops.length > 0) {
    return d.drops.map((x) => `${weighted ? `${kgToDisplay(x.weight)}×` : ''}${x.reps}`).join(' → ')
  }
  return weighted ? `${fmtWeight(d.weight)} × ${tn('unit.repsN', d.reps)}` : `${t('common.bodyweight')} × ${tn('unit.repsN', d.reps)}`
}
