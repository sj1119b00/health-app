import { useState } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'
import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel } from '../lib/weight'
import { Sheet } from './rd/ui'
import { SuggestRow, Tag } from './StartSuggestRow'
import '../styles/rd-home.css'

interface Props {
  rows: StartSuggestionRow[]
  // 수락: 선택한 운동만 담은 운동ID→{무게, 목표횟수} 맵. 거절: 빈 적용(onKeep)
  onAccept: (applyById: Record<number, { weight: number; reps?: number }>) => void
  onKeep: () => void
  /** 루틴 이름이 오면 "{루틴} 시작 전에" 제목(없으면 기존 제목) */
  routineName?: string
}

/**
 * 운동 시작 전 점검(AI 없이 기록으로 계산한 증량 추천만) — AI 시트(StartSuggestSheet)와 같은 모양.
 * 기본 전부 해제 — 사용자가 적용할 운동만 고른다. 아무것도 안 골랐으면 큰 버튼 = "운동 시작"(추천 없이 시작과 같다).
 */
export default function StartSuggestModal({ rows, onAccept, onKeep, routineName }: Props) {
  const [values, setValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])),
  )
  // 목표 횟수도 무게처럼 사용자가 고칠 수 있다 — 엔진 제안값이 시작값.
  const [repsValues, setRepsValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.filter((r) => r.targetReps != null).map((r) => [r.exerciseId, r.targetReps!])),
  )
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [why, setWhy] = useState<number | null>(null)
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
    <Sheet onClose={() => { /* 시작 직전 점검 — 아래 두 버튼으로만 나간다 */ }} label={t('rdh.ss.aria')} className="rdh-ss" maxHeight="92%">
      <div className="rdh-ss-head">
        <div className="rdh-ss-titlerow"><h2 className="ell">{routineName ? t('rdh.ss.title', { name: routineName }) : t('suggest.title')}</h2></div>
        <span className="rdh-ss-note">{t('rdh.ss.note')}</span>
      </div>
      <div className="rdh-ss-scroll">
        {/* 행은 전부 증량이다 — 감량은 제안하지 않는다(무게를 내릴지는 사용자가 정한다). */}
        {rows.map((r, i) => (
          <SuggestRow key={r.exerciseId} name={exName(r.name)} on={selected.has(r.exerciseId)} onToggle={() => toggle(r.exerciseId)}
            checkLabel={t('suggest.aria.apply', { name: exName(r.name) })} delay={i * 60}
            tags={<><Tag kind="rec">{t('rdh.ss.tag.rec')}</Tag>{r.lowConfidence && <Tag kind="warn">{t('suggest.lowConfidence')}</Tag>}</>}
            before={fmtWeight(r.baseWeight)}
            after={<>
              <span className="rdh-ss-box"><NumberField decimal ariaLabel={t('suggest.aria.suggestedWeight', { name: exName(r.name) })} value={kgToDisplay(values[r.exerciseId])}
                onChange={(n) => setValues((v) => ({ ...v, [r.exerciseId]: displayToKg(n) }))} /><small>{unitLabel()}</small></span>
              {r.targetReps != null && <span className="rdh-ss-box"><small>{t('suggest.targetLabel')}</small><NumberField ariaLabel={t('suggest.aria.targetReps', { name: exName(r.name) })} value={repsValues[r.exerciseId]}
                onChange={(n) => setRepsValues((v) => ({ ...v, [r.exerciseId]: n }))} /><small>{t('unit.reps')}</small></span>}
            </>}
            reason={r.reason} whyOpen={why === r.exerciseId} onWhy={() => setWhy((w) => (w === r.exerciseId ? null : r.exerciseId))} />
        ))}
      </div>
      <div className="rdh-ss-foot">
        <button type="button" className="rdh-btn-blue big m-press nw" onClick={() => (selected.size ? applySelected() : onKeep())}>
          {selected.size ? t('rdh.ss.apply', { n: selected.size }) : t('workout.start.title')}
        </button>
        <button type="button" className="rdh-btn-ghost nw" onClick={onKeep}>{t('suggest.startWithoutRec')}</button>
      </div>
    </Sheet>
  )
}
