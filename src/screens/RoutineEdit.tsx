import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Equipment, Muscle } from '../types'
import { MUSCLES, EQUIPMENTS, EQUIPMENT_LABELS, incrementForMuscle } from '../types'
import {
  getRoutine, saveRoutine, listExercises, addExercise, listRoutines, getSettings,
} from '../repo'

const emptyRoutine = (): Routine => ({ name: '', order: 0, exercises: [] })

export default function RoutineEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [routine, setRoutine] = useState<Routine>(emptyRoutine())
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [defaultRest, setDefaultRest] = useState(90)

  // 인라인 "새 운동" 폼 상태
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('가슴')
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

  useEffect(() => {
    void (async () => {
      setExercises(await listExercises())
      setDefaultRest((await getSettings()).defaultRestSeconds)
      if (id) {
        const r = await getRoutine(Number(id))
        if (r) setRoutine(r)
      }
    })()
  }, [id])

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
      muscle: newMuscle,
      equipment: newEquip,
      incrementKg: newEquip === 'bodyweight' ? 0 : incrementForMuscle(newMuscle),
    })
    setExercises(await listExercises())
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

  const exById = (eid: number) => exercises.find((e) => e.id === eid)

  return (
    <div>
      <h1>{id ? '루틴 편집' : '루틴 만들기'}</h1>
      <input placeholder="루틴 이름 (예: 가슴)" value={routine.name}
        onChange={(e) => update({ name: e.target.value })} />
      <div className="spacer" />

      {routine.exercises.map((re, idx) => {
        const ex = exById(re.exerciseId)
        const bodyweight = ex?.equipment === 'bodyweight'
        return (
          <div className="card" key={idx}>
            <div className="row">
              <strong>{ex?.name ?? '(삭제된 운동)'}</strong>
              <span className="muted">
                {ex ? `${ex.muscle} · ${EQUIPMENT_LABELS[ex.equipment]}` : ''}
              </span>
            </div>
            <div className="row">
              {!bodyweight && (
                <label>무게(kg)<input type="number" inputMode="decimal" value={re.targetWeight}
                  onChange={(e) => updateExercise(idx, { targetWeight: Number(e.target.value) })} /></label>
              )}
              <label>횟수<input type="number" inputMode="numeric" value={re.targetReps}
                onChange={(e) => updateExercise(idx, { targetReps: Number(e.target.value) })} /></label>
              <label>세트<input type="number" inputMode="numeric" value={re.targetSets}
                onChange={(e) => updateExercise(idx, { targetSets: Number(e.target.value) })} /></label>
              <label>휴식(초)<input type="number" inputMode="numeric" value={re.restSeconds}
                onChange={(e) => updateExercise(idx, { restSeconds: Number(e.target.value) })} /></label>
            </div>
            <div className="row">
              <button onClick={() => move(idx, -1)} disabled={idx === 0}>↑</button>
              <button onClick={() => move(idx, 1)} disabled={idx === routine.exercises.length - 1}>↓</button>
              <button onClick={() => removeExercise(idx)}>삭제</button>
            </div>
          </div>
        )
      })}

      <div className="card">
        <div className="muted">운동 추가</div>
        <div className="row">
          <select value="" onChange={(e) => { if (e.target.value) addExerciseRow(Number(e.target.value)) }}>
            <option value="">목록에서 선택…</option>
            {MUSCLES.map((m) => {
              const inGroup = exercises.filter((e) => e.muscle === m)
              if (inGroup.length === 0) return null
              return (
                <optgroup key={m} label={m}>
                  {inGroup.map((e) => (
                    <option key={e.id} value={e.id}>{e.name} ({EQUIPMENT_LABELS[e.equipment]})</option>
                  ))}
                </optgroup>
              )
            })}
          </select>
          <button onClick={() => setShowNew((v) => !v)}>{showNew ? '닫기' : '+ 직접 추가'}</button>
        </div>

        {showNew && (
          <>
            <div className="spacer" />
            <input placeholder="새 운동 이름" value={newName}
              onChange={(e) => setNewName(e.target.value)} />
            <div className="row">
              <label>부위
                <select value={newMuscle} onChange={(e) => setNewMuscle(e.target.value as Muscle)}>
                  {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label>장비
                <select value={newEquip} onChange={(e) => setNewEquip(e.target.value as Equipment)}>
                  {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
                </select>
              </label>
            </div>
            <button className="primary" onClick={() => void createExercise()}>추가</button>
          </>
        )}
      </div>

      <div className="row">
        <button className="primary" onClick={() => void save()}>저장</button>
        <button onClick={() => navigate('/')}>취소</button>
      </div>
    </div>
  )
}
