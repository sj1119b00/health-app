import { useEffect, useRef, useState } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'
import { t, tn } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel } from '../lib/weight'
import * as native from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { reviewPreWorkout, type PreWorkoutContext, type TrainerChange } from '../ai/preWorkout'
import { getCoachAccessRevision } from '../ai/storage'
import ExercisePicker from './ExercisePicker'
import { clearAIError, recordAIError } from '../ai/lastError'
import type { Equipment, Exercise, Muscle } from '../types'
import { Sheet, SegTabs, StatusChip } from './rd/ui'
import { SuggestRow, Tag } from './StartSuggestRow'
import '../styles/rd-home.css'

/**
 * 운동 시작 전 점검 시트(AI 연동) — 캔버스 App.dc.html "{루틴} 시작 전에".
 * - 열리는 즉시 기록으로 계산한 추천(v2 엔진 행)을 보여 주고, AI는 뒤에서 점검한다(실제 경과 초 표시) — 기다리지 않고 시작할 수 있다.
 * - AI가 도착하면 바꾸기/새 운동 탭이 붙는다(새 운동 제안이 있을 때). 이미 체크한 건 유지. 같은 운동은 엔진 값이 우선(엔진 단일 권위).
 * - 행 겉면은 숫자·꼬리표까지, 이유는 "이유 ›"를 눌러 펼친다.
 * - AI 실패는 호박색 한 줄 안내만(시작 직전이라 재시도 버튼 없음).
 * - 목록 끝 "직접 운동 추가": 운동 검색(도감 + 새 운동 만들기)으로 고른 운동을 같이 담는다. 추천이 아니라서 "추천 없이 시작"에도 들어간다.
 * - 아무것도 안 골랐으면 큰 버튼은 "운동 시작" = 추천 없이 시작과 같다.
 */
export interface SheetResult { engine: Record<number, { weight: number; reps?: number }>; ai: TrainerChange[]; aiSelected: Set<number>; added: Exercise[] }
// changes = 보여줄 것(엔진과 겹치는 수정 제외), original = 적용 승인에 쓰는 원래 배열(Hermes authorizeTrainerApply가 이 배열에 묶여 있다)
type AIState = { kind: 'pending' } | { kind: 'failed' } | { kind: 'none' } | { kind: 'changes'; changes: TrainerChange[]; original: TrainerChange[] }
/** 이 초를 넘기면 "오래 걸려요"(캔버스 Motion.dc.html 시간 기준) */
const SLOW_SEC = 20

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
  const [weights, setWeights] = useState<Record<number, number>>(() => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])))
  const [reps, setReps] = useState<Record<number, number>>(() => Object.fromEntries(rows.filter((r) => r.targetReps != null).map((r) => [r.exerciseId, r.targetReps!])))
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [why, setWhy] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [added, setAdded] = useState<Exercise[]>([])
  const [picking, setPicking] = useState(false)
  const [sec, setSec] = useState(0)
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
        if (changes.some((c) => c.type === 'add') && !changes.some((c) => c.type === 'update') && !rows.length) setTab('new')
      } else if (!rows.length && !addedRef.current.length) { done.current = true; onNothing() }
      else setAI({ kind: 'none' })
    }).catch((e) => { if (!abort.signal.aborted && !done.current) { recordAIError('start', e); setAI({ kind: 'failed' }) } })
    return () => { abort.abort(); window.removeEventListener('gritset-coach', revoke) }
    // 이 시트는 루틴 하나를 고른 순간의 점검이다 — 렌더마다 다시 요청하지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // AI를 기다리는 동안 실제 경과 초(가짜 진행률 없음)
  const pending = ai.kind === 'pending'
  useEffect(() => {
    if (!pending) return
    const t0 = Date.now()
    const id = setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 1000)
    return () => clearInterval(id)
  }, [pending])

  const changes = ai.kind === 'changes' ? ai.changes : []
  const upAI = changes.filter((c) => c.type === 'update'), addAI = changes.filter((c) => c.type === 'add')
  const hasTabs = addAI.length > 0
  const toggle = (k: string) => setPicked((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const whyOf = (k: string) => ({ whyOpen: why === k, onWhy: () => setWhy((w) => (w === k ? null : k)) })

  async function apply() {
    if (done.current) return
    const engine: SheetResult['engine'] = {}
    for (const r of rows) if (picked.has(`e${r.exerciseId}`)) engine[r.exerciseId] = { weight: weights[r.exerciseId], reps: reps[r.exerciseId] > 0 ? reps[r.exerciseId] : undefined }
    const aiSelected = new Set(changes.filter((c) => picked.has(`a${c.exerciseId}`)).map((c) => c.exerciseId))
    try { done.current = true; await onApply({ engine, ai: ai.kind === 'changes' ? ai.original : [], aiSelected, added }) }
    catch { done.current = false; setError(true) }
  }
  function keep() { if (done.current) return; done.current = true; onKeep(added) }

  const sets = (c: TrainerChange) => `${fmtWeight(c.targets[0].weight)} × ${c.targets[0].reps}${c.targets.length > 1 ? ` · ${tn('unit.setsN', c.targets.length)}` : ''}`
  const current = (id: number) => context.entries?.find((e) => e.exerciseId === id)

  const engineRow = (r: StartSuggestionRow, i: number) => {
    const k = `e${r.exerciseId}`
    return <SuggestRow key={`${k}${tab}`} name={exName(r.name)} on={picked.has(k)} onToggle={() => toggle(k)} checkLabel={t('suggest.aria.apply', { name: exName(r.name) })} delay={i * 60}
      tags={<><Tag kind="rec">{t('rdh.ss.tag.rec')}</Tag>{r.lowConfidence && <Tag kind="warn">{t('suggest.lowConfidence')}</Tag>}</>}
      before={fmtWeight(r.baseWeight)}
      after={<>
        <span className="rdh-ss-box"><NumberField decimal ariaLabel={t('suggest.aria.suggestedWeight', { name: exName(r.name) })} value={kgToDisplay(weights[r.exerciseId])} onChange={(n) => setWeights((v) => ({ ...v, [r.exerciseId]: displayToKg(n) }))} /><small>{unitLabel()}</small></span>
        {r.targetReps != null && <span className="rdh-ss-box"><small>{t('suggest.targetLabel')}</small><NumberField ariaLabel={t('suggest.aria.targetReps', { name: exName(r.name) })} value={reps[r.exerciseId]} onChange={(n) => setReps((v) => ({ ...v, [r.exerciseId]: n }))} /><small>{t('unit.reps')}</small></span>}
      </>}
      reason={`${r.reason} ${t('ss.engineNote')}`} {...whyOf(k)} />
  }
  const aiRow = (c: TrainerChange, i: number) => {
    const k = `a${c.exerciseId}`, isNew = c.type === 'add', name = exerciseName(c.exerciseId), cur = current(c.exerciseId)
    return <SuggestRow key={`${k}${tab}`} name={name} on={picked.has(k)} onToggle={() => toggle(k)} checkLabel={name} delay={80 + i * 80}
      tags={<Tag kind="ai">{isNew ? t('ss.pill.new') : 'AI'}</Tag>}
      before={isNew ? t('rdh.ss.none') : cur ? `${fmtWeight(cur.targetWeight)} × ${cur.targetReps}` : undefined}
      after={<span className="num nw">{sets(c)}</span>} down={!isNew && !!cur && c.targets[0].weight < cur.targetWeight}
      reason={c.reason} {...whyOf(k)} />
  }
  const mineRow = (ex: Exercise, i: number) => (
    <SuggestRow key={`m${ex.id}`} name={exName(ex.name)} on checkLabel={exName(ex.name)} delay={i * 60}
      tags={<Tag kind="rec">{t('ss.pill.mine')}</Tag>} after={null}
      side={<button type="button" className="rdh-ss-x" aria-label={t('ss.removeMine', { name: exName(ex.name) })} onClick={() => setAdded((a) => a.filter((x) => x.id !== ex.id))}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>} />
  )
  const exclude = new Set<number>([...context.entries.map((e) => e.exerciseId), ...addAI.map((c) => c.exerciseId), ...added.map((x) => x.id!)])
  const count = picked.size + added.length
  const chip = pending ? (sec >= SLOW_SEC ? { kind: 'slow' as const, label: t('rdh.ss.chip.slow') } : { kind: 'wait' as const, label: t('rdh.ss.chip.wait') })
    : ai.kind === 'failed' ? { kind: 'slow' as const, label: t('rdh.ss.chip.fail') }
    : ai.kind === 'changes' ? { kind: 'ok' as const, label: tn('rdh.ss.chip.ready', changes.length) }
    : { kind: 'ok' as const, label: t('rdh.ss.chip.none') }
  const rt = context.routine as { name?: unknown } | null | undefined
  const name = typeof rt?.name === 'string' ? rt.name : undefined

  return (
    <>
      <Sheet onClose={() => { /* 시작 직전 점검 — 닫으면 갈 곳이 없어 아래 두 버튼으로만 나간다 */ }} label={t('rdh.ss.aria')} className="rdh-ss" maxHeight="92%">
        <div className="rdh-ss-head">
          <div className="rdh-ss-titlerow">
            <h2 className="ell">{name ? t('rdh.ss.title', { name }) : t('ss.title.ai')}</h2>
            <StatusChip kind={chip.kind} label={chip.label} />
          </div>
          <span className="rdh-ss-note">{t('rdh.ss.note')}</span>
          {hasTabs && <div className="m-land">
            <SegTabs label={t('rdh.ss.tabs')} height={36} value={tab === 'up' ? 0 : 1} onChange={(i) => setTab(i ? 'new' : 'up')}
              items={[t('rdh.ss.tab.up', { n: rows.length + upAI.length }), t('rdh.ss.tab.new', { n: addAI.length })]} />
          </div>}
          {error && <p className="rdh-ss-error" role="alert">{t('ss.applyFailed')}</p>}
        </div>
        <div className="rdh-ss-scroll">
          {(!hasTabs || tab === 'up') && <>{rows.map(engineRow)}{upAI.map((c, i) => aiRow(c, i))}</>}
          {hasTabs && tab === 'new' && addAI.map(aiRow)}
          {pending && <>
            <div className="rdh-ss-pending" aria-busy="true">
              <span className="m-eq" aria-hidden="true"><i /><i /><i /><i /></span>
              <span className="ell">{t('rdh.ss.pending')}</span>
              <span className="num nw">{t('rdh.ss.sec', { n: sec })}</span>
            </div>
            <span className="rdh-ss-nowait">{t('rdh.ss.noWait')}</span>
          </>}
          {ai.kind === 'failed' && <div className="rdh-ss-fail">{t('rdh.ss.failed')}</div>}
          {(!hasTabs || tab === 'new') && <>
            {added.map(mineRow)}
            <button type="button" className="rdh-ss-add nw m-press" onClick={() => setPicking(true)}>{t('rdh.ss.addOwn')}</button>
          </>}
        </div>
        <div className="rdh-ss-foot">
          <button type="button" className="rdh-btn-blue big m-press nw" onClick={() => { if (count) void apply(); else keep() }}>{count ? t('rdh.ss.apply', { n: count }) : t('workout.start.title')}</button>
          <button type="button" className="rdh-btn-ghost nw" onClick={keep}>{t('suggest.startWithoutRec')}</button>
        </div>
      </Sheet>
      {picking && <div className="rdh-over-sheet">
        <ExercisePicker title={t('ss.addTitle')} catalog={catalog} excludeIds={exclude}
          onPick={(ex) => { setAdded((a) => [...a, ex]); setPicking(false) }} onClose={() => setPicking(false)}
          onCreate={async (draft) => { const ex = await onCreateExercise(draft); setAdded((a) => [...a, ex]); setPicking(false) }} />
      </div>}
    </>
  )
}
