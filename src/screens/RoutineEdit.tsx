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
    target: 'add-exercise',
    title: '운동 추가',
    body: '누르면 장비 → 부위 → 종목 순서로 고르는 칸이 열려요. 종목을 고르면 운동이 담기고, 무게·횟수·세트는 담긴 카드에서 정해요.',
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
  const [loadedJson, setLoadedJson] = useState<string | null>(null) // 저장 시점 스냅샷(미저장 편집 감지용)
  const [catalog, setCatalog] = useState<Exercise[]>([])
  const [defaultRest, setDefaultRest] = useState(90)

  // 직접 추가 폼
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('가슴')
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

  // 종목 변경 콤보(장비→부위→종목)가 열려 있는 카드 인덱스
  const [editingIdx, setEditingIdx] = useState<number | null>(null)

  // "+ 운동 추가" 고르기 카드: 장비·부위만 미리 채우고 종목은 직접 골라야 담긴다
  const [picker, setPicker] = useState<{ muscle: Muscle; equipment: Equipment } | null>(null)

  useEffect(() => {
    void (async () => {
      setCatalog(await listExercises())
      setDefaultRest((await getSettings()).defaultRestSeconds)
      if (id) {
        const r = await getRoutine(Number(id))
        if (r) { setRoutine(r); setLoadedJson(JSON.stringify(r)) }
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
    setEditingIdx(null)
    setRoutine((r) => {
      const list = r.exercises.slice()
      const j = idx + dir
      if (j < 0 || j >= list.length) return r
      ;[list[idx], list[j]] = [list[j], list[idx]]
      return { ...r, exercises: list }
    })
  }

  function removeExercise(idx: number) {
    setEditingIdx(null)
    setRoutine((r) => ({ ...r, exercises: r.exercises.filter((_, i) => i !== idx) }))
  }

  /** idx 카드에서 바꿀 수 있는 종목 후보(현재 장비·부위 기준, 다른 카드에 이미 담긴 운동 제외) */
  function swapCandidates(idx: number): Exercise[] {
    const cur = exById[routine.exercises[idx].exerciseId]
    if (!cur) return []
    const usedByOthers = new Set(routine.exercises.filter((_, i) => i !== idx).map((r) => r.exerciseId))
    return catalog.filter((e) =>
      e.muscle === cur.muscle && e.equipment === cur.equipment
      && (e.id === cur.id || !usedByOthers.has(e.id!)),
    )
  }

  /** 종목 변경 콤보에서 장비/부위를 바꾸면 그 조합의 첫 운동으로 교체(횟수·세트는 유지) */
  function changeExerciseFilter(idx: number, patch: { muscle?: Muscle; equipment?: Equipment }) {
    const cur = exById[routine.exercises[idx].exerciseId]
    if (!cur) return
    const muscle = patch.muscle ?? cur.muscle
    const equipment = patch.equipment ?? cur.equipment
    const usedByOthers = new Set(routine.exercises.filter((_, i) => i !== idx).map((r) => r.exerciseId))
    const combo = catalog.filter((e) => e.muscle === muscle && e.equipment === equipment)
    const candidates = combo.filter((e) => e.id === cur.id || !usedByOthers.has(e.id!))
    if (candidates.length === 0) {
      if (combo.length > 0) {
        alert(`${muscle} · ${EQUIPMENT_LABELS[equipment]} 운동은 이미 모두 이 루틴에 담겨 있어요.`)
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
    // 맨몸 운동은 무게 개념이 없으니 0으로 — 숨은 무게가 기록에 남는 것 방지
    updateExercise(idx, { exerciseId: next.id!, ...(next.equipment === 'bodyweight' ? { targetWeight: 0 } : {}) })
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

  /** "+ 운동 추가": 종목이 선택되지 않은 고르기 카드를 연다 (장비·부위는 마지막 운동 기준) */
  function openPicker() {
    const last = routine.exercises.length > 0
      ? exById[routine.exercises[routine.exercises.length - 1].exerciseId]
      : undefined
    setEditingIdx(null)
    setPicker({ muscle: last?.muscle ?? '가슴', equipment: last?.equipment ?? 'freeweight' })
  }

  /** 고르기 카드의 종목 후보 (이미 담긴 운동 제외) */
  const pickerCandidates = picker
    ? catalog.filter((e) => e.muscle === picker.muscle && e.equipment === picker.equipment && !addedIds.has(e.id!))
    : []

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
          <div className="card" key={idx}>
            <div className="between" style={{ marginBottom: 10 }}>
              <button type="button" className="exname" onClick={() => { setPicker(null); setEditingIdx(editingIdx === idx ? null : idx) }}>
                <span className="title-lg">{ex?.name ?? '(삭제된 운동)'}</span>
                {ex && (
                  <span className="small-muted" style={{ display: 'block' }}>
                    {ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]} ·{' '}
                    <span style={{ color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                      종목 변경 {editingIdx === idx ? '▴' : '▾'}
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
            {editingIdx === idx && ex && (
              <>
                <div className="row" style={{ marginBottom: 10 }}>
                  <label className="field">장비
                    <select value={ex.equipment}
                      onChange={(e) => changeExerciseFilter(idx, { equipment: e.target.value as Equipment })}>
                      {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>)}
                    </select>
                  </label>
                  <label className="field">부위
                    <select value={ex.muscle}
                      onChange={(e) => changeExerciseFilter(idx, { muscle: e.target.value as Muscle })}>
                      {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                </div>
                <label className="field" style={{ marginBottom: 10 }}>종목
                  <select value={re.exerciseId}
                    onChange={(e) => updateExercise(idx, { exerciseId: Number(e.target.value) })}>
                    {swapCandidates(idx).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </>
            )}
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
              <select value="" onChange={(e) => { addExerciseRow(Number(e.target.value)); setPicker(null) }}>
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

      {id && (
        <>
          <div className="spacer" />
          <button className="block" onClick={() => {
            const dirty = loadedJson != null && JSON.stringify(routine) !== loadedJson
            if (dirty && !confirm('저장하지 않은 변경이 있어요. 이동하면 그 변경은 사라져요. 그대로 이동할까요?')) return
            navigate(`/routine/${id}/suggest`)
          }}>📈 무게 제안받기</button>
          <p className="small-muted" style={{ marginTop: 8 }}>
            그동안의 기록으로 다음 무게를 계산해 제안해요. 적용하기 전엔 아무것도 안 바뀌어요.
          </p>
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
