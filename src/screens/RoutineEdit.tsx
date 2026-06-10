import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Equipment, Muscle } from '../types'
import { MUSCLES, EQUIPMENTS, EQUIPMENT_LABELS, incrementForMuscle } from '../types'
import {
  getRoutine, saveRoutine, deleteRoutine, listExercises, addExercise, listRoutines, getSettings,
} from '../repo'
import NumberField from '../components/NumberField'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'

const ROUTINE_TOUR: CoachStep[] = [
  {
    target: 'routine-name',
    title: '루틴 이름',
    body: '예: 가슴, 등/이두처럼 알아보기 쉬운 이름을 지어요.',
  },
  {
    target: 'muscle-chips',
    title: '부위 선택',
    body: '부위를 누르면 아래 운동 목록이 바뀌어요.',
  },
  {
    target: 'exercise-list',
    title: '운동 담기',
    body: '운동을 탭하면 이 루틴에 담겨요. 담은 운동은 위에서 무게·횟수·세트를 정할 수 있어요.',
  },
  {
    target: 'custom-add',
    title: '직접 추가',
    body: '목록에 없는 운동은 직접 만들어서 담을 수 있어요.',
  },
  {
    target: 'save-routine',
    title: '저장',
    body: '다 담았으면 저장을 누르세요. 홈에서 시작을 누르면 오늘의 목표 무게를 확인하고 운동을 시작할 수 있어요.',
  },
]

const emptyRoutine = (): Routine => ({ name: '', order: 0, exercises: [] })

export default function RoutineEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [routine, setRoutine] = useState<Routine>(emptyRoutine())
  const [catalog, setCatalog] = useState<Exercise[]>([])
  const [defaultRest, setDefaultRest] = useState(90)
  const [muscle, setMuscle] = useState<Muscle>('가슴')

  // 직접 추가 폼
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

  useEffect(() => {
    void (async () => {
      setCatalog(await listExercises())
      setDefaultRest((await getSettings()).defaultRestSeconds)
      if (id) {
        const r = await getRoutine(Number(id))
        if (r) setRoutine(r)
      }
    })()
  }, [id])

  const exById = useMemo(() => {
    const m: Record<number, Exercise> = {}
    catalog.forEach((e) => { if (e.id != null) m[e.id] = e })
    return m
  }, [catalog])

  const addedIds = useMemo(() => new Set(routine.exercises.map((re) => re.exerciseId)), [routine.exercises])
  const filtered = useMemo(() => catalog.filter((e) => e.muscle === muscle), [catalog, muscle])

  function update(patch: Partial<Routine>) {
    setRoutine((r) => ({ ...r, ...patch }))
  }

  function updateExercise(idx: number, patch: Partial<RoutineExercise>) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      list[idx] = { ...list[idx], ...patch }
      return { ...r, exercises: list }
    })
  }

  function move(idx: number, dir: -1 | 1) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const j = idx + dir
      if (j < 0 || j >= list.length) return r
      ;[list[idx], list[j]] = [list[j], list[idx]]
      return { ...r, exercises: list }
    })
  }

  function removeExercise(idx: number) {
    setRoutine((r) => ({ ...r, exercises: r.exercises.filter((_, i) => i !== idx) }))
  }

  function addExerciseRow(exerciseId: number) {
    if (addedIds.has(exerciseId)) return // 중복 방지
    setRoutine((r) => ({
      ...r,
      exercises: [...r.exercises, { exerciseId, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: defaultRest }],
    }))
  }

  async function createExercise() {
    const name = newName.trim()
    if (!name) { alert('운동 이름을 입력하세요'); return }
    const newId = await addExercise({
      name,
      muscle,
      equipment: newEquip,
      incrementKg: newEquip === 'bodyweight' ? 0 : incrementForMuscle(muscle),
    })
    setCatalog(await listExercises())
    addExerciseRow(newId)
    setShowNew(false)
    setNewName('')
  }

  async function save() {
    if (!routine.name.trim()) { alert('루틴 이름을 입력하세요'); return }
    if (routine.exercises.length === 0) { alert('운동을 하나 이상 추가하세요'); return }
    let order = routine.order
    if (!id) order = (await listRoutines()).length
    await saveRoutine({ ...routine, order })
    navigate('/')
  }

  async function remove() {
    if (!id) return
    if (!confirm('이 루틴을 삭제할까요?')) return
    await deleteRoutine(Number(id))
    navigate('/')
  }

  return (
    <div>
      <div className="topbar">
        <h1>{id ? '루틴 편집' : '루틴 만들기'}</h1>
        <button className="ghost" onClick={() => navigate('/')}>취소</button>
      </div>

      <label className="field">루틴 이름
        <input placeholder="예: 가슴" data-tour="routine-name" value={routine.name}
          onChange={(e) => update({ name: e.target.value })} />
      </label>
      <div className="spacer" />

      <h2>이 루틴의 운동 ({routine.exercises.length})</h2>
      {routine.exercises.length === 0 && (
        <p className="muted" style={{ marginTop: 0 }}>아래에서 부위를 고르고 운동을 탭해 추가하세요.</p>
      )}
      {routine.exercises.map((re, idx) => {
        const ex = exById[re.exerciseId]
        const bodyweight = ex?.equipment === 'bodyweight'
        return (
          <div className="card" key={idx}>
            <div className="between" style={{ marginBottom: 10 }}>
              <div>
                <div className="title-lg">{ex?.name ?? '(삭제된 운동)'}</div>
                {ex && <div className="small-muted">{ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]}</div>}
              </div>
              <div className="row">
                <button className="small" onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="위로">↑</button>
                <button className="small" onClick={() => move(idx, 1)} disabled={idx === routine.exercises.length - 1} aria-label="아래로">↓</button>
                <button className="small danger" onClick={() => removeExercise(idx)}>삭제</button>
              </div>
            </div>
            <div className="row">
              {!bodyweight && (
                <label className="field">무게(kg)
                  <NumberField decimal value={re.targetWeight} onChange={(n) => updateExercise(idx, { targetWeight: n })} />
                </label>
              )}
              <label className="field">횟수
                <NumberField value={re.targetReps} onChange={(n) => updateExercise(idx, { targetReps: n })} />
              </label>
              <label className="field">세트
                <NumberField value={re.targetSets} onChange={(n) => updateExercise(idx, { targetSets: n })} />
              </label>
            </div>
          </div>
        )
      })}

      <div className="spacer" />
      <h2>운동 추가</h2>
      <div className="chips" data-tour="muscle-chips">
        {MUSCLES.map((m) => (
          <button key={m} className={`chip${muscle === m ? ' on' : ''}`} onClick={() => setMuscle(m)}>{m}</button>
        ))}
      </div>

      {filtered.map((e) => {
        const added = addedIds.has(e.id!)
        return (
          <button key={e.id} className={`listrow${added ? ' added' : ''}`} data-tour="exercise-list"
            onClick={() => addExerciseRow(e.id!)} disabled={added}>
            <span>
              <span className="name">{e.name}</span>{' '}
              <span className="tag">{EQUIPMENT_LABELS[e.equipment]}</span>
            </span>
            <span className="plus">{added ? '✓' : '+'}</span>
          </button>
        )
      })}

      <div className="spacer" />
      {!showNew ? (
        <button className="block" data-tour="custom-add" onClick={() => setShowNew(true)}>+ 목록에 없는 운동 직접 추가</button>
      ) : (
        <div className="card">
          <label className="field">새 운동 이름 ({muscle})
            <input placeholder="예: 케이블 플라이" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </label>
          <div className="spacer" />
          <label className="field">장비
            <select value={newEquip} onChange={(e) => setNewEquip(e.target.value as Equipment)}>
              {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
            </select>
          </label>
          <div className="spacer" />
          <div className="row">
            <button className="primary grow" onClick={() => void createExercise()}>추가</button>
            <button onClick={() => { setShowNew(false); setNewName('') }}>닫기</button>
          </div>
        </div>
      )}

      <div className="spacer" />
      <button className="primary block" data-tour="save-routine" onClick={() => void save()}>저장</button>
      {id && (
        <>
          <div className="spacer" />
          <button className="danger block" onClick={() => void remove()}>루틴 삭제</button>
        </>
      )}

      <CoachMarks tourId="routine-edit" steps={ROUTINE_TOUR} />
    </div>
  )
}
