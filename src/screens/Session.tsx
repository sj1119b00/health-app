import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, Session as SessionRow, SessionEntry, SetRecord } from '../types'
import { getRoutine, listExercises, listAllSessions, addSession, saveRoutine } from '../repo'
import { finalizeSets } from '../logic/finalize'
import { formatElapsed } from '../lib/duration'
import { summarizeDone } from '../lib/setSummary'
import { useRestTimer } from '../hooks/useRestTimer'
import { useElapsed } from '../hooks/useElapsed'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import { useRestEndNotification, restEndHaptic } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import Stepper from '../components/Stepper'
import NumberField from '../components/NumberField'
import ExerciseMemo from '../components/ExerciseMemo'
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
  /** 세트별 현재 입력값(체크 전 포함). sets와 같은 길이. 나갔다 와도 유지. */
  drafts?: { weight: number; reps: number }[]
  /** 운동별 메모(선택). */
  note?: string
}

// 진행 중인 운동을 기기에 저장 → 앱을 닫았다 열어도 이어서 한다.
const ACTIVE_KEY = 'health:activeSession'
interface ActiveState { routineId: number; targets: number[]; work: WorkEntry[]; restEndsAt: number | null; startedAt?: number }
function loadActive(): ActiveState | null {
  try { const v = localStorage.getItem(ACTIVE_KEY); return v ? (JSON.parse(v) as ActiveState) : null } catch { return null }
}
function saveActive(s: ActiveState) { try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(s)) } catch { /* 용량 초과 등 무시 */ } }
function clearActive() { try { localStorage.removeItem(ACTIVE_KEY) } catch { /* 무시 */ } }

/** 운동별 '지난번 기록' = 그 운동을 마지막으로 한 세션의 세트들(루틴 무관). */
function computeLastByExercise(sessions: SessionRow[]): Record<number, SetRecord[]> {
  const lastDate: Record<number, string> = {}
  const map: Record<number, SetRecord[]> = {}
  for (const s of sessions) {
    for (const e of s.entries) {
      if (!lastDate[e.exerciseId] || s.date > lastDate[e.exerciseId]) {
        lastDate[e.exerciseId] = s.date
        map[e.exerciseId] = e.sets
      }
    }
  }
  return map
}

/** 저장된(또는 옛) work에 drafts가 없으면 목표값으로 채운다. */
function ensureDrafts(work: WorkEntry[]): WorkEntry[] {
  return work.map((e) => {
    if (e.drafts && e.drafts.length === e.sets.length) return e
    const drafts = e.sets.map((s) =>
      s && s.status !== 'skipped' ? { weight: s.weight, reps: s.reps } : { weight: e.targetWeight, reps: e.targetReps })
    return { ...e, drafts }
  })
}

/** 기본 활성 = 첫 미완료(빈 세트 있는) 운동. 모두 끝났으면 0. */
function firstActiveIndex(work: WorkEntry[]): number {
  const i = work.findIndex((e) => e.sets.some((s) => s == null))
  return i >= 0 ? i : 0
}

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
  // 아코디언: 펼쳐진(활성) 운동. 기본=첫 미완료 운동. 카드 탭으로 전환.
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  // 운동별 지난번 기록(루틴 무관·세트번호 매칭): 그 운동을 마지막으로 한 세션의 세트들.
  const [lastByExercise, setLastByExercise] = useState<Record<number, SetRecord[]>>({})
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
      const [r, exs, sessions] = await Promise.all([getRoutine(Number(routineId)), listExercises(), listAllSessions()])
      if (!r) { navigate('/'); return }
      setRoutine(r); setExercises(exs)
      setLastByExercise(computeLastByExercise(sessions))

      // 저장된 진행 상태가 있으면 이어서
      const saved = loadActive()
      if (saved && saved.routineId === r.id) {
        const w = ensureDrafts(saved.work)
        setTargets(saved.targets)
        setWork(w)
        setActiveIndex(firstActiveIndex(w))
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
      drafts: Array.from({ length: re.targetSets }, () => ({ weight: targets[i], reps: re.targetReps })),
    })))
    setActiveIndex(0)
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

  function draftAt(e: WorkEntry, si: number): { weight: number; reps: number } {
    return e.drafts?.[si] ?? { weight: e.targetWeight, reps: e.targetReps }
  }

  // 다음 세트 입력값(체크 전) 변경 → 자동저장.
  function setDraftVal(ei: number, si: number, weight: number, reps: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      drafts[si] = { weight, reps }
      next[ei] = { ...e, drafts }
      return next
    })
  }

  // 운동별 메모 자동저장.
  function setEntryNote(ei: number, note: string) {
    setWork((w) => { const next = w.slice(); next[ei] = { ...next[ei], note }; return next })
  }

  // 활성 운동의 다음(첫 빈) 세트 완료: draft값 기록 + 휴식 시작 + 다 끝났으면 다음 운동으로.
  function completeNext(ei: number) {
    const e = work[ei]
    const si = e.sets.findIndex((s) => s == null)
    if (si < 0) return
    const weighted = exById[e.exerciseId]?.equipment !== 'bodyweight'
    const d = draftAt(e, si)
    record(ei, si, weighted ? d.weight : 0, d.reps)
    if (e.sets.filter((s) => s == null).length <= 1) {
      const nextEx = work.findIndex((we, k) => k !== ei && we.sets.some((s) => s == null))
      if (nextEx >= 0) setActiveIndex(nextEx)
    }
  }

  // 완료된 세트의 무게·횟수를 그 자리에서 수정(되돌리기 대신). 휴식은 시작하지 않음.
  function editCompleted(ei: number, si: number, weight: number, reps: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const sets = e.sets.slice()
      const status = weight === e.targetWeight && reps === e.targetReps ? 'done' : 'modified'
      sets[si] = { status, weight, reps }
      next[ei] = { ...e, sets }
      return next
    })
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
      ...(e.note?.trim() ? { note: e.note.trim() } : {}),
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
        const name = ex?.name ?? '(운동)'
        const total = e.sets.length
        const doneCount = e.sets.filter((s) => s != null).length
        const fullyDone = doneCount === total
        const targetSub = weighted ? `목표 ${e.targetWeight}kg · ${e.targetReps}회` : `맨몸 · ${e.targetReps}회`

        // ── 접힌 카드: 탭하면 펼침 ──
        if (activeIndex !== ei) {
          return (
            <button type="button" key={ei} className="card block"
              onClick={() => setActiveIndex(ei)}
              style={{ textAlign: 'left', display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 15px' }}>
              <span aria-hidden style={fullyDone
                ? { width: 36, height: 36, borderRadius: 11, background: 'var(--green)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800, flex: '0 0 auto' }
                : { width: 36, height: 36, borderRadius: 11, background: 'var(--surface-50)', color: 'var(--slate-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 800, flex: '0 0 auto', fontFamily: 'var(--font-num)' }}>
                {fullyDone ? '✓' : ei + 1}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="title-lg" style={{ color: fullyDone ? 'var(--green-600)' : 'var(--ink)' }}>{name}</div>
                <div className="small-muted" style={{ marginTop: 1 }}>
                  {fullyDone ? `완료 · ${summarizeDone(e.sets.filter((s): s is SetRecord => s != null), weighted)}` : `${targetSub} · ${doneCount}/${total}`}
                </div>
                {e.note?.trim()
                  ? <span style={{ display: 'inline-block', marginTop: 6, background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', fontSize: 11, fontWeight: 700, borderRadius: 7, padding: '3px 8px' }}>📝 {e.note}</span>
                  : !fullyDone && <span style={{ display: 'inline-block', marginTop: 6, color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>＋ 메모</span>}
              </div>
            </button>
          )
        }

        // ── 펼친(활성) 카드 ──
        const nextIdx = e.sets.findIndex((s) => s == null)
        return (
          <div key={ei} className="card" style={{ border: '2px solid var(--accent)', boxShadow: '0 14px 30px -18px rgba(37,99,235,.45)' }}>
            <div className="between" style={{ marginBottom: 12 }}>
              <div className="row" style={{ gap: 11, minWidth: 0 }}>
                <span aria-hidden style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 800, flex: '0 0 auto', fontFamily: 'var(--font-num)' }}>{ei + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="title-lg">{name}</div>
                  <div className="small-muted" style={{ marginTop: 1 }}>{targetSub}</div>
                </div>
              </div>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', background: 'var(--surface-50)', borderRadius: 9, padding: '5px 9px', flex: '0 0 auto' }}>{doneCount}/{total}</span>
            </div>

            <ExerciseMemo value={e.note ?? ''} onChange={(v) => setEntryNote(ei, v)} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {e.sets.map((set, si) => {
                if (set != null) {
                  return <CompletedSetRow key={si} index={si} set={set} weighted={weighted}
                    onEdit={(w, r) => editCompleted(ei, si, w, r)} />
                }
                if (si !== nextIdx) return null
                const d = draftAt(e, si)
                return (
                  <NextSetBox key={si} index={si} weighted={weighted} draft={d} last={lastByExercise[e.exerciseId]?.[si]}
                    onChange={(w, r) => setDraftVal(ei, si, w, r)}
                    onComplete={() => completeNext(ei)}
                    onSkip={() => skipFromHere(ei, si)} />
                )
              })}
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

// 완료된 세트 한 줄. 무게·횟수는 그 자리에서 수정(되돌리기 대신). 건너뛴 세트는 표시만.
function CompletedSetRow(props: {
  index: number
  set: SetRecord
  weighted: boolean
  onEdit: (weight: number, reps: number) => void
}) {
  const { index, set, weighted, onEdit } = props
  if (set.status === 'skipped') {
    return (
      <div className="setrow-done skip">
        <span className="setdot skip">{index + 1}</span>
        <span className="setrow-label skip">건너뜀</span>
      </div>
    )
  }
  return (
    <div className="setrow-done">
      <span className="setdot done">✓</span>
      <div className="setrow-vals">
        {weighted && (
          <>
            <span className="setval"><NumberField decimal value={set.weight} onChange={(n) => onEdit(n, set.reps)} ariaLabel={`${index + 1}세트 무게`} /><span className="u">kg</span></span>
            <span className="setval-x">×</span>
          </>
        )}
        <span className="setval"><NumberField value={set.reps} onChange={(n) => onEdit(weighted ? set.weight : 0, n)} ariaLabel={`${index + 1}세트 횟수`} /><span className="u">회</span></span>
      </div>
    </div>
  )
}

// 다음(첫 빈) 세트 입력 박스: −/+ 스테퍼 + 지난번 + 눌러서 완료 + 건너뛰기.
function NextSetBox(props: {
  index: number
  weighted: boolean
  draft: { weight: number; reps: number }
  last?: SetRecord
  onChange: (weight: number, reps: number) => void
  onComplete: () => void
  onSkip: () => void
}) {
  const { index, weighted, draft, last, onChange, onComplete, onSkip } = props
  return (
    <div style={{ background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 16, padding: 16 }}>
      <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 800, color: 'var(--accent)', marginBottom: 13 }}>{index + 1}세트 · 다음</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 11 }}>
        {weighted && (
          <>
            <Stepper value={draft.weight} onChange={(n) => onChange(n, draft.reps)} step={2.5} decimal unit="kg" ariaLabel="무게" />
            <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--faint)' }}>×</span>
          </>
        )}
        <Stepper value={draft.reps} onChange={(n) => onChange(weighted ? draft.weight : 0, n)} step={1} unit="회" ariaLabel="횟수" />
      </div>
      {last && last.status !== 'skipped' && (
        <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--slate-400)', marginBottom: 13 }}>
          지난번 · {weighted ? `${last.weight}kg·` : ''}{last.reps}회
        </div>
      )}
      <button data-tour="set-check" onClick={onComplete}
        style={{ width: '100%', minHeight: 54, borderRadius: 14, background: 'var(--accent)', border: 'none', color: '#fff', fontSize: 16, fontWeight: 800 }}>눌러서 완료 ✓</button>
      <button data-tour="set-skip" aria-label="이 세트부터 건너뛰기" onClick={onSkip}
        style={{ display: 'block', margin: '8px auto 0', background: 'none', border: 'none', color: 'var(--slate-400)', fontSize: 13, fontWeight: 700, boxShadow: 'none', minHeight: 0 }}>이 세트 건너뛰기</button>
    </div>
  )
}
