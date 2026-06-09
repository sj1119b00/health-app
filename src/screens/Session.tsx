import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, SessionEntry, SetRecord } from '../types'
import { getRoutine, listExercises, getLatestSession, addSession, saveRoutine } from '../repo'
import { suggestNextTargets, type Suggestion } from '../logic/suggest'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'

type Phase = 'loading' | 'start' | 'active'

interface WorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
  sets: (SetRecord | null)[]
}

export default function Session() {
  const { routineId } = useParams()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>('loading')
  const [routine, setRoutine] = useState<Routine | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [targets, setTargets] = useState<number[]>([]) // 운동별 확정 무게(시작 화면 편집)
  const [work, setWork] = useState<WorkEntry[]>([])

  const timer = useRestTimer(() => { playBeep(); vibrate() })

  const exById = useMemo(() => {
    const m: Record<number, Exercise> = {}
    exercises.forEach((e) => { if (e.id != null) m[e.id] = e })
    return m
  }, [exercises])

  useEffect(() => {
    void (async () => {
      const r = await getRoutine(Number(routineId))
      const exs = await listExercises()
      if (!r) { navigate('/'); return }
      const last = await getLatestSession(r.id!)
      const byId: Record<number, Exercise> = {}
      exs.forEach((e) => { if (e.id != null) byId[e.id] = e })
      const sugg = suggestNextTargets(r, last ?? null, byId)
      setRoutine(r); setExercises(exs); setSuggestions(sugg)
      setTargets(sugg.map((s) => s.suggestedWeight))
      setPhase('start')
    })()
  }, [routineId, navigate])

  function startWorkout() {
    if (!routine) return
    unlockAudio()
    setWork(routine.exercises.map((re, i) => ({
      exerciseId: re.exerciseId,
      targetWeight: targets[i],
      targetReps: re.targetReps,
      targetSets: re.targetSets,
      restSeconds: re.restSeconds,
      sets: Array(re.targetSets).fill(null),
    })))
    setPhase('active')
  }

  function setSet(ei: number, si: number, rec: SetRecord | null, startRest: boolean) {
    setWork((w) => {
      const next = w.slice()
      const sets = next[ei].sets.slice()
      sets[si] = rec
      next[ei] = { ...next[ei], sets }
      return next
    })
    if (startRest && rec) timer.start(work[ei].restSeconds)
  }

  function checkDone(ei: number, si: number) {
    const e = work[ei]
    setSet(ei, si, { status: 'done', weight: e.targetWeight, reps: e.targetReps }, true)
  }

  function modify(ei: number, si: number, weight: number, reps: number) {
    setSet(ei, si, { status: 'modified', weight, reps }, true)
  }

  function skipFromHere(ei: number, si: number) {
    setWork((w) => {
      const next = w.slice()
      const sets = next[ei].sets.slice()
      for (let k = si; k < sets.length; k++) {
        if (!sets[k]) sets[k] = { status: 'skipped', weight: 0, reps: 0 }
      }
      next[ei] = { ...next[ei], sets }
      return next
    })
  }

  async function finish() {
    if (!routine) return
    const entries: SessionEntry[] = work.map((e) => ({
      exerciseId: e.exerciseId,
      targetWeight: e.targetWeight,
      targetReps: e.targetReps,
      targetSets: e.targetSets,
      sets: finalizeSets(e.sets),
    }))
    await addSession({
      routineId: routine.id!,
      date: new Date().toISOString(),
      entries,
      note: '',
    })
    // 확정한 무게를 루틴 기준값으로 갱신(명세 §5: 루틴의 갱신된 기준값).
    await saveRoutine({
      ...routine,
      exercises: routine.exercises.map((re, i) => ({ ...re, targetWeight: targets[i] })),
    })
    navigate('/')
  }

  if (phase === 'loading' || !routine) return <div>불러오는 중…</div>

  if (phase === 'start') {
    return (
      <div>
        <h1>{routine.name} 시작</h1>
        {routine.exercises.map((re, i) => {
          const ex = exById[re.exerciseId]
          const s = suggestions[i]
          const weighted = ex?.equipment !== 'bodyweight'
          return (
            <div className="card" key={i}>
              <strong>{ex?.name ?? '(운동)'}</strong>
              {s.lastSets && (
                <div className="muted">
                  지난번: {s.lastTargetWeight ? `${s.lastTargetWeight}kg ` : ''}
                  {s.lastSets.map((x) => (x.status === 'skipped' ? '—' : x.reps)).join('/')}회
                </div>
              )}
              <div className="row">
                {weighted ? (
                  <label>무게(kg){s.raised && <span className="muted"> · 올림 제안</span>}
                    <input type="number" value={targets[i]}
                      onChange={(e) => setTargets((t) => t.map((v, k) => (k === i ? Number(e.target.value) : v)))} />
                  </label>
                ) : <span className="muted">맨몸 · 횟수만</span>}
                <span className="muted">{re.targetReps}회 × {re.targetSets}세트</span>
              </div>
            </div>
          )
        })}
        <div className="row">
          <button className="primary" onClick={startWorkout}>운동 시작</button>
          <button onClick={() => navigate('/')}>취소</button>
        </div>
      </div>
    )
  }

  // active
  return (
    <div>
      <h1>{routine.name}</h1>
      {timer.running && (
        <div className="card">
          <div className="row">
            <strong>휴식 {timer.secondsLeft}s</strong>
            <button onClick={timer.skip}>스킵</button>
            <button onClick={() => timer.addTime(30)}>+30s</button>
          </div>
        </div>
      )}
      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        return (
          <div className="card" key={ei}>
            <div className="row">
              <strong>{ex?.name ?? '(운동)'}</strong>
              <span className="muted">{weighted ? `${e.targetWeight}kg ` : ''}{e.targetReps}×{e.targetSets}</span>
            </div>
            {e.sets.map((set, si) => (
              <SetRow key={si} index={si} set={set} weighted={weighted}
                targetWeight={e.targetWeight} targetReps={e.targetReps}
                onDone={() => checkDone(ei, si)}
                onModify={(w, r) => modify(ei, si, w, r)}
                onSkip={() => skipFromHere(ei, si)} />
            ))}
          </div>
        )
      })}
      <div className="row">
        <button className="primary" onClick={() => void finish()}>운동 종료</button>
      </div>
    </div>
  )
}

function SetRow(props: {
  index: number
  set: SetRecord | null
  weighted: boolean
  targetWeight: number
  targetReps: number
  onDone: () => void
  onModify: (weight: number, reps: number) => void
  onSkip: () => void
}) {
  const { index, set, weighted, targetWeight, targetReps, onDone, onModify, onSkip } = props
  const [open, setOpen] = useState(false)
  const [w, setW] = useState(targetWeight)
  const [r, setR] = useState(targetReps)

  if (set) {
    const label = set.status === 'done' ? `✓ ${weighted ? set.weight + 'kg ' : ''}${set.reps}회`
      : set.status === 'modified' ? `✎ ${weighted ? set.weight + 'kg ' : ''}${set.reps}회`
      : '— 스킵'
    return <div className="set-row"><span>{index + 1}</span><span className="muted" style={{ gridColumn: 'span 3' }}>{label}</span></div>
  }

  if (open) {
    return (
      <div className="set-row" style={{ gridTemplateColumns: '24px 1fr 1fr auto' }}>
        <span>{index + 1}</span>
        {weighted
          ? <input type="number" value={w} onChange={(e) => setW(Number(e.target.value))} />
          : <span className="muted">맨몸</span>}
        <input type="number" value={r} onChange={(e) => setR(Number(e.target.value))} />
        <button onClick={() => onModify(weighted ? w : 0, r)}>기록</button>
      </div>
    )
  }

  return (
    <div className="set-row">
      <input type="checkbox" onChange={(e) => { if (e.target.checked) onDone() }} />
      <span className="muted">목표대로</span>
      <button onClick={() => setOpen(true)}>수정</button>
      <button onClick={onSkip}>스킵</button>
    </div>
  )
}
