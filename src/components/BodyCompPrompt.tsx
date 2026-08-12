import { useState } from 'react'
import type { BodyField } from '../types'
import NumberField from './NumberField'
import { t } from '../i18n'
import { kgToDisplay, displayToKg, unitLabel } from '../lib/weight'

export interface BodyCompInput { weightKg?: number; skeletalMuscleKg?: number; bodyFatPct?: number }

function fieldMeta(): Record<BodyField, { label: string; unit: string; key: keyof BodyCompInput }> {
  return {
    weight: { label: t('body.weight'), unit: unitLabel(), key: 'weightKg' },
    muscle: { label: t('body.muscle'), unit: unitLabel(), key: 'skeletalMuscleKg' },
    fat: { label: t('body.fat'), unit: '%', key: 'bodyFatPct' },
  }
}
const ALL: BodyField[] = ['weight', 'muscle', 'fat']

interface Props {
  fields: BodyField[]
  /** 입력한 항목만(>0) 담아 전달. 아무것도 안 적었으면 onSkip이 호출된다. */
  onSave: (m: BodyCompInput) => void
  onSkip: () => void
}

/** 운동 시작 시 한 번 뜨는 체성분 입력 시트. 선택 항목만, 부분 입력·건너뛰기 자유. */
export default function BodyCompPrompt({ fields, onSave, onSkip }: Props) {
  const list = fields.length > 0 ? fields : ALL
  const [vals, setVals] = useState<Record<string, number>>({})
  const FIELD_META = fieldMeta()

  const save = () => {
    const m: BodyCompInput = {}
    for (const f of list) {
      const v = vals[f]
      if (v != null && v > 0) m[FIELD_META[f].key] = v
    }
    if (Object.keys(m).length === 0) { onSkip(); return } // 빈 저장은 건너뛰기로 취급
    onSave(m)
  }

  return (
    <div className="sheet-backdrop" onClick={onSkip}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: 4 }}>{t('body.prompt.title')}</div>
        <p className="muted" style={{ margin: '0 0 16px', fontSize: '.81rem', lineHeight: 1.55 }}>
          {t('body.prompt.desc')}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
          {list.map((f) => {
            const isPct = f === 'fat'
            return (
              <label key={f} className="field">{FIELD_META[f].label}({FIELD_META[f].unit})
                <NumberField decimal value={isPct ? (vals[f] ?? 0) : kgToDisplay(vals[f] ?? 0)}
                  onChange={(n) => setVals((p) => ({ ...p, [f]: isPct ? n : displayToKg(n) }))}
                  ariaLabel={FIELD_META[f].label} />
              </label>
            )
          })}
        </div>
        <button className="dark block" onClick={save}>{t('common.save')}</button>
        <button className="ghost block" style={{ marginTop: 2 }} onClick={onSkip}>{t('rest.skip')}</button>
      </div>
    </div>
  )
}
