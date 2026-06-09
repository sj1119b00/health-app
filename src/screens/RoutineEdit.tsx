import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise } from '../types'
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
    const name = prompt('운동 이름?')
    if (!name) return
    const isBody = confirm('맨몸 운동인가요? (확인=맨몸, 취소=무게)')
    const isLower = !isBody && confirm('하체 운동인가요? (확인=하체, 취소=상체)')
    const newId = await addExercise({
      name, kind: isBody ? 'bodyweight' : 'weighted',
      bodyPart: isLower ? 'lower' : 'upper', incrementKg: isBody ? 0 : isLower ? 5 : 2.5,
    })
    setExercises(await listExercises())
    addExerciseRow(newId)
  }

  async function save() {
    if (!routine.name.trim()) { alert('루틴 이름을 입력하세요'); return }
    let order = routine.order
    if (!id) order = (await listRoutines()).length
    await saveRoutine({ ...routine, order })
    navigate('/')
  }

  const exById = (eid: number) => exercises.find((e) => e.id === eid)

  return (
    <div>
      <h1>{id ? '루틴 편집' : '루틴 만들기'}</h1>
      <input placeholder="루틴 이름 (예: 상체)" value={routine.name}
        onChange={(e) => update({ name: e.target.value })} />
      <div className="spacer" />

      {routine.exercises.map((re, idx) => {
        const ex = exById(re.exerciseId)
        return (
          <div className="card" key={idx}>
            <div className="row">
              <strong>{ex?.name ?? '(삭제된 운동)'}</strong>
              <span className="muted">{ex?.kind === 'bodyweight' ? '맨몸' : '무게'}</span>
            </div>
            <div className="row">
              {ex?.kind !== 'bodyweight' && (
                <label>무게(kg)<input type="number" value={re.targetWeight}
                  onChange={(e) => updateExercise(idx, { targetWeight: Number(e.target.value) })} /></label>
              )}
              <label>횟수<input type="number" value={re.targetReps}
                onChange={(e) => updateExercise(idx, { targetReps: Number(e.target.value) })} /></label>
              <label>세트<input type="number" value={re.targetSets}
                onChange={(e) => updateExercise(idx, { targetSets: Number(e.target.value) })} /></label>
              <label>휴식(초)<input type="number" value={re.restSeconds}
                onChange={(e) => updateExercise(idx, { restSeconds: Number(e.target.value) })} /></label>
            </div>
            <div className="row">
              <button onClick={() => move(idx, -1)}>↑</button>
              <button onClick={() => move(idx, 1)}>↓</button>
              <button onClick={() => removeExercise(idx)}>삭제</button>
            </div>
          </div>
        )
      })}

      <div className="card">
        <div className="muted">운동 추가</div>
        <div className="row">
          <select defaultValue="" onChange={(e) => { if (e.target.value) addExerciseRow(Number(e.target.value)) }}>
            <option value="">기존 운동 선택…</option>
            {exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <button onClick={() => void createExercise()}>+ 새 운동</button>
        </div>
      </div>

      <div className="row">
        <button className="primary" onClick={() => void save()}>저장</button>
        <button onClick={() => navigate('/')}>취소</button>
      </div>
    </div>
  )
}
