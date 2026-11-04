import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import { CoachController, type Connection, type Provider } from '../ai/controller'
import { aiText as L, coachTitle, coachError, connectionReason } from '../ai/copy'
import { listExercises } from '../repo'
import type { Exercise } from '../types'
import '../ai/coach.css'

export default function AICoach({ provider = nativeProvider }: { provider?: Provider }) {
 const [, redraw] = useState(0)
 const [controller] = useState(() => new CoachController(provider, () => redraw(n => n + 1)))
 const [connection, setConnection] = useState<Connection>()
 const [models, setModels] = useState<{ slug: string; displayName: string }[]>([])
 const [catalog, setCatalog] = useState<Exercise[]>([])
 const [input, setInput] = useState('')
 const [error, setError] = useState('')
 const [welcome, setWelcome] = useState(false)
 const [connecting, setConnecting] = useState(false)
 const s = controller.state
 async function refresh() {
  const c = await provider.getChatGPTConnection(); setConnection(c)
  if (c.connected && c.planEnabled) {
   const available = await provider.listChatGPTModels(); setModels(available)
   if (!available.some(m => m.slug === controller.state.model)) controller.update({ model: available[0]?.slug || '' })
  } else setModels([])
 }
 useEffect(() => {
  let active = true
  void Promise.all([provider.getChatGPTConnection(), listExercises()]).then(async ([c, exercises]) => {
   if (!active) return
   setConnection(c); setCatalog(exercises)
   if (c.connected && c.planEnabled) {
    const available = await provider.listChatGPTModels()
    if (!active) return
    setModels(available)
    if (!available.some(m => m.slug === controller.state.model)) controller.update({ model: available[0]?.slug || '' })
   }
  }).catch(e => { if (active) setError(coachError(e)) })
  return () => { active = false; controller.cancel() }
 }, [controller, provider])
 async function run(action: () => Promise<unknown>) { setError(''); try { await action() } catch (e) { setError(coachError(e)) } }
 async function connect() {
  setConnecting(true)
  try { const c = await provider.connectChatGPT(); setConnection(c); if (c.connected && c.planEnabled && !controller.state.welcomed) { setWelcome(true); controller.update({ welcomed: true }) }; await refresh() } finally { setConnecting(false) }
 }
 async function disconnect() { try { await controller.disconnect() } finally { await refresh() } }
 async function send(intent: 'start' | 'answer' | 'clarify' | 'revise', value = input) {
  await controller.send(intent, value)
  setInput('')
 }
 const ready = !!connection?.supported && !!connection?.connected && !!connection.planEnabled && s.consent && !!s.model && !controller.busy
 const applied = !!s.draft && s.applied === JSON.stringify(s.draft)
 return <div className="ai-coach">
  <h1>{coachTitle()}</h1>
  <p className="muted">{L("Your routines and logs work without linking. Subscription connection only; no API keys or separate API billing.")}</p>
  <section className="card" aria-label={L("ChatGPT connection")}>
   <h2>ChatGPT</h2>
   <p>{connection?.connected ? L("Connected") : L("Not connected")}</p>
   {connection?.reason && <p role="status">{connectionReason(connection)}</p>}
   {!connection?.connected ? <button disabled={!connection?.supported || connecting} onClick={() => void run(connect)}>{L("Connect ChatGPT")}</button> : <button disabled={connecting} onClick={() => void run(disconnect)}>{L("Disconnect")}</button>}
   <p className="small-muted">{L("Disconnecting, being offline, or reaching usage limits keeps records and drafts on this device. Release connection may be gated pending service eligibility verification.")}</p>
   {welcome && <p role="status">{L("ChatGPT subscription linked. Select a model below. Fitness data is only sent after separate consent.")}</p>}
   {connection?.supported && connection.connected && connection.planEnabled && <><label>{L("Model")}<select value={s.model} onChange={e => controller.update({ model: e.target.value })} disabled={controller.busy}>{models.map(m => <option value={m.slug} key={m.slug}>{m.displayName}</option>)}</select></label><p>Using ChatGPT plan · <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">{L("Manage usage")}</a></p></>}
  </section>
  <section className="card">
   <h2>{L("Fitness data transfer consent")}</h2>
   <p>{L("Consultations, revisions and daily advice send the full exercise catalog, routines, workout history (all sets, drop sets and workout notes), body metrics and fitness profile (goal, height, weight, age, sex) to OpenAI. Authentication, backups and unrelated settings are excluded. Check notes for sensitive information. Chat and drafts are saved on this device. Oversized history is rejected, never silently truncated.")}</p>
   <label className="ai-toggle"><input type="checkbox" checked={s.consent} onChange={e => { controller.cancel(); controller.update({ consent: e.target.checked, ...(!e.target.checked ? { autoDaily: false } : {}) }) }} />{L("I consent to transfer my fitness data to OpenAI")}</label>
  </section>
  {error && <p role="alert" className="ai-error">{error}</p>}
  {!s.messages.length && <section className="card">
   <h2>{L("Start your consultation")}</h2>
   <p>{L("AI adapts approximately 4–5 questions to your answers. Share height, weight, experience, and current exercise loads and reps. “Unknown” is fine. Bodyweight alone does not establish a training load; no maximal-load tests.")}</p>
   <button className="primary" disabled={!ready} onClick={() => void run(() => send('start', ''))}>{L("Start consultation")}</button>
  </section>}
  {!!s.messages.length && <section className="card">
   <h2>{L("Conversation")} · {s.answers}/5</h2>
   <div role="log" aria-label={L("Consultation messages")} aria-live="polite">{s.messages.map((m, i) => <p key={i} className={`ai-message ai-${m.role}`}><strong>{m.role === 'user' ? L("You") : 'AI'}</strong><br />{m.text}</p>)}</div>
   {s.pending && <div className="ai-choices" aria-label={s.pending.text}>{s.pending.choices.map((choice, i) => <button key={i} disabled={!ready} onClick={() => void run(() => send('answer', choice))}>{choice}</button>)}</div>}
  </section>}
  {(s.pending || s.draft) && <section className="card">
   <label htmlFor="ai-input">{L("Answer or revision request")}</label>
   <textarea id="ai-input" value={input} maxLength={10000} onChange={e => setInput(e.target.value)} />
   <div className="ai-actions"><button className="primary" disabled={!ready || !input.trim()} onClick={() => void run(() => send(s.draft ? 'revise' : 'answer'))}>{s.draft ? L("Revise draft") : L("Send answer")}</button>{s.pending && <button disabled={!ready || !input.trim()} onClick={() => void run(() => send('clarify'))}>{L("Ask for clarification")}</button>}</div>
   <p className="small-muted">{connection?.planEnabled && 'Using ChatGPT plan · '}{L("Clarifications do not count as answers.")}</p>
  </section>}
  {controller.busy && <p role="status">{L("Waiting for response…")} <button onClick={() => controller.cancel()}>{L("Cancel")}</button></p>}
  {s.draft && <section className="card" aria-label={L("Routine draft")}>
   <h2>{L("Routine draft · not yet applied")}</h2>
   <p>{s.draft.reason}</p><p>{s.draft.schedule}</p>
   {s.draft.routines.map((r, ri) => <div key={ri}><h3>{r.name}</h3>{r.exercises.map((e, ei) => <div className="ai-exercise" key={ei}><strong>{catalog.find(c => c.id === e.exerciseId)?.name || `#${e.exerciseId}`}</strong><p>{e.targetSets} × {e.targetReps} · {e.targetWeight === null ? L("Unknown load") : `${e.targetWeight} kg`} · {L("Rest")} {e.restSeconds}s</p><p>{e.loadNote}</p>{<label>{L("Your confirmed starting load (kg)")}<input type="number" min="0" max="500" step="0.25" value={e.targetWeight ?? ''} disabled={controller.applying} placeholder={L("Unknown — confirm before applying")} onChange={event => { const value = event.target.value; if (value && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 500)) return; const draft = structuredClone(s.draft!); draft.routines[ri].exercises[ei].targetWeight = value === '' ? null : Number(value); controller.update({ draft, applied: undefined }) }} /></label>}</div>)}</div>)}
   <p>{L("Only adds new routines; existing routines are never changed. Confirm unknown loads safely yourself first. Consult a professional about health concerns.")}</p>
   <button className="primary" disabled={applied || controller.busy || controller.applying} onClick={() => void run(() => controller.apply())}>{applied ? L("Applied") : L("Apply as new routines")}</button>
  </section>}
  {s.consulted && <section className="card"><h2>{L("Daily advice")}</h2>
   <label className="ai-toggle"><input type="checkbox" checked={s.showDaily} onChange={e => controller.update({ showDaily: e.target.checked })} />{L("Show daily advice card on Home")}</label>
   <label className="ai-toggle"><input type="checkbox" checked={s.autoDaily} disabled={!s.consent} onChange={e => controller.update({ autoDaily: e.target.checked })} />{L("Allow automatic transfer and refresh for new dates or changed fitness data")}</label>
   <p>{L("Automatic refresh is off by default. It only runs when linked, consented and the card is enabled.")}</p>
  </section>}
 </div>
}
