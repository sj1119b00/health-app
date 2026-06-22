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
    <div className="sheet-backdrop">
      {/* 초록 강조 박스의 제안 무게를 프레임 수치(18px)대로 키운다. 공유 .stepper input(15px) 덮어쓰기 */}
      <style>{`.stepper.suggest-box input{font-size:18px}`}</style>
      <div className="sheet" style={{ overflowY: 'auto' }}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: 4 }}>오늘은 무게를 조정해볼까요?</div>
        <p className="muted" style={{ margin: '0 0 18px', fontSize: '.81rem', lineHeight: 1.55 }}>
          최근 기록을 보니 아래 운동은 무게를 바꾸면 좋아요. 그대로 둬도 괜찮아요.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 20 }}>
        {rows.map((r) => {
          const pill = r.raised
            ? { icon: '▲', label: '증량 추천', color: 'var(--green-600)', bg: 'var(--green-bg)', border: 'var(--green)' }
            : { icon: '▼', label: '감량 · 참고', color: 'var(--amber)', bg: 'var(--warn-bg)', border: 'var(--amber)' }
          return (
            <div
              key={r.exerciseId}
              style={{
                background: '#fff',
                border: '1px solid var(--border)',
                borderRadius: 15,
                padding: '15px 16px',
              }}
            >
              <div className="row between" style={{ alignItems: 'center', marginBottom: 9 }}>
                <span style={{ fontWeight: 700, fontSize: '.94rem', color: 'var(--ink)' }}>{r.name}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {r.lowConfidence && <span className="badge warn">참고</span>}
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: '.69rem',
                      color: pill.color,
                      background: pill.bg,
                      borderRadius: 7,
                      padding: '4px 9px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {pill.icon} {pill.label}
                  </span>
                </span>
              </div>

              <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span
                  className="num-font"
                  style={{
                    fontWeight: 700,
                    fontSize: '.94rem',
                    color: 'var(--slate-400)',
                    textDecoration: 'line-through',
                  }}
                >
                  {r.baseWeight}kg
                </span>
                <span style={{ fontWeight: 700, color: 'var(--faint)' }}>→</span>
                {/* .stepper로 내부 input의 크롬을 벗기고(아르키보 굵은 숫자), 인라인으로 디자인의
                    초록 강조 박스 모양으로 덮어쓴다. −/+ 버튼은 프레임에 없어 넣지 않는다. */}
                <span
                  className="stepper suggest-box"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'baseline',
                    gap: 1,
                    background: pill.bg,
                    border: `1.5px solid ${pill.border}`,
                    borderRadius: 9,
                    padding: '6px 11px',
                  }}
                >
                  <NumberField
                    decimal
                    ariaLabel={`${r.name} 제안 무게`}
                    value={values[r.exerciseId]}
                    onChange={(n) => setValues((v) => ({ ...v, [r.exerciseId]: n }))}
                  />
                  <span style={{ fontWeight: 600, fontSize: '.69rem', color: 'var(--muted)' }}>kg</span>
                </span>
              </div>
              {/* 제안 이유: 좁은 화면에서 어색하게 끼지 않도록 무게 줄 아래 한 줄로 */}
              <div style={{ fontWeight: 500, fontSize: '.72rem', color: 'var(--muted)', marginTop: 8, lineHeight: 1.5 }}>
                {r.reason}
              </div>
            </div>
          )
        })}
        </div>

        <button className="primary block" onClick={() => onAccept(values)}>
          이대로 시작
        </button>
        <button
          className="ghost block"
          style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }}
          onClick={onKeep}
        >
          원래 무게로 시작
        </button>
      </div>
    </div>
  )
}
