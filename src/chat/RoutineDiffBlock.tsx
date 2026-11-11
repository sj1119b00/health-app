import { useState, type CSSProperties } from 'react'
import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { equipLabel } from '../i18n/labels'
import { fmtWeight } from '../lib/weight'
import { getRoutine } from '../repo'
import { diffRoutine, revertRow, type DiffRow } from '../routineChange/plan'
import { cancelAgentAction, executeAgentAction, prepareAgentAction, restoreRoutineSnapshot, routineFingerprint } from '../agent/actions'
import { extraMinutes } from './clamp'
import { RichText, type BlockCtx } from './Blocks'
import type { ChatSession } from './session'
import type { RoutineDiffB } from './types'
import type { AgentAction } from '../agent/types'
import type { Routine, RoutineExercise } from '../types'

type Phase = 'open' | 'applying' | 'applied' | 'declined' | 'conflict' | 'failed' | 'undone'
const dms = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties

/**
 * 루틴 비교(스펙 7.6·8장): 지금 → 추천을 표로. [이대로 바꾸기]를 눌러야만, 신뢰 실행기로만, 기준 스냅샷과 같을 때만 바뀐다.
 * 적용 후 [되돌리기]는 ChatGPT 연결 없이 동작(적용 직후 그대로일 때만). 채팅에 머문다 — 루틴 목록으로 자동 이동하지 않는다.
 * 세트별 목표·드롭이 새 값으로 바뀌는 줄은 호박색으로 드러내고, 수락 전에 그 줄만 되돌릴 수 있다.
 */
export function RoutineDiffBlock({ b, ctx, session, turnId }: { b: RoutineDiffB; ctx: BlockCtx; session: ChatSession; turnId: string }) {
  const [plan, setPlan] = useState(b.plan)
  const [phase, setPhase] = useState<Phase>('open')
  const [applied, setApplied] = useState<{ routineId: number; fingerprint: string; before?: Routine } | null>(null)
  const [msg, setMsg] = useState('')
  const before = b.baseline?.exercises ?? []
  const rows = diffRoutine(before, plan.exercises)
  const changed = rows.filter((r) => r.kind !== 'same').length
  const name = (id: number) => exName(ctx.pack.exercises.find((e) => e.id === id)?.name ?? '')
  const load = (e: RoutineExercise) => (e.targetWeight === 0 && ctx.pack.exercises.find((x) => x.id === e.exerciseId)?.equipment === 'bodyweight' ? equipLabel('bodyweight') : fmtWeight(e.targetWeight))
  const fmt = (e?: RoutineExercise) => (e ? `${e.targetSets}×${e.targetReps} · ${load(e)}` : '')
  const sets = (list: RoutineExercise[]) => list.reduce((a, e) => a + e.targetSets, 0)
  const minutes = extraMinutes(b.baseline?.exercises, plan.exercises)
  const open = phase === 'open' || phase === 'failed' || phase === 'conflict'

  async function accept() {
    setPhase('applying'); setMsg('')
    const action: AgentAction = plan.op === 'create'
      ? { kind: 'action', operation: 'create', name: plan.name, exercises: plan.exercises }
      : { kind: 'action', operation: 'update', routineId: plan.routineId, name: plan.name, exercises: plan.exercises }
    try {
      const preview = await prepareAgentAction(action, b.baseline ? { baseline: b.baseline } : {})
      let id: number | undefined
      try { id = await executeAgentAction(preview.id) } catch (e) { cancelAgentAction(preview.id); throw e }
      const routineId = plan.op === 'update' ? plan.routineId! : id!
      setApplied({ routineId, fingerprint: routineFingerprint(await getRoutine(routineId)), ...(b.baseline ? { before: b.baseline } : {}) })
      setPhase('applied')
      session.decide(turnId, `routineDiff(${plan.name}): accepted`)
      await session.recordApplied({ routineId, name: plan.name, kind: plan.op })
    } catch (e) {
      if (e instanceof Error && e.message === 'ROUTINE_CHANGED') { setPhase('conflict'); setMsg(t('rdc.diff.changed')) }
      else { setPhase('failed'); setMsg(t('rdc.diff.applyFailed')) }
    }
  }
  async function undo() {
    if (!applied) return
    try {
      await restoreRoutineSnapshot(applied.before, { routineId: applied.routineId, fingerprint: applied.fingerprint })
      setPhase('undone'); setMsg('')
      session.decide(turnId, `routineDiff(${plan.name}): undone`)
      await session.recordUndo(applied.routineId)
    } catch { setMsg(t('rdc.diff.undoFailed')) }
  }
  async function decline() {
    setPhase('declined')
    session.decide(turnId, `routineDiff(${plan.name}): kept`)
    await session.recordDeclined()
  }
  const canRevert = (r: DiffRow) => open && phase !== 'conflict' && r.kind !== 'same' && (plan.op === 'update' || plan.exercises.length > 1)

  return (
    <>
      <div className={`rdc-card rdc-diff${phase === 'applied' ? ' applied' : ''}`}>
        <div className="rdc-card-h" style={{ alignItems: 'center' }}>
          <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span className="rdc-diff-k nw">{t('rdc.diff.kicker')}</span>
            <span className="rdc-diff-t">{plan.op === 'create' ? t('rdc.diff.newTitle', { name: plan.name }) : t('rdc.diff.title', { name: plan.name, n: changed })}</span>
          </span>
          {phase === 'applied' && <span className="rdc-pc-tag ok rdc-popin">{t('rdc.diff.applied')}</span>}
        </div>
        {plan.reason.length > 0 && <p className="rdc-text" style={{ fontSize: 14 }}><RichText r={plan.reason} pack={ctx.pack} /></p>}
        <div className="rdc-diff-cols"><span>{t('rdc.diff.now')}</span><span /><span style={{ color: 'var(--accent-press)' }}>{t('rdc.diff.next')}</span></div>
        {rows.map((r, i) => (
          <div key={`${r.kind}${r.exerciseId}`} className={`rdc-drow ${r.kind}`} style={dms(160 + i * 100)}>
            <div className="rdc-drow-h">
              <span className={`rdc-tag ${r.kind}`}>{t(`rdc.tag.${r.kind}` as 'rdc.tag.chg')}</span>
              <b className="rdc-drow-n">{name(r.exerciseId)}</b>
              {canRevert(r) ? <button type="button" className="rdc-drow-x m-press" aria-label={`${t('rc.detail.undo')} · ${name(r.exerciseId)}`} onClick={() => setPlan({ ...plan, exercises: revertRow(plan.exercises, r) })}>✕</button> : <span />}
            </div>
            <div className="rdc-drow-v">
              <span className={`rdc-drow-from${r.kind === 'out' ? ' strike' : ''}`}>{r.before ? fmt(r.before) : t('rdc.diff.none')}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
              <span className="rdc-drow-to">{r.after ? fmt(r.after) : t('rdc.diff.drop')}</span>
            </div>
            {r.perSet && <span className="rdc-drow-note">{t('rc.detail.perSet')}</span>}
            {r.after && plan.adjusted.includes(r.exerciseId) && <span className="rdc-drow-note calm">{t('rdc.diff.adjusted')}</span>}
          </div>
        ))}
        <div className="rdc-diff-foot rdc-fadein" style={dms(160 + rows.length * 100)}>
          <div className="rdc-diff-cell"><span>{t('rdc.diff.sets')}</span><b>{sets(before)} → {sets(plan.exercises)}</b></div>
          <div className="rdc-diff-cell"><span>{t('rdc.diff.time')}</span><b>{t('rdc.diff.timeV', { d: `${minutes > 0 ? '+' : minutes < 0 ? '−' : '±'}${Math.abs(minutes)}` })}</b></div>
        </div>
        {msg && <span className={`rdc-drow-note${phase === 'conflict' || phase === 'failed' ? '' : ' calm'}`} role="alert">{msg}</span>}
      </div>
      {(phase === 'open' || phase === 'applying' || phase === 'failed') && (
        <div className="rdc-two" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)' }}>
          <button type="button" className="rdc-btn rdc-popin m-press" disabled={phase === 'applying'} onClick={() => void decline()}>{t('rdc.diff.keep')}</button>
          <button type="button" className="rdc-btn blue rdc-popin m-press" style={dms(90)} disabled={phase === 'applying' || !changed} onClick={() => void accept()}>{phase === 'applying' ? t('rdc.diff.applying') : t('rdc.diff.apply')}</button>
        </div>
      )}
      {phase === 'conflict' && <button type="button" className="rdc-chip m-press" style={{ alignSelf: 'flex-start' }} disabled={ctx.busy} onClick={() => ctx.send(t('rdc.diff.reproposeQ'))}>{t('rdc.diff.repropose')}</button>}
      {phase === 'applied' && applied && (
        <div className="rdc-applied" role="status">
          <span className="rdc-applied-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
          <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <b>{plan.op === 'create' ? t('rdc.diff.created', { name: plan.name }) : t('rdc.diff.done', { name: plan.name })}</b>
            <span className="rdc-applied-acts">
              <button type="button" className="rdc-link" onClick={() => ctx.openRoutine(applied.routineId)}>{t('rdc.diff.view')}</button>
              <button type="button" className="rdc-link grey" onClick={() => void undo()}>{t('rdc.diff.undo')}</button>
            </span>
          </span>
        </div>
      )}
      {phase === 'undone' && <span className="rdc-note" role="status">{t('rdc.diff.undone')}</span>}
      {phase === 'declined' && (
        <div className="rdc-off">
          <p className="rdc-text">{t('rdc.diff.declined')}{plan.declineNote?.length ? <> <RichText r={plan.declineNote} pack={ctx.pack} /></> : null}</p>
          <button type="button" className="rdc-chip m-press" style={{ alignSelf: 'flex-start' }} onClick={() => setPhase('open')}>{t('rdc.diff.showAgain')}</button>
        </div>
      )}
    </>
  )
}
