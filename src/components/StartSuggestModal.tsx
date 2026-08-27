import { useState } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'
import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel } from '../lib/weight'

interface Props {
  rows: StartSuggestionRow[]
  // 수락: 선택한 운동만 담은 운동ID→{무게, 목표횟수} 맵. 거절: 빈 적용(onKeep)
  onAccept: (applyById: Record<number, { weight: number; reps?: number }>) => void
  onKeep: () => void
}

export default function StartSuggestModal({ rows, onAccept, onKeep }: Props) {
  const [values, setValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])),
  )
  // 목표 횟수도 무게처럼 사용자가 고칠 수 있다 — 엔진 제안값이 시작값.
  const [repsValues, setRepsValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.filter((r) => r.targetReps != null).map((r) => [r.exerciseId, r.targetReps!])),
  )
  // 기본 전부 해제 — 사용자가 적용할 운동만 고른다.
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const toggle = (id: number) =>
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  function applySelected() {
    const picked: Record<number, { weight: number; reps?: number }> = {}
    for (const id of selected) {
      // 비운 칸(0)은 "목표 횟수는 그대로" — 0회로 시작하지 않는다.
      picked[id] = { weight: values[id], reps: repsValues[id] > 0 ? repsValues[id] : undefined }
    }
    onAccept(picked)
  }

  return (
    <div className="sheet-backdrop">
      <style>{`.stepper.suggest-box input{font-size:18px}`}</style>
      <div className="sheet" style={{ overflowY: 'auto' }}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: 4 }}>{t('suggest.title')}</div>
        <p className="muted" style={{ margin: '0 0 18px', fontSize: '.81rem', lineHeight: 1.55 }}>
          {t('suggest.desc')}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 20 }}>
        {/* 행은 전부 증량이다 — 감량은 제안하지 않는다(무게를 내릴지는 사용자가 정한다). */}
        {rows.map((r) => {
          const pill = { icon: '▲', label: t('suggest.increaseLabel'), color: 'var(--green-600)', bg: 'var(--green-bg)', border: 'var(--green)' }
          const isSel = selected.has(r.exerciseId)
          return (
            <div key={r.exerciseId}
              style={{
                background: '#fff',
                border: `1px solid ${isSel ? pill.border : 'var(--border)'}`,
                borderRadius: 15, padding: '15px 16px',
              }}>
              <div className="row between" style={{ alignItems: 'center', marginBottom: 9 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <button type="button" role="checkbox" aria-checked={isSel} aria-label={t('suggest.aria.apply', { name: exName(r.name) })}
                    onClick={() => toggle(r.exerciseId)}
                    style={{
                      width: 22, height: 22, flex: '0 0 auto', minHeight: 0, borderRadius: '50%', padding: 0, cursor: 'pointer',
                      border: `1.5px solid ${isSel ? pill.border : 'var(--border)'}`,
                      background: isSel ? pill.border : '#fff', color: '#fff', fontWeight: 800, fontSize: 13, lineHeight: 1,
                    }}>{isSel ? '✓' : ''}</button>
                  <span style={{ fontWeight: 700, fontSize: '.94rem', color: 'var(--ink)' }}>{exName(r.name)}</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {r.lowConfidence && <span className="badge warn">{t('suggest.lowConfidence')}</span>}
                  <span style={{ fontWeight: 600, fontSize: '.69rem', color: pill.color, background: pill.bg, borderRadius: 7, padding: '4px 9px', whiteSpace: 'nowrap' }}>
                    {pill.icon} {pill.label}
                  </span>
                </span>
              </div>

              <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="num-font" style={{ fontWeight: 700, fontSize: '.94rem', color: 'var(--slate-400)', textDecoration: 'line-through' }}>{fmtWeight(r.baseWeight)}</span>
                <span style={{ fontWeight: 700, color: 'var(--faint)' }}>→</span>
                <span className="stepper suggest-box"
                  style={{ display: 'inline-flex', alignItems: 'baseline', gap: 1, background: pill.bg, border: `1.5px solid ${pill.border}`, borderRadius: 9, padding: '6px 11px' }}>
                  <NumberField decimal ariaLabel={t('suggest.aria.suggestedWeight', { name: exName(r.name) })} value={kgToDisplay(values[r.exerciseId])}
                    onChange={(n) => setValues((v) => ({ ...v, [r.exerciseId]: displayToKg(n) }))} />
                  <span style={{ fontWeight: 600, fontSize: '.69rem', color: 'var(--muted)' }}>{unitLabel()}</span>
                </span>
                {r.targetReps != null && (
                  <>
                    <span aria-hidden style={{ fontWeight: 700, color: 'var(--faint)' }}>·</span>
                    <span className="stepper suggest-box"
                      style={{ display: 'inline-flex', alignItems: 'baseline', gap: 1, background: 'var(--surface-50)', border: '1.5px solid var(--border)', borderRadius: 9, padding: '6px 11px' }}>
                      <span style={{ fontWeight: 600, fontSize: '.69rem', color: 'var(--muted)' }}>{t('suggest.targetLabel')}</span>
                      <NumberField ariaLabel={t('suggest.aria.targetReps', { name: exName(r.name) })} value={repsValues[r.exerciseId]}
                        onChange={(n) => setRepsValues((v) => ({ ...v, [r.exerciseId]: n }))} />
                      <span style={{ fontWeight: 600, fontSize: '.69rem', color: 'var(--muted)' }}>{t('unit.reps')}</span>
                    </span>
                  </>
                )}
              </div>
              <div style={{ fontWeight: 500, fontSize: '.72rem', color: 'var(--muted)', marginTop: 8, lineHeight: 1.5 }}>{r.reason}</div>
            </div>
          )
        })}
        </div>

        <button className="primary block" disabled={selected.size === 0} onClick={applySelected}>
          {t('suggest.applySelected')}
        </button>
        <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }} onClick={onKeep}>
          {t('suggest.startWithoutRec')}
        </button>
      </div>
    </div>
  )
}
