import { useEffect, useMemo, useState, type CSSProperties } from 'react'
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
import { useRestEndNotification, restEndHaptic, clearDeliveredRestNotification } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import { useRestLiveActivity } from '../lib/restLiveActivityNative'
import { t, tn } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel, stepInDisplay } from '../lib/weight'
import Stepper from '../components/Stepper'
import NumberField from '../components/NumberField'
import CompletedSetRow from '../components/CompletedSetRow'
import UpcomingSetRow from '../components/UpcomingSetRow'
import ExerciseMemo from '../components/ExerciseMemo'
import FinishCard from '../components/FinishCard'
import RestTimerBar from '../components/RestTimerBar'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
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

  // active
  const totalSets = work.reduce((a, e) => a + e.targetSets, 0)
  const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0

  return (
    <div>
      <div className="between" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 10, minWidth: 0 }}>
          <button className="backbtn" aria-label={t('common.back')} onClick={quit}>‹</button>
          <div style={{ minWidth: 0 }}>
            <span className="title-lg">{routine.name}</span>
            <div className="num-font" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)', marginTop: 2 }}>⏱ {formatElapsed(elapsed)}<span style={{ color: 'var(--slate-400)', fontWeight: 600 }}>{t('session.inProgressLabel')}</span></div>
          </div>
        </div>
        <button className="dark small" data-tour="finish" onClick={() => void finish()}>{t('workout.finishButton')}</button>
      </div>

      <div className="between" style={{ alignItems: 'baseline', marginBottom: 7 }}>
        <span className="small-muted">{t('workout.overallProgress')}</span>
        <span>
          <span className="num-font" style={{ fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>{doneSets}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--slate-400)' }}>{t('session.ofTotalSets', { total: totalSets })}</span>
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
        const name = ex ? exName(ex.name) : t('trend.exerciseFallback')
        const total = e.sets.length
        const doneCount = e.sets.filter((s) => s != null).length
        const fullyDone = doneCount === total
        const targetSub = weighted
          ? `${t('workout.targetWeight', { w: fmtWeight(e.targetWeight) })} · ${tn('unit.repsN', e.targetReps)}`
          : `${t('common.bodyweight')} · ${tn('unit.repsN', e.targetReps)}`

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
                  {fullyDone ? `${t('history.detail.editSetDone')} · ${summarizeDone(e.sets.filter((s): s is SetRecord => s != null), weighted)}` : `${targetSub} · ${doneCount}/${total}`}
                </div>
                {e.note?.trim()
                  ? <span style={{ display: 'inline-block', marginTop: 6, background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', fontSize: 11, fontWeight: 700, borderRadius: 7, padding: '3px 8px' }}>📝 {e.note}</span>
                  : !fullyDone && <span style={{ display: 'inline-block', marginTop: 6, color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>{t('memo.add')}</span>}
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
                // 아직 안 한 세트 중 '다음'이 아닌 것은 계획 미리보기로 보여준다(전체 세트 한눈에).
                if (si !== nextIdx) {
                  return <UpcomingSetRow key={si} index={si} weighted={weighted} draft={draftAt(e, si)} />
                }
                const d = draftAt(e, si)
                const isDrop = !!d.drops && d.drops.length > 0
                const key = `${ei}:${si}`
                const last = lastByExercise[e.exerciseId]?.[si]
                return (
                  <div key={si} style={{ background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 16, padding: 16 }}>
                    <div className="between" style={{ marginBottom: 11 }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent)' }}>{isDrop ? t('set.dropSetTag') : t('session.setOrdinalNext', { n: si + 1 })}</span>
                      {weighted && (
                        <span style={{ position: 'relative' }}>
                          <button className="setskip" aria-label={t('set.menuAria')} onClick={() => setSetMenu(setMenu === key ? null : key)} style={{ fontWeight: 800 }}>⋯</button>
                          {setMenu === key && (
                            <div style={overflowMenuStyle}>
                              {isDrop
                                ? <button style={menuItemStyle} onClick={() => convertToNormalSet(ei, si)}>{t('set.toNormalShort')}</button>
                                : <button style={menuItemStyle} onClick={() => convertToDropSet(ei, si)}>{t('set.toDrop')}</button>}
                            </div>
                          )}
                        </span>
                      )}
                    </div>
                    {isDrop ? (
                      <>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 11 }}>
                          {d.drops!.map((dr, di) => (
                            <div key={di} className="setrow-active" style={{ background: '#fff', borderRadius: 9, padding: '4px 8px' }}>
                              <span className="small-muted" style={{ width: 16, fontWeight: 700 }}>{di + 1}</span>
                              <div className="setrow-vals">
                                <span className="setval"><NumberField decimal value={kgToDisplay(dr.weight)} onChange={(n) => updateDrop(ei, si, di, displayToKg(n), dr.reps)} ariaLabel={t('set.aria.dropWeight', { n: di + 1 })} /><span className="u">{unitLabel()}</span></span>
                                <span className="setval-x">×</span>
                                <span className="setval"><NumberField value={dr.reps} onChange={(n) => updateDrop(ei, si, di, dr.weight, n)} ariaLabel={t('set.aria.dropReps', { n: di + 1 })} /><span className="u">{t('unit.reps')}</span></span>
                              </div>
                              {d.drops!.length > 1 && <button className="setskip" aria-label={t('set.aria.dropDelete', { n: di + 1 })} onClick={() => removeDrop(ei, si, di)}>✕</button>}
                            </div>
                          ))}
                        </div>
                        <button type="button" onClick={() => addDrop(ei, si)} style={{ width: '100%', minHeight: 0, padding: 7, marginBottom: 11, borderRadius: 10, boxShadow: 'none', border: '1px dashed var(--accent-tint-border)', background: '#fff', color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>{t('set.addDrop')}</button>
                      </>
                    ) : (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 11 }}>
                          {weighted && (
                            <>
                              <Stepper value={kgToDisplay(d.weight)} onChange={(n) => setDraftVal(ei, si, displayToKg(n), d.reps)} step={stepInDisplay(2.5)} decimal unit={unitLabel()} ariaLabel={t('set.weightWord')} />
                              <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--faint)' }}>×</span>
                            </>
                          )}
                          <Stepper value={d.reps} onChange={(n) => setDraftVal(ei, si, weighted ? d.weight : 0, n)} step={1} unit={t('unit.reps')} ariaLabel={t('set.repsWord')} />
                        </div>
                        {last && last.status !== 'skipped' && (
                          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--slate-400)', marginBottom: 11 }}>
                            {t('session.lastPerformed', {
                              detail: last.drops && last.drops.length > 0
                                ? last.drops.map((x) => `${fmtWeight(x.weight)}×${x.reps}`).join('→')
                                : `${weighted ? `${fmtWeight(last.weight)}·` : ''}${tn('unit.repsN', last.reps)}`,
                            })}
                          </div>
                        )}
                      </>
                    )}
                    <button data-tour="set-check" aria-label={t('set.aria.completeThis')} onClick={() => completeNext(ei)}
                      style={{ width: '100%', minHeight: 54, borderRadius: 14, background: 'var(--accent)', border: 'none', color: '#fff', fontSize: 16, fontWeight: 800 }}>{t('set.tapToComplete')}</button>
                    <button data-tour="set-skip" aria-label={t('session.skipFromHere.aria')} onClick={() => skipFromHere(ei, si)}
                      style={{ display: 'block', margin: '8px auto 0', background: 'none', border: 'none', color: 'var(--slate-400)', fontSize: 13, fontWeight: 700, boxShadow: 'none', minHeight: 0 }}>{t('session.skipFromHere.label')}</button>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}

      <div style={{ marginTop: 14 }}>
        <div className="small-muted" style={{ fontWeight: 600, marginBottom: 6 }}>{t('workout.noteSheet.title')}</div>
        <textarea
          value={sessionNote}
          onChange={(e) => setSessionNote(e.target.value)}
          placeholder={t('workout.noteSheet.placeholder')}
          aria-label={t('workout.noteSheet.aria')}
          style={{ width: '100%', minHeight: 56, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }}
        />
      </div>

      <div className="spacer" />
      <button className="ghost block" onClick={quit}>{t('session.quitWithoutSaving')}</button>

      <CoachMarks tourId="session" steps={sessionTour()} />
    </div>
  )
}

