import { useState, type CSSProperties } from 'react'
import { t, type MsgKey } from '../i18n'
import { applyTrackerChange, createTracker, deleteTrackerIfEmpty, restoreTrackerSpec, specOf } from '../tracker/store'
import { goalValue, kindLabel, typeLabel, visibleFields } from '../tracker/format'
import { TrackerIcon } from '../tracker/TrackerIcon'
import { TrackerCard } from '../tracker/TrackerCards'
import { confirmDeleteTracker } from '../tracker/deleteFlow'
import type { Tracker, TrackerField, TrackerGoal, TrackerSpec } from '../tracker/types'
import type { BlockCtx } from './Blocks'
import type { ChatSession } from './session'
import type { ChangeRow, FactPack, TrackerChangeB, TrackerDeleteB, TrackerProposalB } from './types'
import '../tracker/tracker.css'

const dms = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties
const Check = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>

function fieldMeta(f: TrackerField): string {
  const req = t(f.required ? 'rdt.p.required' : 'rdt.p.optional')
  if (f.type === 'choice') return (f.options ?? []).join('·')
  return f.type === 'number' && f.unit ? `${f.unit} · ${req}` : req
}
function GoalBox({ goal, fields, pack }: { goal?: TrackerGoal; fields: TrackerField[]; pack: FactPack }) {
  if (!goal) return <span className="rdc-drow-note calm">{t('rdt.p.noGoal')}</span>
  const f = fields.find((x) => x.key === goal.key)
  return (
    <div className="rdt-pgoal">
      <b className="nw">{t(goal.per === 'week' ? 'rdt.p.goalWeek' : 'rdt.p.goalDay', { v: goalValue(goal, f) })}</b>
      <span>{goal.source === 'calc' ? t('rdt.p.goalCalc', { label: pack.facts[goal.calcId ?? '']?.label ?? '' }) : t('rdt.p.goalUser')}</span>
    </div>
  )
}

/**
 * 새 기록장 제안(스펙 17.2): AI는 설계도만 — 앱의 공용 틀이 그린다. [이대로 만들기]를 눌러야만 생긴다.
 * [고쳐줘]는 입력창에 "고쳐줘: "를 채운다. 만든 뒤 [지금 적기](채팅 위 시트)·[되돌리기](아직 안 적었으면 지움, 적었으면 보관).
 */
export function TrackerProposalBlock({ b, ctx, session, turnId }: { b: TrackerProposalB; ctx: BlockCtx; session: ChatSession; turnId: string }) {
  const [phase, setPhase] = useState<'open' | 'making' | 'made' | 'failed' | 'full' | 'undone'>('open')
  const [uid, setUid] = useState('')
  const [msg, setMsg] = useState('')
  const spec = b.spec
  const fields = visibleFields(spec)
  const preview: Tracker = { ...spec, uid: 'preview', createdAt: '', updatedAt: '' }

  async function make() {
    setPhase('making')
    try {
      const tr = await createTracker(spec, session.uid)
      setUid(tr.uid); setPhase('made')
      session.decide(turnId, `trackerProposal(${spec.name}): created`)
      await session.recordTracker({ uid: tr.uid, name: spec.name, kind: 'create' })
    } catch (e) { setPhase(e instanceof Error && e.message === 'TRACKERS_FULL' ? 'full' : 'failed') }
  }
  async function undo() {
    const r = await deleteTrackerIfEmpty(uid)
    setMsg(t(r === 'deleted' ? 'rdt.p.undone' : 'rdt.p.undoneArchived')); setPhase('undone')
    session.decide(turnId, `trackerProposal(${spec.name}): undone`)
    await session.recordTrackerUndo(uid, 'create')
  }

  return (
    <>
      <div className={`rdc-card rdc-diff${phase === 'made' ? ' applied' : ''}`}>
        <div className="rdt-phead">
          <span className="rdt-ic" aria-hidden="true"><TrackerIcon icon={spec.icon} size={21} /></span>
          <span className="rdt-phead-b"><b className="ell">{spec.name}</b><span className="ell">{kindLabel(spec.kind)} · {t(`rdt.mode.${spec.entryMode}` as MsgKey)}</span></span>
          <span className="rdc-tag in">{t('rdt.p.kicker')}</span>
        </div>
        <span className="rdt-plabel nw">{t('rdt.p.fields', { n: fields.length })}</span>
        {fields.map((f, i) => (
          <div key={f.key} className="rdt-pfield" style={dms(160 + i * 90)}>
            <span className="rdt-pfield-t nw">{typeLabel(f.type)}</span>
            <b className="ell">{f.name}</b>
            <span className="rdt-pfield-m ell">{fieldMeta(f)}</span>
          </div>
        ))}
        <GoalBox goal={spec.goal} fields={spec.fields} pack={ctx.pack} />
        <span className="rdt-plabel nw">{t('rdt.p.preview')}</span>
        <TrackerCard view={{ tr: preview, entries: [] }} preview />
        {phase === 'full' && <span className="rdc-drow-note" role="alert">{t('rdt.full')}</span>}
        {phase === 'failed' && <span className="rdc-drow-note" role="alert">{t('rdt.p.failed')}</span>}
      </div>
      {(phase === 'open' || phase === 'making' || phase === 'failed') && (
        <div className="rdc-two" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)' }}>
          <button type="button" className="rdc-btn rdc-popin m-press" disabled={phase === 'making' || ctx.busy} onClick={() => ctx.fill(t('rdt.p.fixPrefix'))}>{t('rdt.p.fix')}</button>
          <button type="button" className="rdc-btn blue rdc-popin m-press" style={dms(90)} disabled={phase === 'making'} onClick={() => void make()}>{phase === 'making' ? t('rdt.p.making') : t('rdt.p.make')}</button>
        </div>
      )}
      {phase === 'made' && (
        <div className="rdc-applied" role="status">
          <span className="rdc-applied-ic"><Check /></span>
          <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <b>{t('rdt.p.made', { name: spec.name })}</b>
            <span className="rdt-muted">{t('rdt.p.madeSub')}</span>
            <span className="rdc-applied-acts">
              <button type="button" className="rdc-link" onClick={() => ctx.openEntry(uid)}>{t('rdt.p.logNow')}</button>
              <button type="button" className="rdc-link grey" onClick={() => void undo()}>{t('rdc.diff.undo')}</button>
            </span>
          </span>
        </div>
      )}
      {phase === 'undone' && <span className="rdc-note" role="status">{msg}</span>}
    </>
  )
}

function rowView(r: ChangeRow, before: Tracker | undefined, next: TrackerSpec): { tag: string; cls: string; name: string; from: string; to: string; note?: string; strike?: boolean } {
  const field = (key?: string) => next.fields.find((f) => f.key === key) ?? before?.fields.find((f) => f.key === key)
  const goalText = (g?: TrackerGoal, spec?: Pick<TrackerSpec, 'fields'>) => (g ? goalValue(g, spec?.fields.find((f) => f.key === g.key)) : t('rdt.c.none'))
  switch (r.kind) {
    case 'tracker': return { tag: t('rdc.tag.chg'), cls: 'chg', name: t('rdt.c.row.tracker'), from: r.from ?? '', to: r.to ?? '' }
    case 'rename': return { tag: t('rdc.tag.chg'), cls: 'chg', name: t('rdt.c.row.rename'), from: r.from ?? '', to: r.to ?? '' }
    case 'unit': return { tag: t('rdc.tag.chg'), cls: 'chg', name: t('rdt.c.row.unit', { name: field(r.key)?.name ?? '' }), from: r.from || t('rdt.c.none'), to: r.to ?? '' }
    case 'add': { const f = field(r.key); return { tag: t('rdc.tag.in'), cls: 'in', name: r.to ?? '', from: t('rdt.c.none'), to: f ? `${typeLabel(f.type)}${f.unit ? ` · ${f.unit}` : ''}` : '' } }
    case 'remove': return { tag: t('rdt.tag.hide'), cls: 'out', name: r.from ?? '', from: '', to: '', note: t('rdt.c.hideNote'), strike: true }
    case 'goal': return { tag: t('rdc.tag.chg'), cls: 'chg', name: t('rdt.c.row.goal'), from: goalText(before?.goal, before), to: goalText(next.goal, next), ...(next.goal?.source === 'user' ? { note: t('rdt.p.goalUser') } : {}) }
  }
}

/**
 * 있는 기록장 바꾸기(스펙 17.2-5): 지금 → 바뀜 비교. 칸을 빼면 지우지 않고 숨긴다(이전 기록 보존).
 * 적용은 제안 때 설계도와 지금이 같을 때만(아니면 덮어쓰지 않음). 되돌리기는 연결 없이 — 그 뒤로 안 바뀌었을 때만.
 */
export function TrackerChangeBlock({ b, ctx, session, turnId }: { b: TrackerChangeB; ctx: BlockCtx; session: ChatSession; turnId: string }) {
  const before = ctx.pack.trackers.find((x) => x.uid === b.trackerUid)
  const [phase, setPhase] = useState<'open' | 'applying' | 'applied' | 'declined' | 'conflict' | 'failed' | 'undone'>('open')
  const [after, setAfter] = useState<TrackerSpec | null>(null)
  const [msg, setMsg] = useState('')
  const name = before?.name ?? b.next.name

  async function apply() {
    if (!before) { setPhase('failed'); setMsg(t('rdt.c.gone')); return }
    setPhase('applying'); setMsg('')
    try {
      const tr = await applyTrackerChange(b.trackerUid, specOf(before), b.next)
      setAfter(specOf(tr)); setPhase('applied')
      session.decide(turnId, `trackerChange(${name}): accepted`)
      await session.recordTracker({ uid: b.trackerUid, name: b.next.name, kind: 'change' })
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      if (code === 'TRACKER_CHANGED') { setPhase('conflict'); setMsg(t('rdt.c.changed')) }
      else { setPhase('failed'); setMsg(t(code === 'TRACKER_NOT_FOUND' ? 'rdt.c.gone' : 'rdt.c.failed')) }
    }
  }
  async function undo() {
    if (!before || !after) return
    try {
      await restoreTrackerSpec(b.trackerUid, specOf(before), after)
      setPhase('undone'); setMsg('')
      session.decide(turnId, `trackerChange(${name}): undone`)
      await session.recordTrackerUndo(b.trackerUid, 'change')
    } catch { setMsg(t('rdt.c.undoFailed')) }
  }
  async function decline() {
    setPhase('declined')
    session.decide(turnId, `trackerChange(${name}): kept`)
    await session.recordDeclined()
  }

  return (
    <>
      <div className={`rdc-card rdc-diff${phase === 'applied' ? ' applied' : ''}`}>
        <div className="rdc-card-h" style={{ alignItems: 'center' }}>
          <span className="rdt-phead-b"><b className="ell">{t('rdt.c.title', { name })}</b></span>
          {phase === 'applied' ? <span className="rdc-pc-tag ok rdc-popin">{t('rdc.diff.applied')}</span> : <span className="nw rdt-muted">{t('rdt.c.n', { n: b.rows.length })}</span>}
        </div>
        {b.rows.map((r, i) => { const v = rowView(r, before, b.next); return (
          <div key={`${r.kind}${r.key ?? ''}${i}`} className={`rdc-drow ${v.cls}`} style={dms(160 + i * 100)}>
            <div className="rdc-drow-h"><span className={`rdc-tag ${v.cls}`}>{v.tag}</span><b className={`rdc-drow-n${v.strike ? ' rdt-strike' : ''}`}>{v.name}</b><span /></div>
            {(v.from || v.to) && (
              <div className="rdc-drow-v">
                <span className="rdc-drow-from">{v.from}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                <span className="rdc-drow-to">{v.to}</span>
              </div>
            )}
            {v.note && <span className="rdc-drow-note calm">{v.note}</span>}
          </div>
        ) })}
        {msg && <span className={`rdc-drow-note${phase === 'conflict' || phase === 'failed' ? '' : ' calm'}`} role="alert">{msg}</span>}
      </div>
      {(phase === 'open' || phase === 'applying' || phase === 'failed') && before && (
        <div className="rdc-two" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)' }}>
          <button type="button" className="rdc-btn rdc-popin m-press" disabled={phase === 'applying'} onClick={() => void decline()}>{t('rdc.diff.keep')}</button>
          <button type="button" className="rdc-btn blue rdc-popin m-press" style={dms(90)} disabled={phase === 'applying'} onClick={() => void apply()}>{phase === 'applying' ? t('rdc.diff.applying') : t('rdc.diff.apply')}</button>
        </div>
      )}
      {phase === 'conflict' && <button type="button" className="rdc-chip m-press" style={{ alignSelf: 'flex-start' }} disabled={ctx.busy} onClick={() => ctx.send(t('rdt.c.reproposeQ'))}>{t('rdc.diff.repropose')}</button>}
      {phase === 'applied' && (
        <div className="rdc-applied" role="status">
          <span className="rdc-applied-ic"><Check /></span>
          <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <b>{t('rdt.c.done', { name: b.next.name })}</b>
            <span className="rdc-applied-acts">
              <button type="button" className="rdc-link" onClick={() => ctx.openEntry(b.trackerUid)}>{t('rdt.p.logNow')}</button>
              <button type="button" className="rdc-link grey" onClick={() => void undo()}>{t('rdc.diff.undo')}</button>
            </span>
          </span>
        </div>
      )}
      {phase === 'undone' && <span className="rdc-note" role="status">{t('rdt.c.undone')}</span>}
      {phase === 'declined' && (
        <div className="rdc-off">
          <p className="rdc-text">{t('rdt.c.declined')}</p>
          <button type="button" className="rdc-chip m-press" style={{ alignSelf: 'flex-start' }} onClick={() => setPhase('open')}>{t('rdc.diff.showAgain')}</button>
        </div>
      )}
    </>
  )
}

/**
 * 있는 기록장 지우기: AI는 어느 기록장인지만 고른다. [삭제하기]를 누르고 확인 시트에서 한 번 더 확인해야 지워진다(적은 기록도 함께, 되돌릴 수 없음).
 */
export function TrackerDeleteBlock({ b, ctx, session, turnId }: { b: TrackerDeleteB; ctx: BlockCtx; session: ChatSession; turnId: string }) {
  const tr = ctx.pack.trackers.find((x) => x.uid === b.trackerUid)
  const [phase, setPhase] = useState<'open' | 'deleted' | 'declined'>('open')
  if (!tr) return <span className="rdc-note" role="status">{t('rdt.c.gone')}</span>

  async function remove() {
    if (!(await confirmDeleteTracker(tr!))) return
    setPhase('deleted')
    session.decide(turnId, `trackerDelete(${tr!.name}): deleted`)
  }
  async function decline() {
    setPhase('declined')
    session.decide(turnId, `trackerDelete(${tr!.name}): kept`)
    await session.recordDeclined()
  }

  return (
    <>
      <div className="rdc-card rdc-diff">
        <div className="rdt-phead">
          <span className="rdt-ic grey" aria-hidden="true"><TrackerIcon icon={tr.icon} size={21} /></span>
          <span className="rdt-phead-b"><b className="ell">{tr.name}</b><span className="ell">{t('rdt.d.sub')}</span></span>
          <span className="rdc-tag out">{t('rdt.d.kicker')}</span>
        </div>
      </div>
      {phase === 'open' && (
        <div className="rdc-two">
          <button type="button" className="rdc-btn rdc-popin m-press" onClick={() => void decline()}>{t('rdc.diff.keep')}</button>
          <button type="button" className="rdc-btn rdc-popin m-press" style={{ ...dms(90), color: '#b91c1c' }} onClick={() => void remove()}>{t('rdt.menu.delete')}</button>
        </div>
      )}
      {phase === 'deleted' && <span className="rdc-note" role="status">{t('rdt.d.done', { name: tr.name })}</span>}
      {phase === 'declined' && <span className="rdc-note" role="status">{t('rdt.c.declined')}</span>}
    </>
  )
}
