import { useState } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'

interface Props {
  rows: StartSuggestionRow[]
  // 수락: 운동ID→무게(수정 포함) 맵. 거절: null(원래 무게로)
  onAccept: (weightById: Record<number, number>) => void
  onKeep: () => void
}

export default function StartSuggestModal({ rows, onAccept, onKeep }: Props) {
  const [values, setValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])),
  )

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="title-lg" style={{ marginBottom: 12 }}>오늘은 이렇게 해볼까요?</div>
        {rows.map((r) => {
          const dir = r.raised ? { icon: '▲', color: '#16a34a' } : { icon: '▼', color: '#ea580c' }
          return (
            <div className="card" key={r.exerciseId} style={{ marginBottom: 10 }}>
              <div className="row" style={{ alignItems: 'center', gap: 10 }}>
                <span className="title-lg" style={{ fontSize: '1rem' }}>{r.name}</span>
                {r.lowConfidence && <span className="badge warn">참고</span>}
              </div>
              <div className="row" style={{ alignItems: 'center', gap: 10, marginTop: 6 }}>
                <span className="small-muted">{r.baseWeight}kg</span>
                <span style={{ color: dir.color, fontWeight: 700 }}>→ {dir.icon}</span>
                <label className="field" style={{ margin: 0 }}>
                  <NumberField decimal value={values[r.exerciseId]}
                    onChange={(n) => setValues((v) => ({ ...v, [r.exerciseId]: n }))} />
                </label>
              </div>
              <div className="small-muted" style={{ marginTop: 6 }}>💡 {r.reason}</div>
            </div>
          )
        })}
        <div className="spacer" />
        <button className="primary block" onClick={() => onAccept(values)}>이대로 시작</button>
        <div className="spacer" />
        <button className="ghost block" onClick={onKeep}>원래 무게로 시작</button>
      </div>
    </div>
  )
}
