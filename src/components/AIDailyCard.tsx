import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import * as nativeProvider from '../lib/chatgptNative'
import { CoachController, type Provider } from '../ai/controller'
import { aiText as L, coachError } from '../ai/copy'
import { loadCoach } from '../ai/storage'
import { listExercises } from '../repo'
import { collectContext } from '../ai/domain'
import '../ai/coach.css'
export default function AIDailyCard({ provider = nativeProvider }: { provider?: Provider }) {
 const navigate = useNavigate()
 const catalog = useLiveQuery(listExercises, [], [])
 const [, redraw] = useState(0)
 const [controller] = useState(() => new CoachController(provider, () => redraw(n => n + 1)))
 const [error, setError] = useState('')
 const [linked, setLinked] = useState(false)
 const s = controller.state
 const enabled = s.consulted && s.consent && s.showDaily
 const fingerprint = useLiveQuery(async () => enabled ? JSON.stringify(await collectContext()) : '', [enabled], '')
 useEffect(() => {
  const sync = () => { controller.cancel(); controller.state = loadCoach(); redraw(n => n + 1) }
  window.addEventListener('storage', sync)
  return () => { window.removeEventListener('storage', sync); controller.cancel() }
 }, [controller])
 useEffect(() => {
  let active = true
  // Wait for the live context's first result: hydrating its fingerprint must not
  // cancel an attempt that has already persisted its deduplication key.
  if (enabled && fingerprint) void provider.getChatGPTConnection().then(c => {
   if (!active) return
   setLinked(c.supported && c.connected && c.planEnabled)
   if (c.supported && c.connected && c.planEnabled && controller.state.autoDaily) void controller.daily(true).catch(e => { if (active) setError(coachError(e)) })
  }).catch(e => { if (active) setError(coachError(e)) })
  return () => { active = false; controller.cancel() }
 }, [enabled, fingerprint, controller, provider])
 if (!enabled || (!linked && !s.daily)) return null
 return <section className="card ai-daily-card" aria-label={L("Daily advice")}>
  <h2>{L("Daily advice")}</h2>
  {s.daily ? <><p>{s.daily.plan.reason}</p><p>{s.daily.plan.schedule}</p>{s.daily.plan.routines.map((r, i) => <div key={i}><h3>{r.name}</h3>{r.exercises.map((e, j) => <div className="ai-exercise" key={j}><strong>{catalog.find(c => c.id === e.exerciseId)?.name || `#${e.exerciseId}`}</strong><p>{e.targetSets} × {e.targetReps} · {e.targetWeight === null ? L("Unknown load") : `${e.targetWeight} kg`} · {L("Rest")} {e.restSeconds}s</p><p>{e.loadNote}</p></div>)}</div>)}<button onClick={() => { controller.update({ draft: structuredClone(s.daily!.plan), applied: undefined }); navigate('/ai-coach') }}>{L("Review today’s suggestion as a draft")}</button><p>{L("Review and explicitly apply as new routines. Existing routines are preserved.")}</p></> : <p>{L("Refresh from your prior consultation and new workout records without restarting the interview.")}</p>}
  <p className="small-muted">{linked && 'Using ChatGPT plan · '}{s.autoDaily ? L("Automatic refresh enabled") : L("Manual refresh only · automatic transfer off")}</p>
  {error && <p role="alert">{error}</p>}
  <button disabled={!linked || controller.busy} onClick={() => { setError(''); void controller.daily(false).catch(e => setError(coachError(e))) }}>{L("Refresh daily advice")}</button>
  <p><Link to="/ai-coach">{L("View consultation and draft")}</Link></p>
 </section>
}
