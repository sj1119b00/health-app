import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, SessionEntry, SetRecord } from '../types'
import { getRoutine, listExercises, addSession, saveRoutine } from '../repo'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import NumberField from '../components/NumberField'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import { getDemoRoutineId } from '../lib/demo'

// 사용법 체험: 어제 기록 → 오늘 세트 체크 → 기록 저장을 실제 화면으로 보여준다.
const DEMO_TOUR: CoachStep[] = [
  {
    title: '사용법 체험 🧪',
    body: '체험 루틴이에요. 여기서 오늘 목표를 확인하고 운동을 시작해요. 무게는 직접 고칠 수 있어요.',
  },
  {
    target: 'start-workout',
    title: '직접 해보세요!',
    body: '운동 시작을 누르고, 세트를 마칠 때마다 ✓를 눌러보세요. 마지막에 운동 종료를 누르면 오늘 기록이 저장돼요.',
  },
]

const SESSION_TOUR: CoachStep[] = [
  {
    target: 'set-check',
    title: '세트 완료 체크',
    body: '한 세트를 마치면 ✓를 누르세요. 실제로 한 무게·횟수가 목표와 다르면 숫자를 고친 뒤 체크하면 그대로 기록돼요. 체크하면 휴식 타이머가 자동으로 시작돼요.',
  },
  {
    target: 'set-skip',
    title: '건너뛰기',
    body: '남은 세트를 못 하겠으면 이 버튼을 누르면 돼요. 이 세트부터 끝까지 건너뛴 것으로 기록돼요.',
  },
  {
    target: 'finish',
    title: '운동 종료',
    body: '운동을 마치면 눌러서 기록을 저장하세요. 이렇게 모든 운동이 자동으로 기록돼요.',
  },
]

type Phase = 'loading' | 'start' | 'active'

interface WorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
  sets: (SetRecord | null)[]
}

// 진행 중인 운동을 기기에 저장 → 앱을 닫았다 열어도 이어서 한다.
const ACTIVE_KEY = 'health:activeSession'
interface ActiveState { routineId: number; targets: number[]; work: WorkEntry[]; restEndsAt: number | null }
function loadActive(): ActiveState | null {
  try { const v = localStorage.getItem(ACTIVE_KEY); return v ? (JSON.parse(v) as ActiveState) : null } catch { return null }
}
function saveActive(s: ActiveState) { try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(s)) } catch { /* 용량 초과 등 무시 */ } }
function clearActive() { try { localStorage.removeItem(ACTIVE_KEY) } catch { /* 무시 */ } }

export default function Session() {
  const { routineId } = useParams()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>('loading')
  const [routine, setRoutine] = useState<Routine | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [targets, setTargets] = useState<number[]>([])
  const [work, setWork] = useState<WorkEntry[]>([])

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    // 다른 앱(유튜브 등)을 보는 중이면 시스템 알림으로 알린다. 탭하면 앱 복귀.
    if (document.visibilityState === 'hidden') void notifyRestDone()
  })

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
      setRoutine(r); setExercises(exs)

      // 저장된 진행 상태가 있으면 이어서
      const saved = loadActive()
      if (saved && saved.routineId === r.id) {
        setTargets(saved.targets)
        setWork(saved.work)
        setPhase('active')
        if (saved.restEndsAt) timer.resume(saved.restEndsAt)
        return
      }

      setTargets(r.exercises.map((re) => re.targetWeight))
      setPhase('start')
    })()
    // timer.resume는 안정적(useCallback). 마운트 시 1회만 실행.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routineId, navigate])

  // 진행 상태 저장
  useEffect(() => {
    if (phase !== 'active' || !routine?.id) return
    saveActive({ routineId: routine.id, targets, work, restEndsAt: timer.endsAt })
  }, [phase, routine, targets, work, timer.endsAt])

  // 알림을 탭하지 않고 앱으로 돌아온 경우 트레이에 남은 휴식 끝 알림 정리
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void clearRestNotification()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  function startWorkout() {
    if (!routine) return
    unlockAudio()
    requestNotifyPermission() // 휴식 끝 알림용. 거부해도 앱은 그대로 동작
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

  // 체크 전에 입력한 무게/횟수로 기록. 목표와 같으면 done, 다르면 modified.
  function record(ei: number, si: number, weight: number, reps: number) {
    const e = work[ei]
    const status = weight === e.targetWeight && reps === e.targetReps ? 'done' : 'modified'
    setSet(ei, si, { status, weight, reps }, true)
  }

  function undo(ei: number, si: number) {
    setSet(ei, si, null, false)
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
    await addSession({ routineId: routine.id!, date: new Date().toISOString(), entries, note: '' })
    await saveRoutine({
      ...routine,
      exercises: routine.exercises.map((re, i) => ({ ...re, targetWeight: targets[i] })),
    })
    clearActive()
    navigate('/')
  }

  function quit() {
    clearActive()
    navigate('/')
  }

  if (phase === 'loading' || !routine) return <p className="muted">불러오는 중…</p>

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
          const weighted = ex?.equipment !== 'bodyweight'
          return (
            <div className="card" key={i}>
              <div className="between" style={{ marginBottom: 10 }}>
                <span className="title-lg">{ex?.name ?? '(운동)'}</span>
              </div>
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
        <button className="primary block" data-tour="start-workout" onClick={startWorkout}>운동 시작</button>

        {routine.id === getDemoRoutineId() && <CoachMarks always tourId="demo-start" steps={DEMO_TOUR} />}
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
                onRecord={(w, r) => record(ei, si, w, r)}
                onUndo={() => undo(ei, si)}
                onSkip={() => skipFromHere(ei, si)} />
            ))}
          </div>
        )
      })}

      <div className="spacer" />
      <button className="primary block" data-tour="finish" onClick={() => void finish()}>운동 종료</button>
      <div className="spacer" />
      <button className="ghost block" onClick={quit}>저장하지 않고 나가기</button>

      <CoachMarks tourId="session" steps={SESSION_TOUR} />
    </div>
  )
}

function SetRow(props: {
  index: number
  set: SetRecord | null
  weighted: boolean
  targetWeight: number
  targetReps: number
  onRecord: (weight: number, reps: number) => void
  onUndo: () => void
  onSkip: () => void
}) {
  const { index, set, weighted, targetWeight, targetReps, onRecord, onUndo, onSkip } = props
  const [w, setW] = useState(targetWeight)
  const [r, setR] = useState(targetReps)

  if (set) {
    return (
      <div className="set">
        <span className="setnum">{index + 1}</span>
        <div className="setbody">
          {set.status === 'skipped'
            ? <span className="skip-label">건너뜀</span>
            : <span className="done-label">✓ {weighted ? `${set.weight}kg ` : ''}{set.reps}회</span>}
          <button className="ghost undo" onClick={onUndo}>되돌리기</button>
        </div>
      </div>
    )
  }

  return (
    <div className="set">
      <span className="setnum">{index + 1}</span>
      <div className="setbody">
        {weighted && (
          <span className="num"><NumberField decimal ariaLabel="무게" value={w} onChange={setW} /></span>
        )}
        <span className="num"><NumberField ariaLabel="횟수" value={r} onChange={setR} /></span>
        <button className="checkbtn" data-tour="set-check" aria-label="이 세트 완료" onClick={() => onRecord(weighted ? w : 0, r)}>✓</button>
        <button className="skipbtn" data-tour="set-skip" onClick={onSkip}>건너뛰기</button>
      </div>
    </div>
  )
}
