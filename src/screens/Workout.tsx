import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Session, SessionEntry, SetRecord, Settings, Equipment, Muscle } from '../types'
import { incrementForMuscle, FREE_ROUTINE_ID } from '../types'
import {
  listExercises, listRoutines, getRoutine, listAllSessions,
  addSession, addExercise, getSettings, saveRoutine,
} from '../repo'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import Stepper from '../components/Stepper'
import ExercisePicker from '../components/ExercisePicker'
import FinishCard from '../components/FinishCard'
import RestTimerBar from '../components/RestTimerBar'
import { buildStartSuggestions, type StartSuggestionRow } from '../logic/startSuggestions'
import StartSuggestModal from '../components/StartSuggestModal'

// 자유 운동: 루틴 없이 시작해서 그때그때 운동을 담아 기록한다. 루틴을 통째로 가져올 수도 있다.
interface WorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  restSeconds: number
  sets: (SetRecord | null)[]
}

const DEFAULT_SETS = 3

/** 루틴 없이 끝낸 운동을 자동 저장할 때 쓰는 루틴 이름 (예: "2026년 6월 11일 루틴") */
function dateRoutineName(d: Date): string {
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴`
}

// 진행 중인 자유 운동을 기기에 저장 → 앱을 닫았다 열어도 이어서 한다. (루틴 세션과는 별도 키)
const ACTIVE_KEY = 'health:freeWorkout'
interface ActiveState { routineId: number; routineName: string; work: WorkEntry[]; restEndsAt: number | null }
function loadActive(): ActiveState | null {
  try { const v = localStorage.getItem(ACTIVE_KEY); return v ? (JSON.parse(v) as ActiveState) : null } catch { return null }
}
function saveActive(s: ActiveState) { try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(s)) } catch { /* 무시 */ } }
function clearActive() { try { localStorage.removeItem(ACTIVE_KEY) } catch { /* 무시 */ } }

function mapById(exs: Exercise[]): Record<number, Exercise> {
  const m: Record<number, Exercise> = {}
  exs.forEach((e) => { if (e.id != null) m[e.id] = e })
  return m
}

type Mode = 'workout' | 'pickRoutine'

interface FinishedSummary { title: string; doneSets: number; totalVolume: number }

export default function Workout() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('workout')

  const [catalog, setCatalog] = useState<Exercise[]>([])
  const [routines, setRoutines] = useState<Routine[]>([])
  const [defaultRest, setDefaultRest] = useState(90)
  // 운동별 가장 최근에 실제로 한 무게·횟수 → 운동을 담을 때 기본값으로 미리 채워준다.
  const [lastPerf, setLastPerf] = useState<Record<number, { weight: number; reps: number }>>({})

  // 시작 제안 모달: 대기 중인 루틴 시작 정보
  const [pending, setPending] = useState<{ built: { id: number; name: string; entries: WorkEntry[] }; rows: StartSuggestionRow[] } | null>(null)
  const [allSessions, setAllSessions] = useState<Session[]>([])
  const [goalSettings, setGoalSettings] = useState<Settings | null>(null)

  const [routineId, setRoutineId] = useState<number>(FREE_ROUTINE_ID)
  const [routineName, setRoutineName] = useState('')
  const [work, setWork] = useState<WorkEntry[]>([])

  // 운동 종료로 기록을 저장하면 완료 화면을 띄운다(바로 이동하지 않음).
  const [finished, setFinished] = useState<FinishedSummary | null>(null)

  // 운동 고르기 카드: 'add'면 새로 추가, 숫자면 그 인덱스 카드의 종목 변경
  const [pickerFor, setPickerFor] = useState<'add' | number | null>(null)

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    if (document.visibilityState === 'hidden') void notifyRestDone()
  })

  const exById = useMemo(() => mapById(catalog), [catalog])
  const addedIds = useMemo(() => new Set(work.map((e) => e.exerciseId)), [work])

  useEffect(() => {
    void (async () => {
      const [exs, rts, sessions, st] = await Promise.all([
        listExercises(), listRoutines(), listAllSessions(), getSettings(),
      ])
      setCatalog(exs); setRoutines(rts); setDefaultRest(st.defaultRestSeconds)
      setAllSessions(sessions); setGoalSettings(st)

      // 운동별 최근 수행 무게·횟수 맵 (날짜 오름차순으로 훑어 최신이 남도록)
      const perf: Record<number, { weight: number; reps: number }> = {}
      for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
        for (const e of s.entries) {
          const done = e.sets.filter((x) => x.status !== 'skipped')
          if (done.length === 0) continue
          const top = done.reduce((a, b) => (b.weight > a.weight ? b : a))
          perf[e.exerciseId] = { weight: top.weight, reps: top.reps }
        }
      }
      setLastPerf(perf)

      // 진행 중이던 자유 운동이 있으면 이어서
      const saved = loadActive()
      if (saved) {
        setRoutineId(saved.routineId); setRoutineName(saved.routineName); setWork(saved.work)
        if (saved.restEndsAt) timer.resume(saved.restEndsAt)
        setReady(true)
        return
      }

      // 홈에서 특정 루틴의 "시작"을 눌러 들어온 경우 그 루틴을 바로 담는다.
      const rid = searchParams.get('routine')
      if (rid) { await startRoutine(Number(rid), sessions, mapById(exs), st, perf) }
      setReady(true)
    })()
    // 마운트 시 1회만. timer.resume은 안정적.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 진행 상태 저장
  useEffect(() => {
    if (!ready) return
    if (work.length === 0 && routineId === FREE_ROUTINE_ID) { clearActive(); return }
    saveActive({ routineId, routineName, work, restEndsAt: timer.endsAt })
  }, [ready, routineId, routineName, work, timer.endsAt])

  // 앱으로 돌아오면 남은 휴식 끝 알림 정리
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') void clearRestNotification() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // 운동의 최근 수행 무게·횟수를 기본 목표로 하는 항목을 만든다.
  function entryFor(ex: Exercise): WorkEntry {
    const weighted = ex.equipment !== 'bodyweight'
    const last = lastPerf[ex.id!]
    return {
      exerciseId: ex.id!,
      targetWeight: weighted ? (last?.weight ?? 20) : 0,
      targetReps: last?.reps ?? 10,
      restSeconds: defaultRest,
      sets: Array(DEFAULT_SETS).fill(null),
    }
  }

  function openPicker() { setPickerFor('add') }

  /** 고르기 카드에서 후보에서 뺄 운동 id (add: 담긴 전체 / 변경: 다른 카드에 담긴 것) */
  const pickerExclude = useMemo(() => {
    if (typeof pickerFor === 'number') {
      return new Set(work.filter((_, i) => i !== pickerFor).map((e) => e.exerciseId))
    }
    return addedIds
  }, [pickerFor, addedIds, work])

  /** ei 카드의 운동을 ex로 교체(목표 무게·횟수는 새 운동의 최근 수행값으로) */
  function swapExercise(ei: number, ex: Exercise) {
    setWork((w) => {
      const next = w.slice()
      const fresh = entryFor(ex)
      next[ei] = { ...next[ei], exerciseId: fresh.exerciseId, targetWeight: fresh.targetWeight, targetReps: fresh.targetReps }
      return next
    })
  }

  /** 고른 운동을 담거나(add) 그 카드의 종목을 교체한다 */
  function onPickExercise(ex: Exercise) {
    if (typeof pickerFor === 'number') {
      swapExercise(pickerFor, ex)
    } else {
      unlockAudio(); requestNotifyPermission()
      setWork((w) => [...w, entryFor(ex)])
    }
    setPickerFor(null)
  }

  /** 검색 픽커에서 직접 추가한 새 운동을 만들어 바로 담는다 */
  async function createAndAdd(draft: { name: string; muscle: Muscle; equipment: Equipment }) {
    const ex: Exercise = {
      name: draft.name, muscle: draft.muscle, equipment: draft.equipment,
      incrementKg: draft.equipment === 'bodyweight' ? 0 : incrementForMuscle(draft.muscle),
    }
    ex.id = await addExercise(ex)
    setCatalog(await listExercises())
    unlockAudio(); requestNotifyPermission()
    setWork((w) => [...w, entryFor(ex)])
    setPickerFor(null)
  }

  // 루틴 항목을 base 무게(직전 수행, 폴백 루틴 저장값)로 만든다.
  function buildEntriesFrom(r: Routine, perf: Record<number, { weight: number; reps: number }>): WorkEntry[] {
    return r.exercises.map((re) => ({
      exerciseId: re.exerciseId,
      targetWeight: perf[re.exerciseId]?.weight ?? re.targetWeight,
      targetReps: re.targetReps,
      restSeconds: re.restSeconds,
      sets: Array(re.targetSets).fill(null),
    }))
  }

  // 루틴 새로 시작: 변화가 있으면 모달(pending), 없으면 바로 commit. 데이터는 인자로.
  async function startRoutine(
    rid: number,
    sessions: Session[],
    exMap: Record<number, Exercise>,
    settings: Settings,
    perf: Record<number, { weight: number; reps: number }>,
  ) {
    unlockAudio(); requestNotifyPermission()
    const r = await getRoutine(rid)
    if (!r?.id) return
    const built = { id: r.id, name: r.name, entries: buildEntriesFrom(r, perf) }
    const rows = buildStartSuggestions(r, sessions, exMap, settings, Date.now(), perf)
    if (rows.length > 0) { setPending({ built, rows }); return }
    commitStart(built)
  }

  function commitStart(built: { id: number; name: string; entries: WorkEntry[] }) {
    setRoutineId(built.id); setRoutineName(built.name); setWork(built.entries)
    setMode('workout')
  }

  // 모달 "이대로 시작": 수정 포함 제안 무게 반영
  function applyPending(weightById: Record<number, number>) {
    if (!pending) return
    const entries = pending.built.entries.map((e) =>
      weightById[e.exerciseId] != null && weightById[e.exerciseId] > 0
        ? { ...e, targetWeight: weightById[e.exerciseId] }
        : e)
    commitStart({ ...pending.built, entries })
    setPending(null)
  }

  async function importRoutine(rid: number) {
    if (work.length > 0) {
      // 진행 중 가져오기 → 모달 없이 합치기
      unlockAudio(); requestNotifyPermission()
      const r = await getRoutine(rid)
      if (!r?.id) return
      const entries = buildEntriesFrom(r, lastPerf)
      const fresh = entries.filter((e) => !addedIds.has(e.exerciseId))
      setWork((w) => [...w, ...fresh])
      if (routineId === FREE_ROUTINE_ID) { setRoutineId(r.id); setRoutineName(r.name) }
      setMode('workout')
      return
    }
    if (!goalSettings) return
    await startRoutine(rid, allSessions, exById, goalSettings, lastPerf)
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

  function record(ei: number, si: number, weight: number, reps: number) {
    const e = work[ei]
    const status = weight === e.targetWeight && reps === e.targetReps ? 'done' : 'modified'
    setSet(ei, si, { status, weight, reps }, true)
  }

  function addSet(ei: number) {
    setWork((w) => {
      const next = w.slice()
      next[ei] = { ...next[ei], sets: [...next[ei].sets, null] }
      return next
    })
  }

  function removeSet(ei: number, si: number) {
    setWork((w) => {
      const next = w.slice()
      next[ei] = { ...next[ei], sets: next[ei].sets.filter((_, i) => i !== si) }
      return next
    })
  }

  function removeExercise(ei: number) {
    setPickerFor(null)
    setWork((w) => w.filter((_, i) => i !== ei))
  }

  async function finish() {
    const entries: SessionEntry[] = []
    const routineExercises: RoutineExercise[] = []
    for (const e of work) {
      const sets = e.sets.slice()
      while (sets.length > 0 && sets[sets.length - 1] == null) sets.pop() // 안 한 마지막 빈 세트는 버린다
      if (sets.length === 0) continue // 한 세트도 안 한 운동은 기록하지 않음
      entries.push({
        exerciseId: e.exerciseId,
        targetWeight: e.targetWeight,
        targetReps: e.targetReps,
        targetSets: sets.length,
        sets: finalizeSets(sets),
      })
      routineExercises.push({
        exerciseId: e.exerciseId,
        targetWeight: e.targetWeight,
        targetReps: e.targetReps,
        targetSets: sets.length,
        restSeconds: e.restSeconds,
      })
    }
    if (entries.length === 0) {
      if (!confirm('기록된 세트가 없어요. 저장하지 않고 나갈까요?')) return
      clearActive(); navigate('/'); return
    }
    // 루틴 없이 한 운동은 그 날짜 이름의 루틴으로 저장하고 세션을 연결 → 다음에 가져와서 이어할 수 있다
    let sessionRoutineId = routineId
    if (routineId === FREE_ROUTINE_ID) {
      const existing = await listRoutines()
      const names = new Set(existing.map((r) => r.name))
      const base = dateRoutineName(new Date())
      let name = base
      for (let n = 2; names.has(name); n++) name = `${base} (${n})`
      sessionRoutineId = await saveRoutine({ name, order: existing.length, exercises: routineExercises })
    }
    await addSession({ routineId: sessionRoutineId, date: new Date().toISOString(), entries, note: '' })
    clearActive()
    // 완료한(건너뛰지 않은) 세트 수와 총 볼륨(무게×횟수)을 요약해 완료 화면으로.
    let doneSets = 0
    let totalVolume = 0
    for (const en of entries) {
      for (const s of en.sets) {
        if (s.status === 'skipped') continue
        doneSets += 1
        totalVolume += s.weight * s.reps
      }
    }
    setFinished({ title: routineName || '운동', doneSets, totalVolume })
  }

  function quit() {
    if (work.some((e) => e.sets.some((s) => s != null)) && !confirm('기록하지 않고 나갈까요?')) return
    clearActive()
    navigate('/')
  }

  if (!ready) return <p className="muted">불러오는 중…</p>

  if (finished) {
    return (
      <FinishCard
        title={finished.title}
        doneSets={finished.doneSets}
        totalVolume={finished.totalVolume}
        onHome={() => navigate('/')}
        onHistory={() => navigate('/history')}
      />
    )
  }

  if (pending) {
    return (
      <StartSuggestModal
        rows={pending.rows}
        onAccept={applyPending}
        onKeep={() => { commitStart(pending.built); setPending(null) }}
      />
    )
  }

  if (mode === 'pickRoutine') {
    return (
      <RoutinePicker
        routines={routines}
        exById={exById}
        onPick={(rid) => void importRoutine(rid)}
        onClose={() => setMode('workout')}
      />
    )
  }

  const totalSets = work.reduce((a, e) => a + e.sets.length, 0)
  const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)

  // ── 빈 화면: 루틴 선택(프레임 2) ──────────────────────────
  if (work.length === 0) {
    return (
      <div>
        <div className="topbar">
          <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/')}>‹</button>
          <h1>운동 시작</h1>
        </div>
        <p className="muted" style={{ margin: '0 0 18px' }}>어떤 루틴으로 할까요?</p>

        {routines.length > 0 && (
          <>
            <p className="section-title">내 루틴</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 18 }}>
              {routines.map((r) => {
                const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
                return (
                  <button className="card between block" key={r.id} style={{ textAlign: 'left', marginBottom: 0 }}
                    onClick={() => void importRoutine(r.id!)}>
                    <div className="row" style={{ gap: 13 }}>
                      <span style={{ width: 7, height: 42, borderRadius: 99, background: 'var(--accent)', flex: '0 0 auto' }} />
                      <div>
                        <div className="title-lg">{r.name}</div>
                        <div className="small-muted">{r.exercises.length}개 운동 · {sets}세트</div>
                      </div>
                    </div>
                    <span aria-hidden style={{
                      width: 42, height: 42, borderRadius: 13, background: 'var(--accent)', color: '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
                      fontSize: 15, paddingLeft: 3,
                    }}>▶</span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {routines.length > 0 && <p className="section-title">루틴 없이 시작</p>}
        {pickerFor === 'add' ? (
          <ExercisePicker catalog={catalog} excludeIds={pickerExclude}
            onPick={onPickExercise} onClose={() => setPickerFor(null)} onCreate={createAndAdd} />
        ) : (
          <button className="card block" disabled={catalog.length === 0} onClick={openPicker}
            style={{ borderStyle: 'dashed', borderColor: 'var(--faint)', textAlign: 'center', padding: 20 }}>
            <span aria-hidden style={{
              width: 48, height: 48, borderRadius: 14, background: 'var(--accent-tint)', color: 'var(--accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 11px',
              fontSize: 24, fontWeight: 700,
            }}>＋</span>
            <span className="title-lg" style={{ display: 'block' }}>루틴 없이 시작</span>
            <span className="small-muted" style={{ display: 'block', marginTop: 4, fontWeight: 500 }}>
              운동을 하나씩 담고, 끝내면 오늘 날짜 루틴으로 저장돼요
            </span>
          </button>
        )}
      </div>
    )
  }

  // ── 진행 화면: 세트 기록 + 휴식 타이머(프레임 5·6) ───────
  return (
    <div>
      <div className="topbar" style={{ marginBottom: 14 }}>
        <button className="backbtn" aria-label="뒤로" onClick={quit}>‹</button>
        <h1>{routineName || '자유 운동'}</h1>
        <button className="hchip" style={{ background: 'var(--ink)', color: '#fff' }} onClick={() => void finish()}>운동 종료</button>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div className="between" style={{ alignItems: 'baseline', marginBottom: 7 }}>
          <span className="small-muted" style={{ fontWeight: 600 }}>전체 진행</span>
          <span>
            <span className="num-font" style={{ fontWeight: 800, fontSize: 15 }}>{doneSets}</span>
            <span className="faint" style={{ fontSize: 12, fontWeight: 600 }}> / {totalSets} 세트</span>
          </span>
        </div>
        <div className="progressbar">
          <span style={{ width: totalSets > 0 ? `${(doneSets / totalSets) * 100}%` : '0%' }} />
        </div>
      </div>

      {timer.running && (
        <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total}
          onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
      )}

      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        // 세트를 하나라도 기록하면 기록이 다른 운동에 붙지 않도록 종목 변경을 닫는다.
        const noSets = e.sets.every((s) => s == null)
        const doneCount = e.sets.filter((s) => s != null).length
        // 이전에 기록한 세트의 무게·횟수를 다음 빈 세트 기본값으로 이어준다.
        let prevW = e.targetWeight
        let prevR = e.targetReps
        const targetLine = weighted
          ? `목표 ${e.targetWeight}kg · ${e.targetReps}회 × ${e.sets.length}세트`
          : `맨몸 · ${e.targetReps}회 × ${e.sets.length}세트`
        return (
          <div key={ei}>
            <div className="card" style={{ borderRadius: 18 }}>
              <div className="between" style={{ marginBottom: 11 }}>
                {noSets ? (
                  <button type="button" className="exname" onClick={() => setPickerFor(pickerFor === ei ? null : ei)}>
                    <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                    {ex && (
                      <span className="small-muted" style={{ display: 'block' }}>
                        {targetLine} ·{' '}
                        <span style={{ color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                          종목 변경 {pickerFor === ei ? '▴' : '▾'}
                        </span>
                      </span>
                    )}
                  </button>
                ) : (
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                    {ex && <span className="small-muted" style={{ display: 'block' }}>{targetLine}</span>}
                  </div>
                )}
                <span className="row" style={{ gap: 8, flex: '0 0 auto' }}>
                  <span className="badge" style={{
                    background: 'var(--surface-50)',
                    color: doneCount > 0 && doneCount === e.sets.length ? 'var(--green-600)' : 'var(--muted)',
                  }}>{doneCount}/{e.sets.length}</span>
                  <button className="small danger" onClick={() => removeExercise(ei)}>삭제</button>
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {e.sets.map((set, si) => {
                  const dW = prevW
                  const dR = prevR
                  if (set && set.status !== 'skipped') { prevW = set.weight; prevR = set.reps }
                  // key에 기본값을 포함 → 앞 세트를 기록해 기본값이 바뀌면 빈 세트가 새 값으로 다시 채워진다.
                  return (
                    <SetRow key={set ? `done-${si}` : `${si}-${dW}-${dR}`} index={si} set={set} weighted={weighted}
                      defaultWeight={dW} defaultReps={dR}
                      onRecord={(w, r) => record(ei, si, w, r)}
                      onUndo={() => setSet(ei, si, null, false)}
                      onRemove={e.sets.length > 1 ? () => removeSet(ei, si) : undefined} />
                  )
                })}
                <button type="button" onClick={() => addSet(ei)} style={{
                  width: '100%', minHeight: 0, padding: 8, borderRadius: 11, boxShadow: 'none',
                  border: '1px dashed var(--border)', background: 'transparent',
                  color: 'var(--faint)', fontSize: 12, fontWeight: 600,
                }}>＋ 세트 추가</button>
              </div>
            </div>
            {pickerFor === ei && noSets && (
              <ExercisePicker title="운동 바꾸기" catalog={catalog} excludeIds={pickerExclude}
                onPick={onPickExercise} onClose={() => setPickerFor(null)} />
            )}
          </div>
        )
      })}

      {/* 운동 더 담기 (picker 열리면 입구 버튼 대신 picker만) */}
      {pickerFor === 'add' ? (
        <ExercisePicker catalog={catalog} excludeIds={pickerExclude}
          onPick={onPickExercise} onClose={() => setPickerFor(null)} onCreate={createAndAdd} />
      ) : (
        <>
          <button className="tint block" disabled={catalog.length === 0} onClick={openPicker}>＋ 운동 추가</button>
          {routines.length > 0 && routineId === FREE_ROUTINE_ID && (
            <>
              <div className="spacer" />
              <button className="ghost block" onClick={() => setMode('pickRoutine')}>📋 루틴 가져오기</button>
            </>
          )}
        </>
      )}

      {routineId === FREE_ROUTINE_ID && (
        <p className="small-muted" style={{ marginTop: 12 }}>
          종료하면 오늘 운동이 "{dateRoutineName(new Date())}"으로 자동 저장돼요. 이름은 설정 → 루틴 관리에서 바꿀 수 있어요.
        </p>
      )}
      <button className="ghost block" onClick={quit}>저장하지 않고 나가기</button>
    </div>
  )
}

function SetRow(props: {
  index: number
  set: SetRecord | null
  weighted: boolean
  defaultWeight: number
  defaultReps: number
  onRecord: (weight: number, reps: number) => void
  onUndo: () => void
  onRemove?: () => void
}) {
  const { index, set, weighted, defaultWeight, defaultReps, onRecord, onUndo, onRemove } = props
  const [w, setW] = useState(defaultWeight)
  const [r, setR] = useState(defaultReps)

  if (set) {
    const skipped = set.status === 'skipped'
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 11, padding: 12, borderRadius: 13,
        background: skipped ? 'var(--surface-50)' : 'var(--green-bg)',
        border: `1px solid ${skipped ? 'var(--border)' : 'var(--green-border)'}`,
      }}>
        <span style={{
          width: 24, height: 24, borderRadius: '50%', flex: '0 0 auto',
          background: skipped ? 'var(--surface-50)' : 'var(--green)', color: skipped ? 'var(--slate-400)' : '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
          border: skipped ? '1px solid var(--border)' : 'none',
        }}>{skipped ? index + 1 : '✓'}</span>
        <span style={{ flex: 1, fontWeight: 700, color: skipped ? 'var(--slate-400)' : 'var(--ink)' }}>
          {skipped ? '건너뜀' : `${weighted ? `${set.weight}kg · ` : ''}${set.reps}회`}
        </span>
        <button className="ghost" style={{ minHeight: 0, padding: '4px 8px' }} onClick={onUndo}>되돌리기</button>
      </div>
    )
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', borderRadius: 13,
      background: '#fff', border: '1px solid var(--border)',
    }}>
      <span style={{
        width: 22, height: 22, borderRadius: '50%', flex: '0 0 auto',
        background: 'var(--surface-50)', color: 'var(--slate-400)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700,
      }}>{index + 1}</span>
      <div className="grow row" style={{ gap: 7, minWidth: 0 }}>
        {weighted ? (
          <Stepper value={w} onChange={setW} step={2.5} decimal unit="kg" ariaLabel="무게" />
        ) : (
          <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>맨몸</span>
        )}
        <Stepper value={r} onChange={setR} step={1} unit="회" ariaLabel="횟수" />
      </div>
      <button className="checkbtn" aria-label="이 세트 완료" onClick={() => onRecord(weighted ? w : 0, r)}
        style={{ minWidth: 40, width: 40, height: 40, minHeight: 40, padding: 0, borderRadius: 12 }}>✓</button>
      {onRemove && (
        <button className="skipbtn" aria-label="이 세트 삭제" onClick={onRemove}
          style={{ minWidth: 40, width: 40, height: 40, minHeight: 40, padding: 0 }}>✕</button>
      )}
    </div>
  )
}

function RoutinePicker(props: {
  routines: Routine[]
  exById: Record<number, Exercise>
  onPick: (routineId: number) => void
  onClose: () => void
}) {
  const { routines, exById, onPick, onClose } = props
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="between" style={{ marginBottom: 4 }}>
          <span className="title-lg">루틴 가져오기</span>
          <button className="hchip" onClick={onClose}>닫기</button>
        </div>
        <p className="muted" style={{ margin: '0 0 14px' }}>가져올 루틴을 고르면 그 루틴의 운동들이 담겨요.</p>
        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 11 }}>
          {routines.map((r) => {
            const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
            return (
              <button className="card between block" key={r.id} style={{ textAlign: 'left', marginBottom: 0 }}
                onClick={() => onPick(r.id!)}>
                <div className="row" style={{ gap: 13 }}>
                  <span style={{ width: 7, height: 42, borderRadius: 99, background: 'var(--accent)', flex: '0 0 auto' }} />
                  <div>
                    <div className="title-lg">{r.name}</div>
                    <div className="small-muted">
                      {r.exercises.map((re) => exById[re.exerciseId]?.name).filter(Boolean).join(', ') || `${r.exercises.length}개 운동 · ${sets}세트`}
                    </div>
                  </div>
                </div>
                <span className="badge" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}>가져오기</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
