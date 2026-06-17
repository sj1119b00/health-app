import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Equipment, Muscle } from '../types'
import { MUSCLES, EQUIPMENTS, EQUIPMENT_LABELS, incrementForMuscle } from '../types'
import {
  getRoutine, saveRoutine, deleteRoutine, listExercises, addExercise, listRoutines, getSettings,
} from '../repo'
import NumberField from '../components/NumberField'
import ExercisePicker from '../components/ExercisePicker'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'

const ROUTINE_TOUR: CoachStep[] = [
  {
    target: 'routine-name',
    title: '루틴 이름',
    body: '예: 가슴, 등/이두처럼 알아보기 쉬운 이름을 지어요.',
  },
  {
    target: 'add-exercise',
    title: '운동 추가',
    body: '누르면 검색창이 열려요. 운동 이름을 검색하거나 부위 칩으로 걸러서 골라 담아요. 무게·횟수·세트는 담긴 카드에서 정해요.',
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

  // 직접 추가 폼
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('가슴')
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

  // 운동 고르기 카드: 'add'면 새로 추가, 숫자면 그 인덱스 카드의 종목 변경
  const [pickerFor, setPickerFor] = useState<'add' | number | null>(null)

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
    setPickerFor(null)
    setRoutine((r) => {
      const list = r.exercises.slice()
      const j = idx + dir
      if (j < 0 || j >= list.length) return r
      ;[list[idx], list[j]] = [list[j], list[idx]]
      return { ...r, exercises: list }
    })
  }

  function removeExercise(idx: number) {
    setPickerFor(null)
    setRoutine((r) => ({ ...r, exercises: r.exercises.filter((_, i) => i !== idx) }))
  }

  function addExerciseRow(exerciseId: number) {
    if (addedIds.has(exerciseId)) return // 중복 방지
    setRoutine((r) => ({
      ...r,
      exercises: [...r.exercises, { exerciseId, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: defaultRest }],
    }))
  }

  /** 직접 추가 폼 열기: 마지막 카드의 부위·장비를 기본값으로 */
  function openCustomForm() {
    const last = routine.exercises.length > 0
      ? exById[routine.exercises[routine.exercises.length - 1].exerciseId]
      : undefined
    if (last) {
      setNewMuscle(last.muscle)
      setNewEquip(last.equipment)
    }
    setShowNew(true)
  }

  function openPicker() { setPickerFor('add') }

  /** 고르기 카드에서 후보에서 뺄 운동 id (add: 담긴 전체 / 변경: 다른 카드에 담긴 것) */
  const pickerExclude = useMemo(() => {
    if (typeof pickerFor === 'number') {
      return new Set(routine.exercises.filter((_, i) => i !== pickerFor).map((r) => r.exerciseId))
    }
    return addedIds
  }, [pickerFor, addedIds, routine.exercises])

  /** 고른 운동을 추가하거나(add) 그 카드의 종목을 교체한다 */
  function pickExercise(ex: Exercise) {
    if (typeof pickerFor === 'number') {
      // 맨몸으로 바꾸면 무게는 0으로 — 숨은 무게가 기록에 남는 것 방지
      updateExercise(pickerFor, { exerciseId: ex.id!, ...(ex.equipment === 'bodyweight' ? { targetWeight: 0 } : {}) })
    } else {
      addExerciseRow(ex.id!)
    }
    setPickerFor(null)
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
        <p className="muted" style={{ marginTop: 0 }}>아래 "+ 운동 추가" 버튼으로 운동을 담아 보세요.</p>
      )}
      {routine.exercises.map((re, idx) => {
        const ex = exById[re.exerciseId]
        const bodyweight = ex?.equipment === 'bodyweight'
        return (
          <div key={idx}>
            <div className="card">
              <div className="between" style={{ marginBottom: 10 }}>
                <button type="button" className="exname" onClick={() => setPickerFor(pickerFor === idx ? null : idx)}>
                  <span className="title-lg">{ex?.name ?? '(삭제된 운동)'}</span>
                  {ex && (
                    <span className="small-muted" style={{ display: 'block' }}>
                      {ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]} ·{' '}
                      <span style={{ color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                        종목 변경 {pickerFor === idx ? '▴' : '▾'}
                      </span>
                    </span>
                  )}
                </button>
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
            {pickerFor === idx && (
              <ExercisePicker title="운동 바꾸기" catalog={catalog} excludeIds={pickerExclude}
                onPick={pickExercise} onClose={() => setPickerFor(null)} />
            )}
          </div>
        )
      })}

      {pickerFor === 'add' && (
        <ExercisePicker catalog={catalog} excludeIds={pickerExclude}
          onPick={pickExercise} onClose={() => setPickerFor(null)} />
      )}

      <div className="spacer" />
      <button className="primary block" data-tour="add-exercise" disabled={catalog.length === 0} onClick={openPicker}>
        + 운동 추가
      </button>

      <div className="spacer" />
      {!showNew ? (
        <button className="block" data-tour="custom-add" onClick={openCustomForm}>+ 목록에 없는 운동 직접 추가</button>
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
            <button className="primary grow" onClick={() => void createExercise()}>추가</button>
            <button onClick={() => { setShowNew(false); setNewName('') }}>닫기</button>
          </div>
        </div>
      )}

      {/* 새 루틴이고 아직 비어 있을 때만: 만들기 시작하면 숨겨 입력 손실(이동) 방지 */}
      {!id && routine.exercises.length === 0 && (
        <>
          <div className="spacer" />
          <button className="block" onClick={() => navigate('/recommended')}>⭐ 추천 루틴에서 가져오기</button>
          <p className="small-muted" style={{ marginTop: 8 }}>유명 보디빌더 루틴을 그대로 가져와 무게만 맞추면 돼요.</p>
        </>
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
