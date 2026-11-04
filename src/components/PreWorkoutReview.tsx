import { useEffect, useRef, useState } from 'react'
import './pre-workout-review.css'
import { aiText } from '../ai/copy'
import * as native from '../lib/chatgptNative'
import { reviewPreWorkout, applyTrainerChanges, authorizeTrainerApply, type PreWorkoutContext, type TrainerChange } from '../ai/preWorkout'
import { getCoachAccessRevision } from '../ai/storage'
import type { ActiveWorkEntry } from '../lib/activeWorkout'
export default function PreWorkoutReview({ context, onLegacy, onStart }: { context: PreWorkoutContext; onLegacy: () => void; onStart: (entries: ActiveWorkEntry[], unchanged: boolean) => void }) {
 const [result, setResult] = useState<TrainerChange[] | null>(null)
 const [error, setError] = useState(false)
 const [attempt, setAttempt] = useState(0)
 const [selected, setSelected] = useState<Set<number>>(new Set())
 const applying = useRef(false)
 const controller = useRef<AbortController | null>(null)
 useEffect(() => {
  const abort = new AbortController(); controller.current = abort
  const revision = getCoachAccessRevision()
  let preview: TrainerChange[] | null = null
  const invalidate = () => { if (!abort.signal.aborted) { abort.abort(); setError(true) } }
  const checkAccess = () => { if (getCoachAccessRevision() !== revision) invalidate() }
  const resume = () => { checkAccess(); if (!abort.signal.aborted && preview) void authorizeTrainerApply(preview).catch(invalidate) }
  const visible = () => { if (document.visibilityState === 'visible') resume() }
  window.addEventListener('gritset-coach', checkAccess)
  window.addEventListener('storage', checkAccess)
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', visible)
  void reviewPreWorkout(context, native, { signal: abort.signal }).then(r => {
   if (abort.signal.aborted) return
   if (r.kind === 'legacy') onLegacy()
   else if (r.kind === 'no_change') onStart(context.entries, true)
   else if ('changes' in r) { preview = r.changes; setResult(r.changes) }
  }).catch(() => { if (!abort.signal.aborted) setError(true) })
  return () => {
   abort.abort()
   window.removeEventListener('gritset-coach', checkAccess)
   window.removeEventListener('storage', checkAccess)
   window.removeEventListener('focus', resume)
   document.removeEventListener('visibilitychange', visible)
  }
  // Context and callbacks belong to this one selected-routine review, not render updates.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [attempt])
 const original = () => { controller.current?.abort(); onStart(context.entries, false) }
 const fmt = (d?: { weight: number; reps: number }) => d ? `${d.weight} kg × ${d.reps}` : '—'
 const apply = () => { if (applying.current || !result) return; applying.current = true; void authorizeTrainerApply(result).then(() => { if (!controller.current?.signal.aborted) onStart(applyTrainerChanges(context.entries, result, selected), false) }).catch(() => setError(true)).finally(() => { applying.current = false }) }
 const retry = () => { setError(false); setResult(null); setSelected(new Set()); setAttempt(v => v + 1) }
 return <section className="card pwr" role="region" aria-label={aiText('AI trainer review')}>
  <h2>{aiText('AI trainer review')}</h2>
  {error ? <p className="pwr-alert" role="alert">{aiText('AI review failed. Start the original workout or retry.')}</p> : !result ? <p className="pwr-muted" role="status">{aiText('Reviewing your selected routine and recent records…')}</p> : <>
   <p className="pwr-muted">{aiText('Applies only to today. Saved routines and history stay unchanged.')}</p>
   <ul className="pwr-list">{result.map(c => {
    const before = context.entries.find(e => e.exerciseId === c.exerciseId)
    const was = before ? before.drafts ?? before.sets.map(() => ({ weight: before.targetWeight, reps: before.targetReps })) : []
    return <li className="pwr-item" key={c.exerciseId}>
     <label className="pwr-pick"><input type="checkbox" checked={selected.has(c.exerciseId)} onChange={() => setSelected(prev => { const next = new Set(prev); if (next.has(c.exerciseId)) next.delete(c.exerciseId); else next.add(c.exerciseId); return next })} /><span>{context.catalog.find(e => e.id === c.exerciseId)?.name}</span></label>
     <table className="pwr-sets"><thead><tr><th scope="col"><span className="pwr-sr">#</span></th><th scope="col">{aiText('Before')}</th><th scope="col">{aiText('After')}</th></tr></thead>
      <tbody>{Array.from({ length: Math.max(was.length, c.targets.length) }, (_, i) => <tr key={i}><th scope="row">{i + 1}</th><td>{!before && i === 0 ? aiText('None (added exercise)') : fmt(was[i])}</td><td data-changed={fmt(was[i]) !== fmt(c.targets[i]) ? 'true' : undefined}>{fmt(c.targets[i])}</td></tr>)}</tbody>
     </table>
     <p className="pwr-reason">{c.reason}</p>
    </li>
   })}</ul>
  </>}
  <div className="pwr-actions">
   {error && <button className="primary" onClick={retry}>{aiText('Retry')}</button>}
   {result && !error && <button className="primary" disabled={selected.size === 0} onClick={apply}>{aiText('Apply selected and start')}</button>}
   <button onClick={original}>{aiText('Start original workout')}</button>
  </div>
 </section>
}
