import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Session, SessionEntry, SetRecord, Settings, Equipment, Muscle } from '../types'
import { MUSCLES, EQUIPMENTS, EQUIPMENT_LABELS, incrementForMuscle, FREE_ROUTINE_ID } from '../types'
import {
  listExercises, listRoutines, getRoutine, listAllSessions,
  addSession, addExercise, getSettings, saveRoutine,
} from '../repo'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import NumberField from '../components/NumberField'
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

  // 종목 변경 콤보(장비→부위→종목)가 열려 있는 카드 인덱스
  const [editingIdx, setEditingIdx] = useState<number | null>(null)

  // "+ 운동 추가" 고르기 카드: 장비·부위만 미리 채우고 종목은 직접 골라야 담긴다
  const [picker, setPicker] = useState<{ muscle: Muscle; equipment: Equipment } | null>(null)

  // 직접 추가 폼
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('가슴')
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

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

  /** "+ 운동 추가": 종목이 선택되지 않은 고르기 카드를 연다 (장비·부위는 마지막 운동 기준) */
  function openPicker() {
    const lastEx = work.length > 0 ? exById[work[work.length - 1].exerciseId] : undefined
    setEditingIdx(null)
    setPicker({ muscle: lastEx?.muscle ?? '가슴', equipment: lastEx?.equipment ?? 'freeweight' })
  }

  /** 고르기 카드의 종목 후보 (이미 담긴 운동 제외) */
  const pickerCandidates = picker
    ? catalog.filter((e) => e.muscle === picker.muscle && e.equipment === picker.equipment && !addedIds.has(e.id!))
    : []

  /** 고르기 카드에서 종목을 고르면 담는다 */
  function pickExercise(ex: Exercise) {
    unlockAudio(); requestNotifyPermission()
    setWork((w) => [...w, entryFor(ex)])
    setPicker(null)
  }

  /** ei 카드에서 바꿀 수 있는 종목 후보(현재 장비·부위 기준, 다른 카드에 이미 담긴 운동 제외) */
  function swapCandidates(ei: number): Exercise[] {
    const cur = exById[work[ei].exerciseId]
    if (!cur) return []
    const usedByOthers = new Set(work.filter((_, i) => i !== ei).map((e) => e.exerciseId))
    return catalog.filter((e) =>
      e.muscle === cur.muscle && e.equipment === cur.equipment
      && (e.id === cur.id || !usedByOthers.has(e.id!)),
    )
  }

  /** ei 카드의 운동을 ex로 교체(목표 무게·횟수는 새 운동의 최근 수행값으로) */
  function swapExercise(ei: number, ex: Exercise) {
    setWork((w) => {
      const next = w.slice()
      const fresh = entryFor(ex)
      next[ei] = { ...next[ei], exerciseId: fresh.exerciseId, targetWeight: fresh.targetWeight, targetReps: fresh.targetReps }
      return next
    })
  }

  /** 종목 변경 콤보에서 장비/부위를 바꾸면 그 조합의 첫 운동으로 교체 */
  function changeExerciseFilter(ei: number, patch: { muscle?: Muscle; equipment?: Equipment }) {
    const cur = exById[work[ei].exerciseId]
    if (!cur) return
    const muscle = patch.muscle ?? cur.muscle
    const equipment = patch.equipment ?? cur.equipment
    const usedByOthers = new Set(work.filter((_, i) => i !== ei).map((e) => e.exerciseId))
    const combo = catalog.filter((e) => e.muscle === muscle && e.equipment === equipment)
    const candidates = combo.filter((e) => e.id === cur.id || !usedByOthers.has(e.id!))
    if (candidates.length === 0) {
      if (combo.length > 0) {
        alert(`${muscle} · ${EQUIPMENT_LABELS[equipment]} 운동은 이미 모두 담겨 있어요.`)
      } else {
        // 직접 추가 폼을 이 조합에 맞춰 바로 열어 안내가 사실이 되게 한다
        setNewMuscle(muscle)
        setNewEquip(equipment)
        setShowNew(true)
        alert(`${muscle} · ${EQUIPMENT_LABELS[equipment]} 운동이 없어요. 아래 "직접 추가"로 만들어 담을 수 있어요.`)
      }
      return
    }
    const next = candidates.find((e) => e.id === cur.id) ?? candidates[0]
    swapExercise(ei, next)
  }

  /** 직접 추가 폼 열기: 마지막 카드의 부위·장비를 기본값으로 */
  function openCustomForm() {
    const lastEx = work.length > 0 ? exById[work[work.length - 1].exerciseId] : undefined
    if (lastEx) { setNewMuscle(lastEx.muscle); setNewEquip(lastEx.equipment) }
    setShowNew(true)
  }

  async function createExercise() {
    const name = newName.trim()
    if (!name) { alert('운동 이름을 입력하세요'); return }
    const ex: Exercise = {
      name, muscle: newMuscle, equipment: newEquip,
      incrementKg: newEquip === 'bodyweight' ? 0 : incrementForMuscle(newMuscle),
    }
    ex.id = await addExercise(ex)
    setCatalog(await listExercises())
    unlockAudio(); requestNotifyPermission()
    setWork((w) => [...w, entryFor(ex)])
    setShowNew(false); setNewName('')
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
    setEditingIdx(null)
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
    navigate('/')
  }

  function quit() {
    if (work.some((e) => e.sets.some((s) => s != null)) && !confirm('기록하지 않고 나갈까요?')) return
    clearActive()
    navigate('/')
  }

  if (!ready) return <p className="muted">불러오는 중…</p>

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

  return (
    <div>
      <div className="topbar">
        <h1>{routineName || '자유 운동'}</h1>
        {work.length > 0
          ? <span className="muted">{doneSets}/{totalSets} 세트</span>
          : <button className="ghost" onClick={() => navigate('/')}>취소</button>}
      </div>

      {timer.running && (
        <div className="timer">
          <span className="t">{timer.secondsLeft}s</span>
          <button onClick={() => timer.addTime(30)}>+30초</button>
          <button onClick={timer.skip}>건너뛰기</button>
        </div>
      )}

      {work.length === 0 && (
        <>
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>
              운동을 시작했어요! 💪<br />
              {routines.length > 0
                ? '내 루틴을 골라 시작하거나, 한 운동씩 바로 담아서 기록하세요.'
                : '한 운동씩 바로 담아서 기록하세요.'}
            </p>
          </div>
          {routines.length > 0 && <h2>내 루틴</h2>}
          {routines.map((r) => (
            <button className="card between block" key={r.id} style={{ textAlign: 'left' }}
              onClick={() => void importRoutine(r.id!)}>
              <div>
                <div className="title-lg">{r.name}</div>
                <div className="small-muted">
                  {r.exercises.map((re) => exById[re.exerciseId]?.name).filter(Boolean).join(', ') || `${r.exercises.length}개 운동`}
                </div>
              </div>
              <span className="badge">시작</span>
            </button>
          ))}
        </>
      )}

      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        // 세트를 하나라도 기록하면 기록이 다른 운동에 붙지 않도록 종목 변경을 닫는다.
        const noSets = e.sets.every((s) => s == null)
        // 이전에 기록한 세트의 무게·횟수를 다음 빈 세트 기본값으로 이어준다.
        let prevW = e.targetWeight
        let prevR = e.targetReps
        return (
          <div className="card" key={ei}>
            <div className="between" style={{ marginBottom: 6 }}>
              {noSets ? (
                <button type="button" className="exname" onClick={() => { setPicker(null); setEditingIdx(editingIdx === ei ? null : ei) }}>
                  <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                  {ex && (
                    <span className="small-muted" style={{ display: 'block' }}>
                      {ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]} ·{' '}
                      <span style={{ color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                        종목 변경 {editingIdx === ei ? '▴' : '▾'}
                      </span>
                    </span>
                  )}
                </button>
              ) : (
                <div>
                  <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                  {ex && (
                    <span className="small-muted" style={{ display: 'block' }}>
                      {ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]}
                    </span>
                  )}
                </div>
              )}
              <button className="small danger" onClick={() => removeExercise(ei)}>삭제</button>
            </div>
            {editingIdx === ei && noSets && ex && (
              <>
                <div className="row" style={{ marginBottom: 10 }}>
                  <label className="field">장비
                    <select value={ex.equipment}
                      onChange={(ev) => changeExerciseFilter(ei, { equipment: ev.target.value as Equipment })}>
                      {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
                    </select>
                  </label>
                  <label className="field">부위
                    <select value={ex.muscle}
                      onChange={(ev) => changeExerciseFilter(ei, { muscle: ev.target.value as Muscle })}>
                      {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                </div>
                <label className="field" style={{ marginBottom: 10 }}>종목
                  <select value={e.exerciseId}
                    onChange={(ev) => { const next = exById[Number(ev.target.value)]; if (next) swapExercise(ei, next) }}>
                    {swapCandidates(ei).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </>
            )}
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
            <div className="spacer" />
            <button className="small block" onClick={() => addSet(ei)}>+ 세트 추가</button>
          </div>
        )
      })}

      {/* 이미 루틴으로 운동 중이면 가져오기 버튼은 숨긴다 */}
      {work.length > 0 && routines.length > 0 && routineId === FREE_ROUTINE_ID && (
        <>
          <div className="spacer" />
          <button className="block" onClick={() => setMode('pickRoutine')}>📋 루틴 가져오기</button>
        </>
      )}
      {picker && (
        <div className="card">
          <div className="between" style={{ marginBottom: 10 }}>
            <span className="title-lg">운동 고르기</span>
            <button className="small" onClick={() => setPicker(null)}>닫기</button>
          </div>
          <div className="row" style={{ marginBottom: 10 }}>
            <label className="field">장비
              <select value={picker.equipment}
                onChange={(e) => setPicker({ ...picker, equipment: e.target.value as Equipment })}>
                {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
              </select>
            </label>
            <label className="field">부위
              <select value={picker.muscle}
                onChange={(e) => setPicker({ ...picker, muscle: e.target.value as Muscle })}>
                {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          {pickerCandidates.length > 0 ? (
            <label className="field">종목
              <select value="" onChange={(e) => { const ex = exById[Number(e.target.value)]; if (ex) pickExercise(ex) }}>
                <option value="" disabled>운동을 고르세요</option>
                {pickerCandidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          ) : (
            <p className="small-muted" style={{ margin: 0 }}>
              이 조합의 운동이 없거나 모두 담겨 있어요. 다른 장비·부위를 고르거나 아래 "직접 추가"로 만들어 보세요.
            </p>
          )}
        </div>
      )}

      <div className="spacer" />
      <button className="block" disabled={catalog.length === 0} onClick={openPicker}>+ 운동 추가</button>
      <div className="spacer" />
      {!showNew ? (
        <button className="block" onClick={openCustomForm}>+ 목록에 없는 운동 직접 추가</button>
      ) : (
        <div className="card">
          <label className="field">새 운동 이름
            <input placeholder="예: 케이블 플라이" value={newName} onChange={(ev) => setNewName(ev.target.value)} />
          </label>
          <div className="spacer" />
          <div className="row">
            <label className="field">장비
              <select value={newEquip} onChange={(ev) => setNewEquip(ev.target.value as Equipment)}>
                {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
              </select>
            </label>
            <label className="field">부위
              <select value={newMuscle} onChange={(ev) => setNewMuscle(ev.target.value as Muscle)}>
                {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          <div className="spacer" />
          <div className="row">
            <button className="primary grow" onClick={() => void createExercise()}>추가하고 담기</button>
            <button onClick={() => { setShowNew(false); setNewName('') }}>닫기</button>
          </div>
        </div>
      )}

      {work.length > 0 && (
        <>
          <div className="spacer" />
          {routineId === FREE_ROUTINE_ID && (
            <p className="small-muted" style={{ marginTop: 0 }}>
              종료하면 오늘 운동이 "{dateRoutineName(new Date())}"으로 자동 저장돼요. 이름은 설정 → 루틴 관리에서 바꿀 수 있어요.
            </p>
          )}
          <button className="primary block" onClick={() => void finish()}>운동 종료</button>
        </>
      )}
      <div className="spacer" />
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
        <button className="checkbtn" aria-label="이 세트 완료" onClick={() => onRecord(weighted ? w : 0, r)}>✓</button>
        {onRemove && <button className="skipbtn" aria-label="이 세트 삭제" onClick={onRemove}>✕</button>}
      </div>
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
    <div>
      <div className="topbar">
        <h1>루틴 가져오기</h1>
        <button className="ghost" onClick={onClose}>닫기</button>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>가져올 루틴을 고르면 그 루틴의 운동들이 담겨요.</p>
      {routines.map((r) => (
        <button className="card between block" key={r.id} style={{ textAlign: 'left' }} onClick={() => onPick(r.id!)}>
          <div>
            <div className="title-lg">{r.name}</div>
            <div className="small-muted">
              {r.exercises.map((re) => exById[re.exerciseId]?.name).filter(Boolean).join(', ') || `${r.exercises.length}개 운동`}
            </div>
          </div>
          <span className="badge">가져오기</span>
        </button>
      ))}
    </div>
  )
}

