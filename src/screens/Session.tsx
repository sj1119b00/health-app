import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, Session as SessionRow, SessionEntry, SetRecord } from '../types'
import { setVolume } from '../types'
import { getRoutine, listExercises, listAllSessions, addSession, saveRoutine } from '../repo'
import { finalizeSets } from '../logic/finalize'
import { formatElapsed } from '../lib/duration'
import { useRestTimer } from '../hooks/useRestTimer'
import { useElapsed } from '../hooks/useElapsed'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import { useRestEndNotification, restEndHaptic, clearDeliveredRestNotification } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import { useRestLiveActivity } from '../lib/restLiveActivityNative'
import { t, tn } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel, stepInDisplay } from '../lib/weight'
import Stepper from '../components/Stepper'
import ExerciseMemo from '../components/ExerciseMemo'
import FinishCard from '../components/FinishCard'
import RestTimerBar, { RestOverBanner } from '../components/RestTimerBar'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import {
  WorkoutTop, ExerciseTabs, ExerciseHead, ValueRow, StaticValueRow, InlineNum, DropEditor,
  ActiveSetCard, PendingSetRow, DoneSetRow, SetSlot,
} from '../components/workout/WorkoutParts'
import { useAssembly, useSetFlip, useTabFlip } from '../components/workout/useWorkoutMotion'
import { setValueText } from '../components/workout/format'
import { getDemoRoutineId } from '../lib/demo'

// 사용법 체험: 어제 기록 → 오늘 세트 체크 → 기록 저장을 실제 화면으로 보여준다.
function demoTour(): CoachStep[] {
  return [
    {
      title: t('session.demoTour.welcome.title'),
      body: t('session.demoTour.welcome.body'),
    },
    {
      target: 'start-workout',
      title: t('session.demoTour.try.title'),
      body: t('session.demoTour.try.body'),
    },
  ]
}

function sessionTour(): CoachStep[] {
  return [
    {
      target: 'set-check',
      title: t('session.tour.check.title'),
      body: t('session.tour.check.body'),
    },
    {
      target: 'set-skip',
      title: t('rest.skip'),
      body: t('session.tour.skip.body'),
    },
    {
      target: 'finish',
      title: t('workout.finishButton'),
      body: t('session.tour.finish.body'),
    },
  ]
}

type Phase = 'loading' | 'start' | 'active'

interface WorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
  sets: (SetRecord | null)[]
  /** 세트별 현재 입력값(체크 전 포함). sets와 같은 길이. drops가 있으면 드롭세트 편집 중. 나갔다 와도 유지. */
  drafts?: { weight: number; reps: number; drops?: { weight: number; reps: number }[] }[]
  /** 운동별 메모(선택). */
  note?: string
}

// 진행 중인 운동을 기기에 저장 → 앱을 닫았다 열어도 이어서 한다.
const ACTIVE_KEY = 'health:activeSession'
interface ActiveState { routineId: number; targets: number[]; work: WorkEntry[]; restEndsAt: number | null; startedAt?: number; note?: string }
function loadActive(): ActiveState | null {
  try { const v = localStorage.getItem(ACTIVE_KEY); return v ? (JSON.parse(v) as ActiveState) : null } catch { return null }
}
function saveActive(s: ActiveState) { try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(s)) } catch { /* 용량 초과 등 무시 */ } }
function clearActive() { try { localStorage.removeItem(ACTIVE_KEY) } catch { /* 무시 */ } }

// 활성 세트 박스 ⋯ 메뉴 스타일
const overflowMenuStyle: CSSProperties = {
  position: 'absolute', right: 0, top: '100%', zIndex: 30, marginTop: 4,
  background: '#fff', border: '1px solid var(--border)', borderRadius: 10,
  boxShadow: '0 6px 20px rgba(0,0,0,.12)', padding: 6, minWidth: 140,
  display: 'flex', flexDirection: 'column', gap: 2,
}
const menuItemStyle: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '9px 11px', borderRadius: 8,
  background: 'transparent', border: 'none', fontSize: 13, fontWeight: 600,
  color: 'var(--slate-700)', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
}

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
  // 활성 세트 박스의 ⋯ 메뉴(드롭 전환·세트) 열림 상태: "ei:si"
  const [setMenu, setSetMenu] = useState<string | null>(null)
  // 오늘 전체(세션) 메모. 운동별 메모와 별개로 유지.
  const [sessionNote, setSessionNote] = useState('')
  // 운동별 지난번 기록(루틴 무관·세트번호 매칭): 그 운동을 마지막으로 한 세션의 세트들.
  const [lastByExercise, setLastByExercise] = useState<Record<number, SetRecord[]>>({})
  // 운동 종료 후 저장 성공 시 완료 화면(프레임 8)을 잠깐 보여주고 나서 이동한다.
  const [finished, setFinished] = useState<{ doneSets: number; totalVolume: number; durationSec?: number } | null>(null)
  // 운동별 지난 기록 최고 무게 → '최고' 칩·최고 태그(실제 운동 화면과 같은 모습).
  const [bestByExercise, setBestByExercise] = useState<Record<number, number>>({})

  // 실제 운동 화면과 같은 모션: 처음 열릴 때 조립, 세트·운동 탭 카드 이동, 이름 줄 밀려 들어옴, 방금 끝낸 세트 강조.
  const setListRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  useSetFlip(setListRef)
  const noteTabScroll = useTabFlip(tabsRef)
  const asm = useAssembly(phase === 'active' && !finished)
  const [exAnim, setExAnim] = useState<{ n: number; dir: 'r' | 'l' }>({ n: 0, dir: 'r' })
  const [fresh, setFresh] = useState<{ k: string; id: number } | null>(null)
  useEffect(() => {
    if (!fresh) return
    const h = setTimeout(() => setFresh(null), 1300)
    return () => clearTimeout(h)
  }, [fresh])
  // 휴식 바의 '방금 한 세트'와 휴식이 저절로 끝난 순간의 "휴식 끝!" 배너(3.5초).
  const [lastDone, setLastDone] = useState<string | null>(null)
  const [restOver, setRestOver] = useState<{ id: number } | null>(null)
  useEffect(() => {
    if (!restOver) return
    const h = setTimeout(() => setRestOver(null), 3500)
    return () => clearTimeout(h)
  }, [restOver])

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    void restEndHaptic()
    // 다른 앱(유튜브 등)을 보는 중이면 시스템 알림으로 알린다. 탭하면 앱 복귀.
    if (document.visibilityState === 'hidden') void notifyRestDone()
    setRestOver((r) => ({ id: (r?.id ?? 0) + 1 }))
  })
  // 휴식 시작 시 네이티브 로컬 알림 예약(웹에선 no-op).
  useRestEndNotification(timer.endsAt)
  useRestOverlay(timer.endsAt)
  useRestLiveActivity(timer.endsAt)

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
      const best: Record<number, number> = {}
      for (const s of sessions) for (const en of s.entries) for (const x of en.sets) if (x.status !== 'skipped' && x.weight > (best[en.exerciseId] ?? 0)) best[en.exerciseId] = x.weight
      setBestByExercise(best)

      // 저장된 진행 상태가 있으면 이어서
      const saved = loadActive()
      if (saved && saved.routineId === r.id) {
        const w = ensureDrafts(saved.work)
        setTargets(saved.targets)
        setWork(w)
        setActiveIndex(firstActiveIndex(w))
        setSessionNote(saved.note ?? '')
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
    saveActive({ routineId: routine.id, targets, work, restEndsAt: timer.endsAt, startedAt: startedAt ?? undefined, note: sessionNote || undefined })
  }, [phase, routine, targets, work, timer.endsAt, startedAt, sessionNote])

  // 알림을 탭하지 않고 앱으로 돌아온 경우 트레이에 남은 휴식 끝 알림 정리
  // (웹=서비스워커, 네이티브=로컬 알림 — 둘 다 상대 플랫폼에선 no-op)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void clearRestNotification()
      void clearDeliveredRestNotification()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  function startWorkout() {
    if (!routine) return
    unlockAudio()
    requestNotifyPermission() // 휴식 끝 알림용. 거부해도 앱은 그대로 동작
    setWork(routine.exercises.map((re, i) => {
      // 세트별 목표(setTargets)가 있으면 세트마다 그 값으로, 드롭세트로 정한 세트는 드롭 단계까지 미리채운다.
      if (re.setTargets && re.setTargets.length > 0) {
        return {
          exerciseId: re.exerciseId,
          targetWeight: re.setTargets[0].weight,
          targetReps: re.setTargets[0].reps,
          targetSets: re.setTargets.length,
          restSeconds: re.restSeconds,
          sets: Array(re.setTargets.length).fill(null),
          drafts: re.setTargets.map((t) => t.drops && t.drops.length > 0
            ? { weight: t.drops[0].weight, reps: t.drops[0].reps, drops: t.drops.map((d) => ({ ...d })) }
            : { weight: t.weight, reps: t.reps }),
        }
      }
      return {
        exerciseId: re.exerciseId,
        targetWeight: targets[i],
        targetReps: re.targetReps,
        targetSets: re.targetSets,
        restSeconds: re.restSeconds,
        sets: Array(re.targetSets).fill(null),
        drafts: Array.from({ length: re.targetSets }, () => ({ weight: targets[i], reps: re.targetReps })),
      }
    }))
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

  type Draft = { weight: number; reps: number; drops?: { weight: number; reps: number }[] }
  function draftAt(e: WorkEntry, si: number): Draft {
    return e.drafts?.[si] ?? { weight: e.targetWeight, reps: e.targetReps }
  }
  function patchDraft(ei: number, si: number, patch: (d: Draft) => Draft) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      drafts[si] = patch(drafts[si] ?? { weight: e.targetWeight, reps: e.targetReps })
      next[ei] = { ...e, drafts }
      return next
    })
  }

  // 다음 세트 입력값(체크 전) 변경 → 자동저장.
  function setDraftVal(ei: number, si: number, weight: number, reps: number) {
    patchDraft(ei, si, () => ({ weight, reps }))
  }

  // 운동 중 이 세트를 드롭세트로 전환(현재 값으로 2단계 시드) / 일반 세트로 되돌리기. 무게 자동채움 없음.
  function convertToDropSet(ei: number, si: number) {
    setSetMenu(null)
    patchDraft(ei, si, (d) => ({ weight: d.weight, reps: d.reps, drops: [{ weight: d.weight, reps: d.reps }, { weight: d.weight, reps: d.reps }] }))
  }
  function convertToNormalSet(ei: number, si: number) {
    setSetMenu(null)
    patchDraft(ei, si, (d) => ({ weight: d.drops?.[0].weight ?? d.weight, reps: d.drops?.[0].reps ?? d.reps }))
  }
  function updateDrop(ei: number, si: number, di: number, weight: number, reps: number) {
    patchDraft(ei, si, (d) => {
      if (!d.drops) return d
      const drops = d.drops.slice()
      drops[di] = { weight, reps }
      return { ...d, drops, weight: drops[0].weight, reps: drops[0].reps }
    })
  }
  function addDrop(ei: number, si: number) {
    patchDraft(ei, si, (d) => {
      if (!d.drops) return d
      const last = d.drops[d.drops.length - 1]
      return { ...d, drops: [...d.drops, { weight: last.weight, reps: last.reps }] }
    })
  }
  function removeDrop(ei: number, si: number, di: number) {
    patchDraft(ei, si, (d) => {
      if (!d.drops) return d
      const drops = d.drops.filter((_, i) => i !== di)
      if (drops.length < 2) { const base = drops[0] ?? d; return { weight: base.weight, reps: base.reps } }
      return { ...d, drops, weight: drops[0].weight, reps: drops[0].reps }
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
    if (d.drops && d.drops.length > 0) {
      // 드롭세트: weight/reps는 첫(가장 무거운) 드롭과 같게 유지.
      setSet(ei, si, { status: 'modified', weight: d.drops[0].weight, reps: d.drops[0].reps, drops: d.drops }, true)
    } else {
      record(ei, si, weighted ? d.weight : 0, d.reps)
    }
    const ex = exById[e.exerciseId]
    setLastDone(`${ex ? exName(ex.name) : t('trend.exerciseFallback')} ${setValueText(weighted, d.drops && d.drops.length > 0 ? d : { weight: weighted ? d.weight : 0, reps: d.reps })}`)
    setFresh((f) => ({ k: `${ei}:${si}`, id: (f?.id ?? 0) + 1 }))
    setRestOver(null)
    if (e.sets.filter((s) => s == null).length <= 1) {
      const nextEx = work.findIndex((we, k) => k !== ei && we.sets.some((s) => s == null))
      if (nextEx >= 0) {
        setExAnim((a) => ({ n: a.n + 1, dir: nextEx > ei ? 'r' : 'l' }))
        setActiveIndex(nextEx)
      }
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
    await addSession({ routineId: routine.id!, date: new Date().toISOString(), entries, note: sessionNote.trim(), durationSec })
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
        onHistory={routine?.id === getDemoRoutineId() ? undefined : () => navigate('/history')}
      />
    )
  }

  if (phase === 'loading' || !routine) return <p className="muted">{t('workout.loading')}</p>

  if (phase === 'start') {
    return (
      <div>
        <div className="row" style={{ marginBottom: 6 }}>
          <button className="backbtn" aria-label={t('common.back')} onClick={() => navigate('/')}>‹</button>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{t('session.startHeader')}</span>
        </div>
        <h1 style={{ marginBottom: 3 }}>{routine.name}</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 18 }}>{t('session.startSub')}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {routine.exercises.map((re, i) => {
            const ex = exById[re.exerciseId]
            const weighted = ex?.equipment !== 'bodyweight'
            const name = ex ? exName(ex.name) : t('history.exercise.fallback')
            return (
              <div className="card" key={i} style={{ marginBottom: 0, padding: '14px 16px' }}>
                <div className="between">
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">{ex ? exName(ex.name) : t('trend.exerciseFallback')}</div>
                    <div className="small-muted" style={{ marginTop: 1 }}>{tn('unit.repsBySets', re.targetReps, { sets: re.targetSets })}</div>
                  </div>
                  {weighted ? (
                    <Stepper
                      value={kgToDisplay(targets[i])}
                      onChange={(n) => setTargets((t) => t.map((v, k) => (k === i ? displayToKg(n) : v)))}
                      step={stepInDisplay(2.5)}
                      decimal
                      unit={unitLabel()}
                      ariaLabel={t('session.aria.exerciseWeight', { name })}
                    />
                  ) : (
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', background: 'var(--surface-50)', borderRadius: 8, padding: '5px 10px', whiteSpace: 'nowrap', flex: '0 0 auto' }}>{t('session.bodyweightOnly')}</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="spacer" />
        <button className="primary block" data-tour="start-workout" onClick={startWorkout}>{t('workout.start.title')}</button>

        {routine.id === getDemoRoutineId() && <CoachMarks always tourId="demo-start" steps={demoTour()} />}
      </div>
    )
  }

  // active — 실제 운동 중 화면과 같은 모습(캔버스 WorkoutScreen): 상단 숫자 + 운동 탭 카드 + 이 운동 세트
  const totalSets = work.reduce((a, e) => a + e.targetSets, 0)
  const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)
  const cur = Math.min(activeIndex ?? 0, work.length - 1)
  const e = work[cur]
  const ex = exById[e.exerciseId]
  const weighted = ex?.equipment !== 'bodyweight'
  const name = ex ? exName(ex.name) : t('trend.exerciseFallback')
  const nameOf = (w: WorkEntry) => { const x = exById[w.exerciseId]; return x ? exName(x.name) : t('trend.exerciseFallback') }
  const isFull = (w: WorkEntry) => w.sets.length > 0 && w.sets.every((s) => s != null)
  const others = work.map((_, i) => i).filter((i) => i !== cur)
  const tabOrder = [cur, ...others.filter((i) => !isFull(work[i])), ...others.filter((i) => isFull(work[i]))]
  // 이번 세트 = 첫 빈 세트(체험은 순서대로). 순서: 이번 → 남은 → 끝낸(건너뜀 포함).
  const nextIdx = e.sets.findIndex((s) => s == null)
  const idxs = e.sets.map((_, i) => i)
  const setOrder = [
    ...idxs.filter((i) => i === nextIdx),
    ...idxs.filter((i) => i !== nextIdx && e.sets[i] == null),
    ...idxs.filter((i) => e.sets[i] != null),
  ]

  const volumeKg = work.reduce((a, w) => a + w.sets.reduce((b, s) => b + (s && s.status !== 'skipped' ? setVolume(s) : 0), 0), 0)
  const hist = weighted ? (bestByExercise[e.exerciseId] ?? 0) : 0
  const prSis = new Set<number>()
  let curBest = hist
  if (hist > 0) e.sets.forEach((s, i) => { if (s && s.status !== 'skipped' && s.weight > curBest) { prSis.add(i); curBest = s.weight } })
  const lastSets = lastByExercise[e.exerciseId]
  const same = nextIdx >= 0 ? lastSets?.[nextIdx] : undefined
  const lastPick = same && same.status !== 'skipped'
    ? same
    : (lastSets ?? []).filter((s) => s.status !== 'skipped').reduce<SetRecord | null>((a, b) => (!a || b.weight > a.weight ? b : a), null)
  const lastChip = lastPick ? t('rdw.lastChip', { v: setValueText(weighted, lastPick) }) : t('workout.firstTry')

  const nextEx = work.findIndex((w, i) => i !== cur && w.sets.some((s) => s == null))
  const nextText = nextIdx >= 0
    ? t('rdw.rest.next', { v: `${name} · ${setValueText(weighted, draftAt(e, nextIdx))}` })
    : nextEx >= 0
      ? t('rdw.rest.next', { v: `${nameOf(work[nextEx])} · ${setValueText(exById[work[nextEx].exerciseId]?.equipment !== 'bodyweight', draftAt(work[nextEx], work[nextEx].sets.findIndex((s) => s == null)))}` })
      : t('rdw.rest.lastSet')

  function switchEx(i: number) {
    if (i === cur) return
    setSetMenu(null)
    setExAnim((a) => ({ n: a.n + 1, dir: i > cur ? 'r' : 'l' }))
    setActiveIndex(i)
    if (tabsRef.current) { noteTabScroll(tabsRef.current.scrollLeft); tabsRef.current.scrollLeft = 0 }
  }

  const tabItems = tabOrder.map((i) => {
    const w = work[i]
    const on = i === cur
    const ni = w.sets.findIndex((s) => s == null)
    return {
      key: i, name: nameOf(w), on, fin: isFull(w),
      done: w.sets.filter((s) => s != null).length, total: w.sets.length,
      segs: w.sets.map((s, si) => (s != null ? 'done' as const : on && si === ni ? 'act' as const : '' as const)),
    }
  })

  function renderSet(si: number): { kind: string; node: ReactNode } {
    const set = e.sets[si]
    if (set != null) {
      if (set.status === 'skipped') return { kind: 'done', node: <DoneSetRow skipped value={t('set.skipped')} /> }
      const isDrop = !!set.drops && set.drops.length > 0
      const vol = setVolume(set)
      return {
        kind: 'done',
        node: (
          <DoneSetRow drop={isDrop} pr={prSis.has(si)} fresh={fresh?.k === `${cur}:${si}`}
            floatText={vol > 0 ? `+${Math.round(kgToDisplay(vol)).toLocaleString()}${unitLabel()}` : undefined}
            value={isDrop ? setValueText(weighted, set) : (
              // 끝낸 세트도 그 자리에서 무게·횟수를 고칠 수 있다(되돌리기 대신).
              <>
                {weighted && (
                  <>
                    <InlineNum decimal value={kgToDisplay(set.weight)} onChange={(n) => editCompleted(cur, si, displayToKg(n), set.reps)} ariaLabel={t('set.aria.weight', { n: si + 1 })} />
                    <span className="unit">{unitLabel()}</span>{' × '}
                  </>
                )}
                <InlineNum value={set.reps} onChange={(n) => editCompleted(cur, si, weighted ? set.weight : 0, n)} ariaLabel={t('set.aria.reps', { n: si + 1 })} />
                <span className="unit">{t('unit.reps')}</span>
              </>
            )} />
        ),
      }
    }
    const d = draftAt(e, si)
    if (si !== nextIdx) return { kind: 'idle', node: <PendingSetRow text={setValueText(weighted, d)} /> }

    // 이번 세트(파란 카드): 무게·횟수 한 줄씩 + 완료 + 이 세트부터 건너뛰기
    const isDrop = !!d.drops && d.drops.length > 0
    const key = `${cur}:${si}`
    const menu = weighted ? (
      <span style={{ position: 'relative' }}>
        <button type="button" className="rdw-act-menu m-press" aria-label={t('set.menuAria')} onClick={() => setSetMenu(setMenu === key ? null : key)}>⋯</button>
        {setMenu === key && (
          <div style={overflowMenuStyle}>
            {isDrop
              ? <button style={menuItemStyle} onClick={() => convertToNormalSet(cur, si)}>{t('set.toNormalShort')}</button>
              : <button style={menuItemStyle} onClick={() => convertToDropSet(cur, si)}>{t('set.toDrop')}</button>}
          </div>
        )}
      </span>
    ) : undefined
    return {
      kind: 'sel',
      node: (
        <ActiveSetCard tag={isDrop ? t('set.dropSetTag') : undefined} menu={menu}
          target={t('rdw.target', { v: setValueText(weighted, { weight: e.targetWeight, reps: e.targetReps }) })}
          willPr={hist > 0 && (isDrop ? d.drops![0].weight : d.weight) > curBest}
          onComplete={() => completeNext(cur)}
          footer={<button type="button" data-tour="set-skip" className="rdw-skip m-press nw" aria-label={t('session.skipFromHere.aria')} onClick={() => skipFromHere(cur, si)}>{t('session.skipFromHere.label')}</button>}>
          {isDrop ? (
            <DropEditor drops={d.drops!} addLabel={t('set.addDrop')}
              onChange={(di, w, r) => updateDrop(cur, si, di, w, r)} onAdd={() => addDrop(cur, si)} onRemove={(di) => removeDrop(cur, si, di)} />
          ) : (
            <>
              {weighted
                ? <ValueRow label={t('set.weightWord')} value={kgToDisplay(d.weight)} step={stepInDisplay(2.5)} decimal unit={unitLabel()}
                    ariaLabel={t('set.weightWord')} amount={`${stepInDisplay(2.5)}${unitLabel()}`} onChange={(n) => setDraftVal(cur, si, displayToKg(n), d.reps)} />
                : <StaticValueRow label={t('set.weightWord')} text={t('common.bodyweight')} />}
              <ValueRow label={t('set.repsWord')} value={d.reps} step={1} unit={t('unit.reps')}
                ariaLabel={t('set.repsWord')} amount={tn('unit.repsN', 1)} onChange={(n) => setDraftVal(cur, si, weighted ? d.weight : 0, n)} />
            </>
          )}
        </ActiveSetCard>
      ),
    }
  }

  return (
    <div className="rdw" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      maxWidth: 480, margin: '0 auto', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--bg)', zIndex: 5,
    }}>
      <WorkoutTop title={routine.name} sub={tn('rdw.sub', work.length)} backLabel={t('common.back')} onBack={quit}
        onFinish={() => void finish()} finishTour="finish"
        clock={formatElapsed(Math.floor(elapsed * asm.p))} volume={Math.round(kgToDisplay(volumeKg) * asm.p).toLocaleString()} volumeUnit={unitLabel()}
        left={totalSets - doneSets} done={doneSets} total={totalSets} asm={asm.on} />
      <ExerciseTabs rowRef={tabsRef} items={tabItems} onPick={switchEx} asm={asm.on} />

      <div className="rdw-body" style={{ overflowY: 'auto' }}>
        <ExerciseHead key={`h${exAnim.n}`} name={name} anim={exAnim.n === 0 ? '' : exAnim.dir} asm={asm.on}
          chips={(
            <>
              <span className="rdw-chip num nw">{lastChip}</span>
              {curBest > 0 && <span className="rdw-chip best num nw">{t('rdw.bestChip', { v: fmtWeight(curBest) })}</span>}
            </>
          )} />
        <ExerciseMemo value={e.note ?? ''} onChange={(v) => setEntryNote(cur, v)} />

        <div ref={setListRef} className="rdw-sets">
          {setOrder.map((si, k) => {
            const r = renderSet(si)
            const key = `${cur}:${si}`
            return <SetSlot key={key} k={key} kind={r.kind} asmIdx={asm.on ? k : null}>{r.node}</SetSlot>
          })}
        </div>

        <div style={{ marginTop: 8 }}>
          <div className="small-muted" style={{ fontWeight: 600, marginBottom: 6 }}>{t('workout.noteSheet.title')}</div>
          <textarea
            value={sessionNote}
            onChange={(ev) => setSessionNote(ev.target.value)}
            placeholder={t('workout.noteSheet.placeholder')}
            aria-label={t('workout.noteSheet.aria')}
            style={{ width: '100%', minHeight: 56, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }}
          />
        </div>
        <button className="ghost block" onClick={quit}>{t('session.quitWithoutSaving')}</button>
      </div>

      {/* 세트 사이 휴식: 세트를 끝낼 때마다 시작 — 아래 떠 있는 바. 저절로 끝나면 3.5초 "휴식 끝!" */}
      {timer.running && (
        <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total} lastDone={lastDone ?? undefined} next={nextText}
          onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
      )}
      {!timer.running && restOver && <RestOverBanner key={restOver.id} next={nextText} onStart={() => setRestOver(null)} />}

      <CoachMarks tourId="session" steps={sessionTour()} />
    </div>
  )
}
