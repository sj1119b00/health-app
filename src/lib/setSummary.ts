import type { SetRecord } from '../types'
import { t, tn } from '../i18n'
import { fmtWeight } from './weight'

/**
 * 접힌 완료 운동의 한 줄 요약(접두 "완료 · " 뒤에 붙일 부분).
 * - 건너뛰지 않은 세트가 모두 같은 무게·횟수이고 건너뛴 세트가 없으면 "100kg · 5회"(맨몸은 "5회").
 * - 값이 다르거나 건너뛴 세트가 섞이면 "N세트"(완료한 세트 수).
 * - 전부 건너뛰면 "건너뜀".
 */
export function summarizeDone(sets: SetRecord[], weighted: boolean): string {
  const done = sets.filter((s) => s.status !== 'skipped')
  if (done.length === 0) return t('set.skipped')
  const uniform = done.length === sets.length && done.every((s) => s.weight === done[0].weight && s.reps === done[0].reps)
  if (uniform) {
    return weighted ? `${fmtWeight(done[0].weight)} · ${tn('unit.repsN', done[0].reps)}` : tn('unit.repsN', done[0].reps)
  }
  return tn('unit.setsN', done.length)
}
