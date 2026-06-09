import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, SessionEntry, SetRecord } from '../types'
import { getRoutine, listExercises, getLatestSession, addSession, saveRoutine } from '../repo'
import { suggestNextTargets, type Suggestion } from '../logic/suggest'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import NumberField from '../components/NumberField'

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

  if (phase === 'loading' || !routine) return <div className="app-loading muted">불러오는 중…</div>

  if (phase === 'start') {
    return (
      <div>
        <div className="topbar">
          <h1>{routine.name}</h1>
          <button className="ghost" onClick={() => navigate('/')}>취소</button>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>오늘 목표를 확인하고 시작하세요. 무게는 바로 고칠 수 있어요.</p>

        {routine.exercises.map((re, i) => {
          const ex = exById[re.exerciseId]
          const s = suggestions[i]
          const weighted = ex?.equipment !== 'bodyweight'
          return (
            <div className="card" key={i}>
              <div className="between" style={{ marginBottom: weighted ? 10 : 0 }}>
                <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                {s.raised && <span className="badge">무게 올림 제안</span>}
              </div>
              {s.lastSets && (
                <div className="small-muted" style={{ marginBottom: 10 }}>
                  지난번 {s.lastTargetWeight ? `${s.lastTargetWeight}kg ` : ''}
                  {s.lastSets.map((x) => (x.status === 'skipped' ? '—' : x.reps)).join('/')}회
                </div>
              )}
              <div className="row">
                {weighted ? (
                  <label className="field">무게(kg)
                    <NumberField decimal value={targets[i]}
                      onChange={(n) => setTargets((t) => t.map((v, k) => (k === i ? n : v)))} />
                  </label>
                ) : <span className="muted">맨몸 · 횟수만</span>}
                <span className="muted">{re.targetReps}회 × {re.targetSets}세트</span>
              </div>
            </div>
          )
        })}

        <div className="spacer" />
        <button className="primary block" onClick={startWorkout}>운동 시작</button>
      </div>
    )
  }

  // active
  const totalSets = work.reduce((a, e) => a + e.targetSets, 0)
  const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)

  return (
    <div>
      <div className="topbar">
        <h1>{routine.name}</h1>
        <span className="muted">{doneSets}/{totalSets} 세트</span>
      </div>

      {timer.running && (
        <div className="timer">
          <span className="t">{timer.secondsLeft}s</span>
          <button onClick={() => timer.addTime(30)}>+30초</button>
          <button onClick={timer.skip}>건너뛰기</button>
        </div>
      )}

      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        return (
          <div className="card" key={ei}>
            <div className="between" style={{ marginBottom: 6 }}>
              <span className="title-lg">{ex?.name ?? '(운동)'}</span>
              <span className="small-muted">{weighted ? `${e.targetWeight}kg · ` : ''}{e.targetReps}회 × {e.targetSets}세트</span>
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

      <div className="spacer" />
      <button className="primary block" onClick={() => void finish()}>운동 종료</button>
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
    const label = set.status === 'skipped'
      ? <span className="skip-label">— 건너뜀</span>
      : (
        <span className={set.status === 'done' ? 'done-label' : 'muted'}>
          {set.status === 'done' ? '✓' : '✎'} {weighted ? `${set.weight}kg ` : ''}{set.reps}회
        </span>
      )
    return <div className="set"><span className="setnum">{index + 1}</span>{label}</div>
  }

  if (open) {
    return (
      <div className="set">
        <span className="setnum">{index + 1}</span>
        <div className="row" style={{ gridColumn: '2 / -1' }}>
          {weighted && (
            <label className="field">kg<NumberField decimal value={w} onChange={setW} /></label>
          )}
          <label className="field">횟수<NumberField value={r} onChange={setR} /></label>
          <button className="primary small" onClick={() => onModify(weighted ? w : 0, r)}>기록</button>
        </div>
      </div>
    )
  }

  return (
    <div className="set">
      <span className="setnum">{index + 1}</span>
      <button className="checkbtn" onClick={onDone}>✓ 완료</button>
      <button className="small" onClick={() => setOpen(true)}>수정</button>
      <button className="small" onClick={onSkip}>건너뛰기</button>
    </div>
  )
}
