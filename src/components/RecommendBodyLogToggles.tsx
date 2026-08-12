import type { BodyField, Settings } from '../types'
import { DumbbellIcon, ScaleIcon } from './icons'
import { t } from '../i18n'

function fieldLabels(): Record<BodyField, string> {
  return { weight: t('body.weight'), muscle: t('body.muscle'), fat: t('body.fat') }
}
const ALL_FIELDS: BodyField[] = ['weight', 'muscle', 'fat']

interface Props {
  settings: Pick<Settings, 'suggestWeight' | 'bodyLogEnabled' | 'bodyLogFields'>
  /** 바뀐 필드만 부모로. 부모가 settings 단일 소스로 병합·저장한다(다른 필드 덮어쓰기 방지). */
  onPatch: (patch: Partial<Settings>) => void
}

/** 무게 추천 받기 + 운동 시작 시 체성분 입력(항목 선택) 토글. 설정·첫 실행 안내에서 공용. */
export default function RecommendBodyLogToggles({ settings, onPatch }: Props) {
  const suggestOn = settings.suggestWeight !== false // 미정의=켜짐
  const bodyOn = settings.bodyLogEnabled === true
  const fields = settings.bodyLogFields ?? ALL_FIELDS
  const FIELD_LABELS = fieldLabels()

  const toggleField = (f: BodyField) => {
    const next = fields.includes(f) ? fields.filter((x) => x !== f) : [...fields, f]
    if (next.length === 0) return // 최소 1개 유지(0개면 다음 운동에 전부 다시 묻는 모순 방지)
    onPatch({ bodyLogFields: next })
  }

  return (
    <>
      <button className="menurow" aria-pressed={suggestOn} onClick={() => onPatch({ suggestWeight: !suggestOn })}>
        <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><DumbbellIcon /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="mr-label">{t('rec.toggle.title')}</span>
          <span className="mr-sub" style={{ display: 'block' }}>{t('rec.toggle.desc')}</span>
        </span>
        <span className={`switch${suggestOn ? ' on' : ''}`} />
      </button>

      <button className="menurow" aria-pressed={bodyOn} onClick={() => onPatch({ bodyLogEnabled: !bodyOn })}>
        <span className="mr-icon" style={{ background: 'var(--green-bg)', color: 'var(--green-600)' }}><ScaleIcon /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="mr-label">{t('rec.toggle.bodyLogTitle')}</span>
          <span className="mr-sub" style={{ display: 'block' }}>{t('rec.toggle.bodyLogDesc')}</span>
        </span>
        <span className={`switch${bodyOn ? ' on' : ''}`} />
      </button>

      {bodyOn && (
        <div className="chips" style={{ padding: '6px 2px 8px' }}>
          {ALL_FIELDS.map((f) => (
            <button
              key={f}
              type="button"
              className={`chip${fields.includes(f) ? ' on' : ''}`}
              aria-pressed={fields.includes(f)}
              onClick={() => toggleField(f)}
            >
              {FIELD_LABELS[f]}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
