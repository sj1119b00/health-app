import { useState } from 'react'
import type { BodyField } from '../types'
import NumberField from './NumberField'

export interface BodyCompInput { weightKg?: number; skeletalMuscleKg?: number; bodyFatPct?: number }

const FIELD_META: Record<BodyField, { label: string; unit: string; key: keyof BodyCompInput }> = {
  weight: { label: '몸무게', unit: 'kg', key: 'weightKg' },
  muscle: { label: '골격근량', unit: 'kg', key: 'skeletalMuscleKg' },
  fat: { label: '체지방', unit: '%', key: 'bodyFatPct' },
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
        <div className="title-lg" style={{ marginBottom: 4 }}>오늘 체성분 기록</div>
        <p className="muted" style={{ margin: '0 0 16px', fontSize: '.81rem', lineHeight: 1.55 }}>
          입력할 항목만 적고 저장하세요. 건너뛰어도 괜찮아요.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
          {list.map((f) => (
            <label key={f} className="field">{FIELD_META[f].label}({FIELD_META[f].unit})
              <NumberField decimal value={vals[f] ?? 0} onChange={(n) => setVals((p) => ({ ...p, [f]: n }))} ariaLabel={FIELD_META[f].label} />
            </label>
          ))}
        </div>
        <button className="dark block" onClick={save}>저장</button>
        <button className="ghost block" style={{ marginTop: 2 }} onClick={onSkip}>건너뛰기</button>
      </div>
    </div>
  )
}
