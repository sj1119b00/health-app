import type { BodyField } from '../types'
import { t } from '../i18n'

// 운동 시작 시 체성분 입력 항목 — 첫 실행 안내(RecommendBodyLogToggles)와 나 탭이 같이 쓴다.
export function fieldLabels(): Record<BodyField, string> {
  return { weight: t('body.weight'), muscle: t('body.muscle'), fat: t('body.fat') }
}
export const ALL_FIELDS: BodyField[] = ['weight', 'muscle', 'fat']

/** 항목 하나를 켜고 끈 결과. 최소 1개 유지(0개면 다음 운동에 전부 다시 묻는 모순 방지) — 0개가 되면 null. */
export function toggledBodyFields(fields: BodyField[], f: BodyField): BodyField[] | null {
  const next = fields.includes(f) ? fields.filter((x) => x !== f) : [...fields, f]
  return next.length === 0 ? null : next
}
