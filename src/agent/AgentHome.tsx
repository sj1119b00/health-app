import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { loadCoach } from '../ai/storage'
import { loadActiveWorkout } from '../lib/activeWorkout'
import { AgentService } from './service'
import { collectAgentContext } from './facts'
import { prepareAgentAction, executeAgentAction, cancelAgentAction, invalidateAgentActions } from './actions'
import type { SetTarget } from '../types'
import type { AgentContext, AgentReply, AgentPreview, AgentFact } from './types'
import { L } from './copy'
import { getLang } from '../i18n'
import './agent-home.css'

// Shared role label remains in this scoped module, not a separate global copy registry.
// eslint-disable-next-line react-refresh/only-export-components
export function routineManagerTitle() { return getLang() === 'ko' ? 'AI 루틴 관리' : 'AI routine management' } // i18n-ok: bilingual role label

type History = { role: 'user' | 'assistant'; text: string }[]
export function AgentHomeBoundary({ fallback, provider = nativeProvider, role = 'home' }: { fallback: ReactNode; provider?: Provider; role?: 'home' | 'routines' }) {
 const [identity, setIdentity] = useState<string | null>(null)
 const [basic, setBasic] = useState(false)
 useEffect(() => {
  let alive = true
  let generation = 0
  const sync = () => {
   const current = ++generation
   invalidateAgentActions()
   if (!loadCoach().consent) { setIdentity(null); return }
   void provider.getChatGPTConnection().then(c => {
    if (alive && current === generation && loadCoach().consent && c.supported && c.connected && c.planEnabled) { setIdentity(JSON.stringify([c.account, c.registrationId])) }
    else if (alive && current === generation) setIdentity(null)
   }).catch(() => { if (alive && current === generation) setIdentity(null) })
  }
  sync()
  window.addEventListener('gritset-coach', sync)
  window.addEventListener('storage', sync)
  window.addEventListener('focus', sync)
  return () => { alive = false; generation++; invalidateAgentActions(); window.removeEventListener('gritset-coach', sync); window.removeEventListener('storage', sync); window.removeEventListener('focus', sync) }
 }, [provider])
 if (!identity || basic) return <>{fallback}</>
 return <AgentConversation key={`${identity}:${role}`} role={role} provider={provider} onBasic={() => setBasic(true)} />
}
function Fact({ fact }: { fact: AgentFact }) {
 const points = fact.points?.filter(p => Number.isFinite(p.value)) ?? []
 const max = Math.max(1, ...points.map(p => Math.abs(p.value)))
 return <div className="agent-fact"><div className="agent-fact-head"><strong>{fact.label}</strong>{fact.value !== undefined && <span className={points.length ? 'agent-value' : 'agent-value-inline'}>{fact.value} {fact.unit}</span>}</div>{points.length > 0 && <div className="agent-chart" role="img" aria-label={fact.label}>{points.map((p, i) => <div className="agent-column" key={i}><span>{p.value}</span><i style={{ height: `${Math.max(3, Math.abs(p.value) / max * 76)}px` }} /><small>{shortDate(p.label)}</small></div>)}</div>}<details><summary>{L('evidence')}</summary><p>{fact.detail}</p><div className="agent-sources">{fact.sourceSessionIds.map(id => <Link key={id} to={`/history?session=${id}`}>#{id}</Link>)}</div></details></div>
}
// Trusted ISO day labels read as M/D on the axis; any other label is shown unchanged.
function shortDate(label: string) { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(label); return m ? `${Number(m[1])}/${Number(m[2])}` : label }
const Chevron = () => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
export default function AgentHome({ provider = nativeProvider, onBasic }: { provider?: Provider; onBasic: () => void }) {
 return <AgentConversation provider={provider} onBasic={onBasic} role="home" />
}
function AgentConversation({ provider, onBasic, role }: { provider: Provider; onBasic: () => void; role: 'home' | 'routines' }) {
 const management = role === 'routines'
 const navigate = useNavigate()
 const [reload, setReload] = useState(0)
 const snapshot = useLiveQuery(async () => ({ context: await collectAgentContext(), revision: reload }), [reload])
 const context = snapshot?.revision === reload ? snapshot.context : undefined
 const forceRefresh = useRef(false)
 useEffect(() => {
  const recollect = () => { if (document.visibilityState !== 'hidden') setReload(n => n + 1) }
  const timer = window.setInterval(recollect, 60000)
  window.addEventListener('focus', recollect)
  document.addEventListener('visibilitychange', recollect)
  return () => { window.clearInterval(timer); window.removeEventListener('focus', recollect); document.removeEventListener('visibilitychange', recollect) }
 }, [])
 // An in-flight recollection is not a changed dataset. Keep a valid result until the newly collected snapshot actually differs.
 const fingerprint = snapshot ? JSON.stringify(snapshot.context) : ''
 const [readyFingerprint, setReadyFingerprint] = useState('')
 const service = useRef<AgentService | null>(null)
 const sequence = useRef(0)
 const autoKey = useRef('')
 const history = useRef<History>([])
 const [reply, setReply] = useState<AgentReply | null>(null)
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 const [text, setText] = useState('')
 const [preview, setPreview] = useState<AgentPreview | null>(null)
 const [expanded, setExpanded] = useState<string | null>(null)
 const previewRef = useRef<AgentPreview | null>(null)
 useEffect(() => {
  const instance = new AgentService(provider)
  service.current = instance
  // Refs are request/approval registries, not DOM refs: cleanup must read their latest values.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return () => { sequence.current++; instance.dispose(); service.current = null; if (previewRef.current) cancelAgentAction(previewRef.current.id) }
 }, [provider])
 useEffect(() => {
  // Revoke stale cards/approvals before another request can run against a changed trusted snapshot.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  sequence.current++; service.current?.cancel(); setBusy(false); setReply(null); history.current = []
  if (previewRef.current) cancelAgentAction(previewRef.current.id)
  previewRef.current = null; setPreview(null)
  setReadyFingerprint(fingerprint)
 }, [fingerprint])
 const request = useCallback(async (ctx: AgentContext, value?: string) => {
  const instance = service.current
  if (!instance) return
  const token = ++sequence.current
  instance.cancel(); setBusy(true); setError('')
  if (previewRef.current) cancelAgentAction(previewRef.current.id)
  previewRef.current = null; setPreview(null)
  try {
   const result = management && value ? await instance.chat(ctx, value, history.current) : await instance.analyze(ctx, value ? [...history.current, { role: 'user', text: value }] : history.current)
   if (token !== sequence.current) return
   if (value) history.current.push({ role: 'user', text: value })
   history.current.push({ role: 'assistant', text: JSON.stringify(result) }); history.current = history.current.slice(-16)
   if (result.kind === 'action') {
    if (!management) { setError(L('blocked')); return }
    const prepared = await prepareAgentAction(result)
    if (token !== sequence.current) { cancelAgentAction(prepared.id); return }
    previewRef.current = prepared; setPreview(prepared)
   } else setReply(result)
  } catch (e) { if (token === sequence.current) { const code = e instanceof Error ? e.message : ''; setError(L(code === 'INVALID_RESPONSE' ? 'invalid' : /INVALID|DENIED|BLOCK|STALE|EXPIRED|HISTORY|ACTION/.test(code) ? 'blocked' : 'error')) } }
  finally { if (token === sequence.current) setBusy(false) }
 }, [management])
 useEffect(() => {
  if (management || !context || (!forceRefresh.current && (!loadCoach().autoDaily || autoKey.current === fingerprint))) return
  // Deferred kickoff is cancelled by StrictMode's rehearsal cleanup.
  const timer = setTimeout(() => { forceRefresh.current = false; autoKey.current = fingerprint; void request(context) }, 0)
  return () => clearTimeout(timer)
 // Context is the entire dated snapshot; no cached response crosses snapshots.
 }, [fingerprint, context, management, request])
 const send = (value: string) => { if (!context || readyFingerprint !== fingerprint || busy || !value.trim()) return; setText(''); void request(context, value.trim()) }
 const cancel = () => { if (previewRef.current) cancelAgentAction(previewRef.current.id); previewRef.current = null; setPreview(null) }
 async function confirm() {
  if (!management || !previewRef.current || busy) return
  const id = previewRef.current.id
  setBusy(true); setError('')
  try { await executeAgentAction(id); previewRef.current = null; setPreview(null); setReply({ kind: 'message', text: L('done') }); forceRefresh.current = true; setReload(n => n + 1) }
  catch { cancel(); setError(L('blocked')) }
  finally { setBusy(false) }
 }
 const hasActive = !!loadActiveWorkout()?.work.length
 return <section className={`agent-home ${management ? 'is-manager' : 'is-home'}`} aria-label={management ? 'AI routine management' : 'AI Home'}>
  <header className="agent-header"><h1>{management ? routineManagerTitle() : <>GritSet <span>AI</span></>}</h1><Link to="/ai-coach">{L('connection')}</Link></header>
  <p className="agent-intro">{L(management ? 'managerIntro' : 'homeIntro')}</p>
  {management ? <div className="agent-status" role="status">{busy ? L('thinking') : ''}</div> : <div className="agent-statusbar"><p><span className="agent-status" role="status">{busy ? L('thinking') : reply ? L('ai') : L('local')}</span><small>{L(loadCoach().autoDaily ? 'auto' : 'manual')}</small></p><button className="agent-refresh" disabled={busy || !context} onClick={() => { forceRefresh.current = true; setReload(n => n + 1) }}>{L('refresh')}</button></div>}
  {error && <p className="agent-error" role="alert">{error}</p>}
  {!management && <button className="agent-start" onClick={() => navigate('/workout')}>{L(hasActive ? 'resume' : 'start')} <Chevron /></button>}
  {!management && (reply?.kind === 'view' ? <><h2 className="agent-headline">{reply.headline}</h2><div className="agent-cards">{reply.cards.map((card, index) => <article className={`agent-card agent-${card.type} ${expanded === card.id ? 'is-expanded' : ''}`} key={card.id} style={{ animationDelay: `${Math.min(index, 4) * 50}ms` }}><h3>{card.title}</h3><p className="agent-sentence">{card.text}</p>{card.factIds.slice(0, expanded === card.id ? undefined : 1).map(id => context?.facts.find(f => f.id === id)).filter((f): f is AgentFact => !!f).map(f => <Fact key={f.id} fact={f} />)}{(!!card.choices?.length || card.routineId !== undefined || card.factIds.length > 1) && <div className="agent-card-actions">{card.choices?.map(choice => <button className="tint" disabled={busy} key={choice} onClick={() => send(choice)}>{choice}</button>)}{card.routineId !== undefined && <button className="tint" onClick={() => navigate(hasActive ? '/workout' : `/workout?routine=${card.routineId}`)}>{L(hasActive ? 'resume' : 'start')}</button>}{card.factIds.length > 1 && <button className="agent-expand" aria-expanded={expanded === card.id} onClick={() => setExpanded(expanded === card.id ? null : card.id)}>{L(expanded === card.id ? 'hide' : 'focus')}</button>}</div>}</article>)}</div></> : <div className="agent-local">{context?.facts.slice(0, 3).map(f => <article className="agent-card" key={f.id}><Fact fact={f} /></article>)}</div>)}
  {(reply?.kind === 'message' || reply?.kind === 'question') && <article className="agent-answer" aria-live="polite"><p>{reply.text}</p>{reply.kind === 'question' && <div className="agent-choices">{reply.choices.map(choice => <button className="tint" disabled={busy} key={choice} onClick={() => send(choice)}>{choice}</button>)}</div>}</article>}
  {management && <section className="agent-routines" aria-label={L('myRoutines')}><div className="agent-routines-head"><h2>{L('myRoutines')}</h2><Link to="/routines">{L('manualEdit')}</Link></div><ul>{context?.facts.filter(f => f.type === 'routine').map(f => <li key={f.id}><span>{f.label}</span><small>{f.value} {f.unit}</small></li>)}</ul></section>}
  {!management && <nav className="agent-menu"><Link className="agent-manage" to="/ai-routines">{routineManagerTitle()} <Chevron /></Link><div><Link to="/routines">{L('routines')}</Link><Link to="/history">{L('history')}</Link><Link to="/settings">{L('settings')}</Link><button onClick={onBasic}>{L('basic')}</button></div></nav>}
  {/* 홈은 채팅 없음(사용자 결정 2026-11-04). 루틴 관리의 입력창은 질문 흐름으로 바꿀 때 정리한다. */}
  {management && <form className="agent-composer" onSubmit={e => { e.preventDefault(); send(text) }}><input aria-label={L('ask')} placeholder={L('ask')} value={text} maxLength={2000} onChange={e => setText(e.target.value)} /><button disabled={busy || !context || readyFingerprint !== fingerprint || !text.trim()} type="submit">{L('send')}</button></form>}
  {management && preview && <div className="sheet-backdrop"><section className="sheet agent-preview" role="dialog" aria-modal="true" aria-labelledby="agent-preview-title"><h2 id="agent-preview-title">{L(preview.action.operation)} · {preview.after?.name ?? preview.before?.name}</h2><div className="agent-preview-body">{preview.before && preview.after && preview.before.name !== preview.after.name && <p className="agent-preview-note">{preview.before.name} → {preview.after.name}</p>}<RoutineDiff before={preview.before} after={preview.after} context={context} />{preview.before?.exercises.some(ex => ex.setTargets && !preview.after?.exercises.find(next => next.exerciseId === ex.exerciseId)?.setTargets) && <p className="agent-preview-note">{L('cleared')}</p>}{preview.action.operation === 'delete' && <p className="agent-preview-note">{L('retained')}</p>}</div><div className="agent-preview-actions"><button disabled={busy} onClick={cancel}>{L('cancel')}</button><button disabled={busy} className="primary" onClick={() => void confirm()}>{L('confirm')}</button></div></section></div>}
 </section>
}
type Snapshot = NonNullable<AgentPreview['before']>
const targetsOf = (ex: Snapshot['exercises'][number]): SetTarget[] => ex.setTargets ?? Array.from<unknown, SetTarget>({ length: ex.targetSets }, () => ({ weight: ex.targetWeight, reps: ex.targetReps }))
const setText = (set: SetTarget) => `${set.weight} kg × ${set.reps}`
const setKey = (set?: SetTarget) => set ? [set, ...(set.drops ?? [])].map(setText).join('|') : ''
function SetCell({ set, changed }: { set?: SetTarget; changed?: boolean }) {
 return <td data-changed={changed ? 'true' : undefined}>{set ? <><span>{setText(set)}</span>{set.drops?.map((drop, d) => <span className="agent-drop" key={d}>{L('drop')} {d + 1} · {setText(drop)}</span>)}</> : '—'}</td>
}
// Every trusted set and drop target stays fully visible before Apply; nothing here is clamped.
function RoutineDiff({ before, after, context }: { before?: Snapshot; after?: Snapshot; context?: AgentContext }) {
 const ids = [...new Set([...(after?.exercises ?? []), ...(before?.exercises ?? [])].map(ex => ex.exerciseId))]
 return <div className="agent-diff">{ids.map(id => {
  const b = before?.exercises.find(ex => ex.exerciseId === id), a = after?.exercises.find(ex => ex.exerciseId === id)
  const bt = b ? targetsOf(b) : [], at = a ? targetsOf(a) : []
  const compare = !!before && !!after
  return <section className="agent-diff-ex" key={id}><h3>{context?.catalog.find(e => e.id === id)?.name ?? `#${id}`}</h3><table className={compare ? 'is-compare' : undefined}><thead><tr><th scope="col">{L('set')}</th>{before && <th scope="col">{L('before')}</th>}{after && <th scope="col">{L('after')}</th>}</tr></thead><tbody>{Array.from({ length: Math.max(bt.length, at.length) }, (_, i) => <tr key={i}><th scope="row">{i + 1}</th>{before && <SetCell set={bt[i]} />}{after && <SetCell set={at[i]} changed={compare && setKey(bt[i]) !== setKey(at[i])} />}</tr>)}<tr className="agent-diff-rest"><th scope="row">{L('rest')}</th>{before && <td>{b ? `${b.restSeconds}${L('seconds')}` : '—'}</td>}{after && <td data-changed={compare && b?.restSeconds !== a?.restSeconds ? 'true' : undefined}>{a ? `${a.restSeconds}${L('seconds')}` : '—'}</td>}</tr></tbody></table></section>
 })}</div>
}
