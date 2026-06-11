import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Exercise, Routine, SessionEntry, SetRecord, Equipment, Muscle } from '../types'
import { MUSCLES, EQUIPMENTS, EQUIPMENT_LABELS, incrementForMuscle, FREE_ROUTINE_ID } from '../types'
import {
  listExercises, listRoutines, getRoutine, getLatestSession, listAllSessions,
  addSession, addExercise, getSettings,
} from '../repo'
import { suggestNextTargets } from '../logic/suggest'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import NumberField from '../components/NumberField'

// 자유 운동: 루틴 없이 시작해서 그때그때 운동을 담아 기록한다. 루틴을 통째로 가져올 수도 있다.
interface WorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  restSeconds: number
  sets: (SetRecord | null)[]
}

const DEFAULT_SETS = 3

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

type Mode = 'workout' | 'pickRoutine' | 'pickExercise'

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

  const [routineId, setRoutineId] = useState<number>(FREE_ROUTINE_ID)
  const [routineName, setRoutineName] = useState('')
  const [work, setWork] = useState<WorkEntry[]>([])

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    if (document.visibilityState === 'hidden') void notifyRestDone()
  })

  const exById = useMemo(() => mapById(catalog), [catalog])
  const addedIds = useMemo(() => new Set(work.map((e) => e.exerciseId)), [work])

  // 루틴의 운동들을 오늘 목표(자동 제안 무게)로 환산해 WorkEntry 배열로 만든다.
  async function buildRoutineEntries(rid: number, exs: Exercise[]): Promise<{ id: number; name: string; entries: WorkEntry[] } | null> {
    const r = await getRoutine(rid)
    if (!r?.id) return null
    const last = await getLatestSession(r.id)
    const sugg = suggestNextTargets(r, last ?? null, mapById(exs))
    const entries: WorkEntry[] = r.exercises.map((re, i) => ({
      exerciseId: re.exerciseId,
      targetWeight: sugg[i].suggestedWeight,
      targetReps: re.targetReps,
      restSeconds: re.restSeconds,
      sets: Array(re.targetSets).fill(null),
    }))
    return { id: r.id, name: r.name, entries }
  }

  useEffect(() => {
    void (async () => {
      const [exs, rts, sessions, st] = await Promise.all([
        listExercises(), listRoutines(), listAllSessions(), getSettings(),
      ])
      setCatalog(exs); setRoutines(rts); setDefaultRest(st.defaultRestSeconds)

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
      if (rid) {
        unlockAudio(); requestNotifyPermission()
        const built = await buildRoutineEntries(Number(rid), exs)
        if (built) { setRoutineId(built.id); setRoutineName(built.name); setWork(built.entries) }
      }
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

  function addExerciseToWork(ex: Exercise) {
    if (ex.id == null || addedIds.has(ex.id)) return
    unlockAudio(); requestNotifyPermission()
    const weighted = ex.equipment !== 'bodyweight'
    const last = lastPerf[ex.id]
    setWork((w) => [...w, {
      exerciseId: ex.id!,
      targetWeight: weighted ? (last?.weight ?? 20) : 0,
      targetReps: last?.reps ?? 10,
      restSeconds: defaultRest,
      sets: Array(DEFAULT_SETS).fill(null),
    }])
    setMode('workout')
  }

  async function importRoutine(rid: number) {
    unlockAudio(); requestNotifyPermission()
    const built = await buildRoutineEntries(rid, catalog)
    if (!built) return
    // 이미 담긴 운동은 빼고 추가
    const fresh = built.entries.filter((e) => !addedIds.has(e.exerciseId))
    setWork((w) => [...w, ...fresh])
    // 아직 루틴이 정해지지 않았으면 이 루틴 기준으로 기록(다음 운동 무게 제안에 반영)
    if (routineId === FREE_ROUTINE_ID) { setRoutineId(built.id); setRoutineName(built.name) }
    setMode('workout')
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
    setWork((w) => w.filter((_, i) => i !== ei))
  }

  async function finish() {
    const entries: SessionEntry[] = []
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
    }
    if (entries.length === 0) {
      if (!confirm('기록된 세트가 없어요. 저장하지 않고 나갈까요?')) return
      clearActive(); navigate('/'); return
    }
    await addSession({ routineId, date: new Date().toISOString(), entries, note: '' })
    clearActive()
    navigate('/')
  }

  function quit() {
    if (work.some((e) => e.sets.some((s) => s != null)) && !confirm('기록하지 않고 나갈까요?')) return
    clearActive()
    navigate('/')
  }

  if (!ready) return <p className="muted">불러오는 중…</p>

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

  if (mode === 'pickExercise') {
    return (
      <ExercisePicker
        catalog={catalog}
        addedIds={addedIds}
        onAdd={addExerciseToWork}
        onCreated={async () => { setCatalog(await listExercises()) }}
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
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            운동을 시작했어요! 💪<br />
            루틴을 가져오거나, 한 운동씩 바로 담아서 기록하세요.
          </p>
        </div>
      )}

      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        // 이전에 기록한 세트의 무게·횟수를 다음 빈 세트 기본값으로 이어준다.
        let prevW = e.targetWeight
        let prevR = e.targetReps
        return (
          <div className="card" key={ei}>
            <div className="between" style={{ marginBottom: 6 }}>
              <div>
                <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                {ex && (
                  <span className="small-muted" style={{ display: 'block' }}>
                    {ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]}
                  </span>
                )}
              </div>
              <button className="small danger" onClick={() => removeExercise(ei)}>삭제</button>
            </div>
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

      <div className="spacer" />
      <button className="block" onClick={() => setMode('pickRoutine')} disabled={routines.length === 0}>
        📋 루틴 가져오기
      </button>
      <div className="spacer" />
      <button className="block" onClick={() => setMode('pickExercise')}>+ 운동 추가</button>

      {work.length > 0 && (
        <>
          <div className="spacer" />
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

function ExercisePicker(props: {
  catalog: Exercise[]
  addedIds: Set<number>
  onAdd: (ex: Exercise) => void
  onCreated: () => Promise<void>
  onClose: () => void
}) {
  const { catalog, addedIds, onAdd, onCreated, onClose } = props
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<Muscle | ''>('')
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('가슴')
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return catalog.filter((e) =>
      !addedIds.has(e.id!)
      && (muscle === '' || e.muscle === muscle)
      && (term === '' || e.name.toLowerCase().includes(term)),
    )
  }, [catalog, addedIds, q, muscle])

  async function create() {
    const name = newName.trim()
    if (!name) { alert('운동 이름을 입력하세요'); return }
    const id = await addExercise({
      name, muscle: newMuscle, equipment: newEquip,
      incrementKg: newEquip === 'bodyweight' ? 0 : incrementForMuscle(newMuscle),
    })
    await onCreated()
    setShowNew(false); setNewName('')
    onAdd({ id, name, muscle: newMuscle, equipment: newEquip, incrementKg: newEquip === 'bodyweight' ? 0 : incrementForMuscle(newMuscle) })
  }

  return (
    <div>
      <div className="topbar">
        <h1>운동 추가</h1>
        <button className="ghost" onClick={onClose}>닫기</button>
      </div>

      <input placeholder="운동 검색 (예: 벤치)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="spacer" />
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <button className={`small${muscle === '' ? ' primary' : ''}`} onClick={() => setMuscle('')}>전체</button>
        {MUSCLES.map((m) => (
          <button key={m} className={`small${muscle === m ? ' primary' : ''}`} onClick={() => setMuscle(m)}>{m}</button>
        ))}
      </div>
      <div className="spacer" />

      {filtered.length === 0 && (
        <p className="muted">조건에 맞는 운동이 없어요. 아래에서 직접 추가해 보세요.</p>
      )}
      {filtered.map((e) => (
        <button className="card between block" key={e.id} style={{ textAlign: 'left' }} onClick={() => onAdd(e)}>
          <div>
            <div className="title-lg">{e.name}</div>
            <div className="small-muted">{e.muscle} · {EQUIPMENT_LABELS[e.equipment]}</div>
          </div>
          <span className="badge">담기</span>
        </button>
      ))}

      <div className="spacer" />
      {!showNew ? (
        <button className="block" onClick={() => setShowNew(true)}>+ 목록에 없는 운동 직접 추가</button>
      ) : (
        <div className="card">
          <label className="field">새 운동 이름
            <input placeholder="예: 케이블 플라이" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </label>
          <div className="spacer" />
          <div className="row">
            <label className="field">장비
              <select value={newEquip} onChange={(e) => setNewEquip(e.target.value as Equipment)}>
                {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
              </select>
            </label>
            <label className="field">부위
              <select value={newMuscle} onChange={(e) => setNewMuscle(e.target.value as Muscle)}>
                {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          <div className="spacer" />
          <div className="row">
            <button className="primary grow" onClick={() => void create()}>추가하고 담기</button>
            <button onClick={() => { setShowNew(false); setNewName('') }}>닫기</button>
          </div>
        </div>
      )}
    </div>
  )
}
