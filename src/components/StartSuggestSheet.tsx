import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'
import { t, tn } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel } from '../lib/weight'
import * as native from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { reviewPreWorkout, type PreWorkoutContext, type TrainerChange } from '../ai/preWorkout'
import { getCoachAccessRevision } from '../ai/storage'
import { staggerDelay } from '../lib/motion'
import ExercisePicker from './ExercisePicker'
import { clearAIError, recordAIError } from '../ai/lastError'
import type { Equipment, Exercise, Muscle } from '../types'
import { LineChart } from '../home/charts'
import { muscleLabel } from '../i18n/labels'
import '../home/home-widgets.css'

/**
 * 운동 시작 추천 시트(AI 연동). 목업 docs/design/ai/04-start-suggest.html.
 * - 열리는 즉시 기본 추천(v2 엔진 행)을 보여 주고, AI는 뒤에서 점검한다 — 기다리지 않고 시작할 수 있다.
 * - AI가 도착하면 올리기/새 운동 탭이 붙는다. 이미 체크한 건 유지. 같은 운동은 엔진 값이 우선(엔진 단일 권위).
 * - 행 겉면은 숫자·칩까지, AI 이유는 "이유 ›" 상세에만.
 * - AI 실패는 한 줄 안내만(시작 직전이라 재시도 버튼 없음).
 * - 목록 끝 "직접 추가": 운동 검색(도감 + 새 운동 만들기)으로 고른 운동을 같이 담는다. 추천이 아니라서 "추천 없이 시작"에도 들어간다.
 */
export interface SheetResult { engine: Record<number, { weight: number; reps?: number }>; ai: TrainerChange[]; aiSelected: Set<number>; added: Exercise[] }
// changes = 보여줄 것(엔진과 겹치는 수정 제외), original = 적용 승인에 쓰는 원래 배열(Hermes authorizeTrainerApply가 이 배열에 묶여 있다)
type AIState = { kind: 'pending' } | { kind: 'failed' } | { kind: 'none' } | { kind: 'changes'; changes: TrainerChange[]; original: TrainerChange[] }

export default function StartSuggestSheet({ rows, context, provider = native, exerciseName, catalog, onCreateExercise, onApply, onKeep, onNothing }: {
  rows: StartSuggestionRow[]
  context: PreWorkoutContext
  provider?: Provider
  exerciseName: (id: number) => string
  /** 직접 추가 검색용 전체 운동 목록 */
  catalog: Exercise[]
  /** 검색에 없는 운동을 새로 만든다(운동 화면의 직접 추가와 같은 저장) */
  onCreateExercise: (draft: { name: string; muscle: Muscle; equipment: Equipment }) => Promise<Exercise>
  onApply: (r: SheetResult) => Promise<void>
  onKeep: (added: Exercise[]) => void
  /** 기본 추천도 없고 AI도 바꿀 게 없을 때 — 시트 없이 바로 시작 */
  onNothing: () => void
}) {
  const [ai, setAI] = useState<AIState>({ kind: 'pending' })
  const [tab, setTab] = useState<'up' | 'new'>('up')
  const [swapped, setSwapped] = useState(false) // 탭이 한 번이라도 바뀌면 기본 추천 행도 교체 모션을 받는다
  const [weights, setWeights] = useState<Record<number, number>>(() => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])))
  const [reps, setReps] = useState<Record<number, number>>(() => Object.fromEntries(rows.filter((r) => r.targetReps != null).map((r) => [r.exerciseId, r.targetReps!])))
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  // 이유 상세(목업 04 "행 상세"): 숫자 줄 + 최근 무게 추이 + 이유 + "적용할게요"
  const [why, setWhy] = useState<{ title: string; name: string; text: string; ai: boolean; key: string; exerciseId: number; nums: ReactNode } | null>(null)
  const [error, setError] = useState(false)
  const [added, setAdded] = useState<Exercise[]>([])
  const [picking, setPicking] = useState(false)
  const done = useRef(false)
  const addedRef = useRef(added) // AI 결과 콜백(마운트 때 클로저)에서 지금 담긴 직접 추가를 본다
  useEffect(() => { addedRef.current = added }, [added])

  useEffect(() => {
    const abort = new AbortController(), revision = getCoachAccessRevision()
    const revoke = () => { if (getCoachAccessRevision() !== revision) abort.abort() }
    window.addEventListener('gritset-coach', revoke)
    void reviewPreWorkout(context, provider, { signal: abort.signal }).then((r) => {
      if (abort.signal.aborted || done.current) return
      clearAIError()
      if (r.kind === 'changes') {
        // 엔진 행과 같은 운동의 AI 수정은 엔진 값이 이긴다
        const changes = r.changes.filter((c) => !(c.type === 'update' && rows.some((row) => row.exerciseId === c.exerciseId)))
        if (!changes.length && !rows.length && !addedRef.current.length) { done.current = true; onNothing(); return }
        setAI(changes.length ? { kind: 'changes', changes, original: r.changes } : { kind: 'none' })
        if (changes.some((c) => c.type === 'add') && !changes.some((c) => c.type === 'update') && !rows.length) { setTab('new'); setSwapped(true) }
      } else if (!rows.length && !addedRef.current.length) { done.current = true; onNothing() }
      else setAI({ kind: 'none' })
    }).catch((e) => { if (!abort.signal.aborted && !done.current) { recordAIError('start', e); setAI({ kind: 'failed' }) } })
    return () => { abort.abort(); window.removeEventListener('gritset-coach', revoke) }
    // 이 시트는 루틴 하나를 고른 순간의 점검이다 — 렌더마다 다시 요청하지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changes = ai.kind === 'changes' ? ai.changes : []
  const upAI = changes.filter((c) => c.type === 'update'), addAI = changes.filter((c) => c.type === 'add')
  const hasTabs = addAI.length > 0
  const toggle = (k: string) => setPicked((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })

  async function apply() {
    if (done.current) return
    const engine: SheetResult['engine'] = {}
    for (const r of rows) if (picked.has(`e${r.exerciseId}`)) engine[r.exerciseId] = { weight: weights[r.exerciseId], reps: reps[r.exerciseId] > 0 ? reps[r.exerciseId] : undefined }
    const aiSelected = new Set(changes.filter((c) => picked.has(`a${c.exerciseId}`)).map((c) => c.exerciseId))
    try { done.current = true; await onApply({ engine, ai: ai.kind === 'changes' ? ai.original : [], aiSelected, added }) }
    catch { done.current = false; setError(true) }
  }
  function keep() { if (done.current) return; done.current = true; onKeep(added) }

  const check = (on: boolean, blue?: boolean) => <span className={`ss-ck${on ? ' on' : ''}${blue ? ' blue' : ''}`} aria-hidden="true">{on ? '✓' : ''}</span>
  const whyBtn = (title: string, name: string, text: string, fromAI: boolean, key: string, exerciseId: number, nums: ReactNode) => <button type="button" className="ss-why" onClick={(e) => { e.stopPropagation(); setWhy({ title, name, text, ai: fromAI, key, exerciseId, nums }) }}>{t('ss.why')} ›</button>
  // 최근 기록의 운동별 최고 무게(오래된 → 최근) — 이유 상세의 작은 추이 그래프
  const series = (exerciseId: number): number[] => (context.recentSessions as { date: string; entries: { exerciseId: number; sets: { weight: number }[] }[] }[] ?? [])
    .map((s) => ({ d: s.date, w: Math.max(0, ...(s.entries.find((e) => e.exerciseId === exerciseId)?.sets.map((x) => x.weight) ?? [])) }))
    .filter((x) => x.w > 0).sort((a, b) => a.d.localeCompare(b.d)).map((x) => x.w)
  // AI가 바꾸는 운동의 원래 목표(목업: ~~77.5kg~~ → 80kg)
  const beforeOf = (exerciseId: number) => { const e = context.entries.find((x) => x.exerciseId === exerciseId); return e ? { weight: e.drafts?.[0]?.weight ?? e.targetWeight, reps: e.drafts?.[0]?.reps ?? e.targetReps } : null }
  const exOf = (id: number) => catalog.find((e) => e.id === id)

  const engineRow = (r: StartSuggestionRow, i: number) => {
    const k = `e${r.exerciseId}`, on = picked.has(k)
    return (
      <div key={k} className={`ss-row${on ? ' sel' : ''}${swapped ? ' arrive' : ''}`} style={{ animationDelay: `${staggerDelay(i)}ms` }}>
        <div className="ss-top">
          <button type="button" role="checkbox" aria-checked={on} aria-label={t('suggest.aria.apply', { name: exName(r.name) })} className="ss-ckbtn" onClick={() => toggle(k)}>{check(on)}</button>
          <span className="ss-name">{exName(r.name)}</span>
          {r.lowConfidence && <span className="badge warn">{t('suggest.lowConfidence')}</span>}
          <span className="ss-pill up">▲ {t('suggest.increaseLabel')}</span>
        </div>
        <div className="ss-nums">
          <span className="ss-was">{fmtWeight(r.baseWeight)}</span><span className="ss-arrow">→</span>
          <span className="stepper suggest-box ss-box up"><NumberField decimal ariaLabel={t('suggest.aria.suggestedWeight', { name: exName(r.name) })} value={kgToDisplay(weights[r.exerciseId])} onChange={(n) => setWeights((v) => ({ ...v, [r.exerciseId]: displayToKg(n) }))} /><small>{unitLabel()}</small></span>
          {r.targetReps != null && <span className="stepper suggest-box ss-box"><small>{t('suggest.targetLabel')}</small><NumberField ariaLabel={t('suggest.aria.targetReps', { name: exName(r.name) })} value={reps[r.exerciseId]} onChange={(n) => setReps((v) => ({ ...v, [r.exerciseId]: n }))} /><small>{t('unit.reps')}</small></span>}
          {whyBtn(t('ss.whyTitle.up'), exName(r.name), `${r.reason} ${t('ss.engineNote')}`, false, k, r.exerciseId, <><span className="ss-was">{fmtWeight(r.baseWeight)}</span><span className="ss-arrow">→</span><b className="ss-new">{fmtWeight(weights[r.exerciseId])}</b>{r.targetReps != null && <span className="ss-chip">{t('suggest.targetLabel')} {reps[r.exerciseId]}{t('unit.reps')}</span>}</>)}
        </div>
      </div>
    )
  }
  const aiRow = (c: TrainerChange, i: number) => {
    const k = `a${c.exerciseId}`, on = picked.has(k), isNew = c.type === 'add', name = exerciseName(c.exerciseId)
    return (
      <div key={k} className={`ss-row arrive${on ? ' sel blue' : ''}`} style={{ animationDelay: `${staggerDelay(i)}ms` }}>
        <div className="ss-top">
          <button type="button" role="checkbox" aria-checked={on} aria-label={name} className="ss-ckbtn" onClick={() => toggle(k)}>{check(on, isNew)}</button>
          <span className="ss-name">{name}</span>
          <span className="ai-tag">AI</span>
          <span className={`ss-pill ${isNew ? 'new' : 'edit'}`}>{t(isNew ? 'ss.pill.new' : 'ss.pill.change')}</span>
        </div>
        {(() => {
          const before = isNew ? null : beforeOf(c.exerciseId), ex = exOf(c.exerciseId), tg = c.targets[0]
          // 수정: 원래 값 → 새 값(목업 04 올리기 탭). 새 운동: 부위 칩 + 세트×횟수(무게가 있으면 함께)
          const nums = isNew
            ? <>{ex && <span className="ss-chip">{muscleLabel(ex.muscle)}</span>}<span className="ss-chip">{tn('addAsk.setsReps', c.targets.length, { reps: tg.reps })}{tg.weight > 0 ? ` · ${fmtWeight(tg.weight)}` : ''}</span></>
            : <>{before && before.weight !== tg.weight && <><span className="ss-was">{fmtWeight(before.weight)}</span><span className="ss-arrow">→</span></>}<b className="ss-new">{fmtWeight(tg.weight)}</b><span className="ss-chip">{t('suggest.targetLabel')} {tg.reps}{t('unit.reps')}{c.targets.length > 1 ? ` · ${tn('unit.setsN', c.targets.length)}` : ''}</span></>
          return <div className="ss-nums">{nums}{whyBtn(t(isNew ? 'ss.whyTitle.new' : 'ss.whyTitle.up'), name, c.reason, true, k, c.exerciseId, nums)}</div>
        })()}
      </div>
    )
  }
  const mineRow = (ex: Exercise, i: number) => (
    <div key={`m${ex.id}`} className="ss-row sel blue arrive" style={{ animationDelay: `${staggerDelay(i)}ms` }}>
      <div className="ss-top">
        {check(true, true)}
        <span className="ss-name">{exName(ex.name)}</span>
        <span className="ss-pill new">{t('ss.pill.mine')}</span>
        <button type="button" className="ss-x" aria-label={t('ss.removeMine', { name: exName(ex.name) })} onClick={() => setAdded((a) => a.filter((x) => x.id !== ex.id))}>✕</button>
      </div>
    </div>
  )
  const addOwn = <button type="button" className="ss-add" onClick={() => setPicking(true)}><span aria-hidden="true">＋</span> {t('ss.addOwn')}</button>
  const exclude = new Set<number>([...context.entries.map((e) => e.exerciseId), ...addAI.map((c) => c.exerciseId), ...added.map((x) => x.id!)])
  const count = picked.size + added.length

  return (
    <div className="sheet-backdrop">
      <div className="sheet ss-sheet" role="dialog" aria-modal="true" aria-label={t('ss.title.ai')}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: 4 }}>{t('ss.title.ai')}</div>
        <p className="muted" style={{ margin: '0 0 12px', fontSize: '.81rem', lineHeight: 1.55 }}>{t('ss.desc')}</p>
        {ai.kind === 'pending' && <div className="ss-status thinking" role="status"><span className="ss-dots"><i /><i /><i /></span>{t('ss.thinking')}</div>}
        {ai.kind === 'failed' && <div className="ss-status failed" role="status">{t('ss.failed')}</div>}
        {error && <p className="ss-error" role="alert">{t('ss.applyFailed')}</p>}
        {hasTabs && (
          <div className="ss-tabs" role="tablist">
            <span className={`ss-ind${tab === 'new' ? ' new' : ''}`} aria-hidden="true" />
            <button role="tab" aria-selected={tab === 'up'} className={tab === 'up' ? 'on' : ''} onClick={() => { setTab('up'); setSwapped(true) }}>{t('ss.tab.up')} <span className="n">{rows.length + upAI.length}</span></button>
            <button role="tab" aria-selected={tab === 'new'} className={tab === 'new' ? 'on' : ''} onClick={() => { setTab('new'); setSwapped(true) }}>{t('ss.tab.new')} <span className="n">{addAI.length}</span></button>
          </div>
        )}
        <div className="ss-scroll">
          {(!hasTabs || tab === 'up') && <>{rows.map(engineRow)}{upAI.map((c, i) => aiRow(c, rows.length + i))}</>}
          {hasTabs && tab === 'new' && addAI.map(aiRow)}
          {(!hasTabs || tab === 'new') && <>{added.map(mineRow)}{addOwn}</>}
        </div>
        <div className="ss-foot">
          <button className="primary block" disabled={count === 0} onClick={() => void apply()}>{t('ss.apply', { n: count })}</button>
          <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }} onClick={keep}>{t('suggest.startWithoutRec')}</button>
        </div>
      </div>
      {picking && <ExercisePicker title={t('ss.addTitle')} catalog={catalog} excludeIds={exclude}
        onPick={(ex) => { setAdded((a) => [...a, ex]); setPicking(false) }} onClose={() => setPicking(false)}
        onCreate={async (draft) => { const ex = await onCreateExercise(draft); setAdded((a) => [...a, ex]); setPicking(false) }} />}
      {why && (
        <div className="sheet-backdrop ss-why-back" onClick={() => setWhy(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={why.title} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 10 }}>{why.name}</div>
            <div className="ss-nums" style={{ margin: '0 0 12px' }}>{why.nums}</div>
            {(() => { const v = series(why.exerciseId); return v.length >= 2 ? <div className="ss-why-chart" style={{ marginBottom: 12 }}><LineChart vals={v} w={340} h={64} /></div> : null })()}
            <section className="hw-ai" style={{ marginTop: 0 }}><div className="h">{why.ai && <span className="ai-tag">AI</span>}{why.title}</div><p>{why.text}</p></section>
            {/* 목업 04 "행 상세": 여기서 바로 체크(적용 목록에 넣기) */}
            {!picked.has(why.key) && <button className="primary block" style={{ marginTop: 12 }} onClick={() => { toggle(why.key); setWhy(null) }}>✓ {t('ss.whyApply')}</button>}
            <button className="ghost block" style={{ marginTop: 4, color: 'var(--muted)', fontWeight: 700 }} onClick={() => setWhy(null)}>{t('ss.close')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
