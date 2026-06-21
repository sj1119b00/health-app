import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, SessionEntry, SetRecord } from '../types'
import { getRoutine, listExercises, addSession, saveRoutine } from '../repo'
import { finalizeSets } from '../logic/finalize'
import { formatElapsed } from '../lib/duration'
import { useRestTimer } from '../hooks/useRestTimer'
import { useElapsed } from '../hooks/useElapsed'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import { useRestEndNotification, restEndHaptic } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import Stepper from '../components/Stepper'
import NumberField from '../components/NumberField'
import FinishCard from '../components/FinishCard'
import RestTimerBar from '../components/RestTimerBar'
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
interface ActiveState { routineId: number; targets: number[]; work: WorkEntry[]; restEndsAt: number | null; startedAt?: number }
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
  // 운동 시작(운동 시작 버튼 누른) 시점. 총 운동 시간 계산·복원용.
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const elapsed = useElapsed(phase === 'active' ? startedAt : null)
  // 운동 종료 후 저장 성공 시 완료 화면(프레임 8)을 잠깐 보여주고 나서 이동한다.
  const [finished, setFinished] = useState<{ doneSets: number; totalVolume: number; durationSec?: number } | null>(null)

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    void restEndHaptic()
    // 다른 앱(유튜브 등)을 보는 중이면 시스템 알림으로 알린다. 탭하면 앱 복귀.
    if (document.visibilityState === 'hidden') void notifyRestDone()
  })
  // 휴식 시작 시 네이티브 로컬 알림 예약(웹에선 no-op).
  useRestEndNotification(timer.endsAt)
  useRestOverlay(timer.endsAt)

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
        setStartedAt(saved.startedAt ?? Date.now())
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
    saveActive({ routineId: routine.id, targets, work, restEndsAt: timer.endsAt, startedAt: startedAt ?? undefined })
  }, [phase, routine, targets, work, timer.endsAt, startedAt])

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
    setStartedAt(Date.now())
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
    const durationSec = startedAt != null ? Math.round((Date.now() - startedAt) / 1000) : undefined
    await addSession({ routineId: routine.id!, date: new Date().toISOString(), entries, note: '', durationSec })
    await saveRoutine({
      ...routine,
      exercises: routine.exercises.map((re, i) => ({ ...re, targetWeight: targets[i] })),
    })
    clearActive()
    // 완료 화면을 위한 요약(체크된 세트 수 · 총 볼륨)
    const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)
    const totalVolume = work.reduce(
      (a, e) => a + e.sets.reduce((s, set) => s + (set ? set.weight * set.reps : 0), 0),
      0,
    )
    setFinished({ doneSets, totalVolume: Math.round(totalVolume), durationSec })
  }

  function quit() {
    clearActive()
    navigate('/')
  }

  if (finished) {
    return (
      <FinishCard
        title={routine?.name ?? ''}
        doneSets={finished.doneSets}
        totalVolume={finished.totalVolume}
        durationSec={finished.durationSec}
        onHome={() => navigate('/')}
        onHistory={() => navigate('/history')}
      />
    )
  }

  if (phase === 'loading' || !routine) return <p className="muted">불러오는 중…</p>

  if (phase === 'start') {
    return (
      <div>
        <div className="row" style={{ marginBottom: 6 }}>
          <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/')}>‹</button>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>루틴 시작</span>
        </div>
        <h1 style={{ marginBottom: 3 }}>{routine.name}</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 18 }}>오늘의 목표 무게를 확인하고 시작해요</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {routine.exercises.map((re, i) => {
            const ex = exById[re.exerciseId]
            const weighted = ex?.equipment !== 'bodyweight'
            return (
              <div className="card" key={i} style={{ marginBottom: 0, padding: '14px 16px' }}>
                <div className="between">
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">{ex?.name ?? '(운동)'}</div>
                    <div className="small-muted" style={{ marginTop: 1 }}>{re.targetReps}회 × {re.targetSets}세트</div>
                  </div>
                  {weighted ? (
                    <Stepper
                      value={targets[i]}
                      onChange={(n) => setTargets((t) => t.map((v, k) => (k === i ? n : v)))}
                      step={2.5}
                      decimal
                      unit="kg"
                      ariaLabel={`${ex?.name ?? '운동'} 무게`}
                    />
                  ) : (
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', background: 'var(--surface-50)', borderRadius: 8, padding: '5px 10px', whiteSpace: 'nowrap', flex: '0 0 auto' }}>맨몸 · 횟수만</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="spacer" />
        <button className="primary block" data-tour="start-workout" onClick={startWorkout}>운동 시작</button>

        {routine.id === getDemoRoutineId() && <CoachMarks always tourId="demo-start" steps={DEMO_TOUR} />}
      </div>
    )
  }

  // active
  const totalSets = work.reduce((a, e) => a + e.targetSets, 0)
  const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0

  return (
    <div>
      <div className="between" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 10, minWidth: 0 }}>
          <button className="backbtn" aria-label="뒤로" onClick={quit}>‹</button>
          <div style={{ minWidth: 0 }}>
            <span className="title-lg">{routine.name}</span>
            <div className="num-font" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)', marginTop: 2 }}>⏱ {formatElapsed(elapsed)}<span style={{ color: 'var(--slate-400)', fontWeight: 600 }}> · 운동 중</span></div>
          </div>
        </div>
        <button className="dark small" data-tour="finish" onClick={() => void finish()}>운동 종료</button>
      </div>

      <div className="between" style={{ alignItems: 'baseline', marginBottom: 7 }}>
        <span className="small-muted">전체 진행</span>
        <span>
          <span className="num-font" style={{ fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>{doneSets}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--slate-400)' }}> / {totalSets} 세트</span>
        </span>
      </div>
      <div className="progressbar" style={{ marginBottom: 14 }}><span style={{ width: `${pct}%` }} /></div>

      {timer.running && (
        <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total}
          onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
      )}

      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        const done = e.sets.filter((s) => s != null).length
        return (
          <div className="card" key={ei}>
            <div className="between" style={{ marginBottom: 11 }}>
              <div style={{ minWidth: 0 }}>
                <div className="title-lg">{ex?.name ?? '(운동)'}</div>
                <div className="small-muted" style={{ marginTop: 1 }}>{weighted ? `목표 ${e.targetWeight}kg · ` : '맨몸 · '}{e.targetReps}회 × {e.targetSets}세트</div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', background: 'var(--surface-50)', borderRadius: 8, padding: '5px 9px', flex: '0 0 auto' }}>{done}/{e.targetSets}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {e.sets.map((set, si) => (
                <SetRow key={si} index={si} set={set} weighted={weighted}
                  targetWeight={e.targetWeight} targetReps={e.targetReps}
                  onRecord={(w, r) => record(ei, si, w, r)}
                  onUndo={() => undo(ei, si)}
                  onSkip={() => skipFromHere(ei, si)} />
              ))}
            </div>
          </div>
        )
      })}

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
    const skipped = set.status === 'skipped'
    return (
      <div className={`setrow-done${skipped ? ' skip' : ''}`}>
        <span className={`setdot ${skipped ? 'skip' : 'done'}`}>{skipped ? index + 1 : '✓'}</span>
        <span className={`setrow-label${skipped ? ' skip' : ''}`}>
          {skipped ? '건너뜀' : `${weighted ? `${set.weight}kg · ` : ''}${set.reps}회`}
        </span>
        <button className="setskip" onClick={onUndo}>되돌리기</button>
      </div>
    )
  }

  return (
    <div className="setrow-active">
      <span className="setdot active">{index + 1}</span>
      <div className="setrow-vals">
        {weighted ? (
          <>
            <span className="setval"><NumberField decimal value={w} onChange={setW} ariaLabel="무게" /><span className="u">kg</span></span>
            <span className="setval-x">×</span>
          </>
        ) : (
          <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>맨몸</span>
        )}
        <span className="setval"><NumberField value={r} onChange={setR} ariaLabel="횟수" /><span className="u">회</span></span>
      </div>
      <button className="setcheck" data-tour="set-check" aria-label="이 세트 완료" onClick={() => onRecord(weighted ? w : 0, r)}>✓</button>
      <button className="setskip" data-tour="set-skip" aria-label="이 세트부터 건너뛰기" onClick={onSkip}>건너뛰기</button>
    </div>
  )
}
