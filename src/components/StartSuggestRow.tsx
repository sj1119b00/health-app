import type { CSSProperties, ReactNode } from 'react'
import { t } from '../i18n'

/**
 * 운동 시작 전 점검 시트의 제안 한 줄(캔버스 App.dc.html sug.rows) — StartSuggestSheet(AI)·StartSuggestModal(기록만) 공용.
 * 체크 · 이름 · 꼬리표 · "이유 ›"(펼침) · 원래 값(취소선) → 바뀔 값. 들어올 때 아래에서 내려앉는다(m-land).
 * 펼친 이유 아래 "적용할게요"(아직 안 고른 행만) = 그 행 체크(목업 04 행 상세).
 */
export interface SuggestRowProps {
  name: string
  tags: ReactNode
  on: boolean
  /** 없으면 체크는 표시만(직접 추가한 운동처럼 항상 담김) */
  onToggle?: () => void
  checkLabel: string
  before?: ReactNode
  after: ReactNode
  /** 아래로 내려가는 제안이면 호박색 */
  down?: boolean
  reason?: string
  whyOpen?: boolean
  onWhy?: () => void
  /** 이유 대신 오른쪽에 둘 것(빼기 버튼 등) */
  side?: ReactNode
  delay?: number
}

export function SuggestRow({ name, tags, on, onToggle, checkLabel, before, after, down, reason, whyOpen, onWhy, side, delay = 0 }: SuggestRowProps) {
  const mark = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: on ? 1 : 0 }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  return (
    <div className={`rdh-ss-row m-land${on ? ' on' : ''}`} style={{ '--d': `${delay}ms` } as CSSProperties}>
      <div className="rdh-ss-row-top">
        {onToggle
          ? <button type="button" role="checkbox" aria-checked={on} aria-label={checkLabel} className={`rdh-ck${on ? ' on' : ''}`} onClick={onToggle}>{mark}</button>
          : <span className={`rdh-ck${on ? ' on' : ''}`} aria-hidden="true">{mark}</span>}
        <span className="rdh-ss-name"><b className="ell">{name}</b>{tags}</span>
        {reason && onWhy ? <button type="button" className="rdh-ss-why nw" aria-expanded={!!whyOpen} onClick={onWhy}>{t('ss.why')} ›</button> : side}
      </div>
      {(before != null || after != null) && <div className="rdh-ss-vals">
        {before != null && <>
          <span className="num nw rdh-ss-was">{before}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </>}
        <span className={`rdh-ss-after${down ? ' down' : ''}`}>{after}</span>
      </div>}
      {whyOpen && reason && <div className="rdh-ss-reason m-in-up">
        <p>{reason}</p>
        {!on && onToggle && <button type="button" className="rdh-ss-why-apply m-press nw" onClick={onToggle}>{t('ss.whyApply')}</button>}
      </div>}
    </div>
  )
}

export function Tag({ kind, children }: { kind: 'rec' | 'ai' | 'warn'; children: ReactNode }) {
  return <span className={`rdh-tag ${kind} nw`}>{children}</span>
}
