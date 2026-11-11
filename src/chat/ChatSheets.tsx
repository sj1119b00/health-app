import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { equipLabel } from '../i18n/labels'
import { fmtWeight } from '../lib/weight'
import { Sheet } from '../components/rd/ui'
import { WidgetCard } from '../home/WidgetCard'
import type { HomeData } from '../home/widgets'
import type { EndSummary } from './session'
import type { Exercise, Routine } from '../types'
import type { AIMemoryItem, WidgetB } from './types'
import type { MsgKey } from '../i18n'

/** 채팅 안의 다른 화면 버튼은 채팅 위 시트로 연다(대화는 살아 있다, 스펙 8장 5a) — 루틴 보기 */
export function RoutineSheet({ routine, exercises, closing, onClose }: { routine: Routine; exercises: Exercise[]; closing: boolean; onClose: () => void }) {
  const ex = (id: number) => exercises.find((e) => e.id === id)
  return (
    <Sheet closing={closing} onClose={onClose} label={routine.name}>
      <h2 className="rdh-sheet-title">{routine.name}</h2>
      {routine.exercises.map((e) => {
        const meta = ex(e.exerciseId)
        const load = e.targetWeight === 0 && meta?.equipment === 'bodyweight' ? equipLabel('bodyweight') : fmtWeight(e.targetWeight)
        return (
          <div key={e.exerciseId} className="rdc-know-row">
            <span className="ell">{exName(meta?.name ?? '')}</span>
            <b className="num">{e.targetSets}×{e.targetReps} · {load}</b>
          </div>
        )
      })}
      <button type="button" className="rdh-btn-ghost nw" onClick={onClose}>{t('common.close')}</button>
    </Sheet>
  )
}

/** 위젯 크게 보기(홈 카드 상세 대신 채팅 위 시트) */
export function WidgetSheet({ b, data, closing, onClose }: { b: WidgetB; data: HomeData; closing: boolean; onClose: () => void }) {
  return (
    <Sheet closing={closing} onClose={onClose} label={t('rdc.widget.open')}>
      <WidgetCard item={{ type: b.type, size: 'l', ...(b.exerciseId !== undefined ? { exerciseId: b.exerciseId } : {}) }} data={data} />
      <button type="button" className="rdh-btn-ghost nw" onClick={onClose}>{t('common.close')}</button>
    </Sheet>
  )
}

/** 끝 시트(스펙 9.1): 오늘 요약 · 새로 기억한 것([지우기]) · [새 상담][홈으로] */
export function EndSheet({ sum, closing, onForget, onNew, onHome }: { sum: EndSummary; closing: boolean; onForget: (m: AIMemoryItem) => void; onNew: () => void; onHome: () => void }) {
  return (
    <Sheet closing={closing} onClose={onHome} label={t('rdc.end.title')}>
      <div className="rdc-end-h">
        <span className="rdc-end-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}><b>{t('rdc.end.title')}</b><span>{t('rdc.end.sub')}</span></span>
      </div>
      <div className="rdc-end-box">
        <b>{t('rdc.end.summary')}</b>
        {sum.lines.length ? sum.lines.map((l, i) => <span key={i} className="rdc-li">{l}</span>) : <span className="rdc-note">{t('rdc.end.noSummary')}</span>}
      </div>
      {sum.newMemory.map((m) => (
        <div key={m.uid} className="rdc-end-mem">
          <span><small>{t('rdc.end.newMem', { kind: t(`rdc.mk.${m.kind}` as MsgKey) })}</small><b>{m.text}</b></span>
          <button type="button" className="rdc-del m-press" aria-label={t('rdc.mem.delAria', { kind: t(`rdc.mk.${m.kind}` as MsgKey), text: m.text })} onClick={() => onForget(m)}>{t('rdc.mem.del')}</button>
        </div>
      ))}
      <div className="rdc-end-btns">
        <button type="button" className="rdc-btn m-press" onClick={onNew}>{t('rdc.end.new')}</button>
        <button type="button" className="rdc-btn navy m-press" onClick={onHome}>{t('rdc.end.home')}</button>
      </div>
    </Sheet>
  )
}
