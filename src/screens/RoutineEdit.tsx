import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, SetTarget, Equipment, Muscle } from '../types'
import { EQUIPMENT_LABELS, incrementForMuscle } from '../types'
import {
  getRoutine, saveRoutine, deleteRoutine, listExercises, addExercise, listRoutines, getSettings,
} from '../repo'
import Stepper from '../components/Stepper'
import ExercisePicker from '../components/ExercisePicker'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'

/** 카드 우측 순서 이동 화살표(연한 회색 라운드 사각, 끝이면 흐리게) */
const reorderBtn = (disabled: boolean): CSSProperties => ({
  width: 28, height: 28, minHeight: 0, padding: 0, flex: '0 0 auto',
  borderRadius: 9, background: 'var(--surface-50)', border: 'none',
  color: 'var(--ink)', fontSize: 13, fontWeight: 700, boxShadow: 'none',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  opacity: disabled ? 0.35 : 1,
})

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

  /** 세트별 목표 켜기/끄기. 켜면 현재 무게·횟수를 세트 수만큼 펼치고, 끄면 1세트 값으로 접는다. */
  function toggleSetTargets(idx: number, on: boolean) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (on) {
        const st: SetTarget[] = Array.from({ length: Math.max(1, re.targetSets) },
          () => ({ weight: re.targetWeight, reps: re.targetReps }))
        list[idx] = { ...re, setTargets: st }
      } else {
        const first = re.setTargets?.[0]
        list[idx] = {
          ...re,
          targetWeight: first?.weight ?? re.targetWeight,
          targetReps: first?.reps ?? re.targetReps,
          targetSets: re.setTargets?.length ?? re.targetSets,
          setTargets: undefined,
        }
      }
      return { ...r, exercises: list }
    })
  }

  /** 세트 수 변경. 세트별 목표가 켜져 있으면 배열 길이를 맞춘다(늘리면 마지막 값 복사). */
  function setSetCount(idx: number, n: number) {
    const count = Math.max(1, n)
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (re.setTargets) {
        const cur = re.setTargets
        const last = cur[cur.length - 1] ?? { weight: re.targetWeight, reps: re.targetReps }
        const next = Array.from({ length: count }, (_, i) => cur[i] ?? { ...last })
        list[idx] = { ...re, setTargets: next, targetSets: count }
      } else {
        list[idx] = { ...re, targetSets: count }
      }
      return { ...r, exercises: list }
    })
  }

  /** 세트별 목표에서 si번째 세트의 무게/횟수 변경 */
  function setPerSet(idx: number, si: number, patch: Partial<SetTarget>) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (!re.setTargets) return r
      const st = re.setTargets.slice()
      st[si] = { ...st[si], ...patch }
      list[idx] = { ...re, setTargets: st }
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

  /** 검색 픽커에서 직접 추가한 새 운동을 만들어 바로 담는다 */
  async function createAndAdd(draft: { name: string; muscle: Muscle; equipment: Equipment }) {
    const newId = await addExercise({
      name: draft.name,
      muscle: draft.muscle,
      equipment: draft.equipment,
      incrementKg: draft.equipment === 'bodyweight' ? 0 : incrementForMuscle(draft.muscle),
    })
    setCatalog(await listExercises())
    addExerciseRow(newId)
    setPickerFor(null)
  }

  async function save() {
    if (!routine.name.trim()) { alert('루틴 이름을 입력하세요'); return }
    if (routine.exercises.length === 0) { alert('운동을 하나 이상 추가하세요'); return }
    let order = routine.order
    if (!id) order = (await listRoutines()).length
    // 세트별 목표가 있으면 대표값(targetSets/targetWeight/targetReps)을 동기화 → 기존 읽기 코드 호환
    const normalized = routine.exercises.map((re) =>
      re.setTargets && re.setTargets.length > 0
        ? { ...re, targetSets: re.setTargets.length, targetWeight: re.setTargets[0].weight, targetReps: re.setTargets[0].reps }
        : re)
    await saveRoutine({ ...routine, order, exercises: normalized })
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
      <div className="between" style={{ marginBottom: 16 }}>
        <h1 className="title-lg" style={{ fontSize: 20 }}>{id ? '루틴 편집' : '루틴 만들기'}</h1>
        <button className="hchip muted-chip" onClick={() => navigate('/')}>취소</button>
      </div>

      <div className="section-title" style={{ margin: '0 2px 6px' }}>루틴 이름</div>
      <input placeholder="예: 가슴" data-tour="routine-name" value={routine.name}
        onChange={(e) => update({ name: e.target.value })}
        style={{ fontWeight: 700, marginBottom: 18 }} />

      <h2>이 루틴의 운동 <span className="faint">({routine.exercises.length})</span></h2>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {routine.exercises.length === 0 && (
        <div className="card" style={{
          border: '1px dashed var(--border)', background: 'var(--bg)', boxShadow: 'none',
          textAlign: 'center', padding: 22, color: 'var(--slate-400)',
          fontSize: 13, fontWeight: 500,
        }}>
          아직 운동이 없어요. 아래에서 추가해요.
        </div>
      )}

      {routine.exercises.map((re, idx) => {
        const ex = exById[re.exerciseId]
        const bodyweight = ex?.equipment === 'bodyweight'
        const last = idx === routine.exercises.length - 1
        return (
          <div key={idx}>
            <div className="card">
              <div className="between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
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
                <div className="row" style={{ gap: 5, flex: '0 0 auto' }}>
                  <button style={reorderBtn(idx === 0)} onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="위로">↑</button>
                  <button style={reorderBtn(last)} onClick={() => move(idx, 1)} disabled={last} aria-label="아래로">↓</button>
                </div>
              </div>
              {re.setTargets ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {re.setTargets.map((st, si) => (
                    <div className="row" key={si} style={{ alignItems: 'flex-end', gap: 8 }}>
                      <span className="small-muted" style={{ width: 40, flex: '0 0 auto', fontWeight: 600 }}>{si + 1}세트</span>
                      {!bodyweight && (
                        <div className="field" style={{ gap: 4 }}><span>무게(kg)</span>
                          <Stepper decimal step={2.5} value={st.weight} ariaLabel={`${si + 1}세트 무게`}
                            onChange={(n) => setPerSet(idx, si, { weight: n })} />
                        </div>
                      )}
                      <div className="field" style={{ gap: 4 }}><span>횟수</span>
                        <Stepper value={st.reps} ariaLabel={`${si + 1}세트 횟수`}
                          onChange={(n) => setPerSet(idx, si, { reps: n })} />
                      </div>
                    </div>
                  ))}
                  <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                    <div className="field" style={{ gap: 4 }}><span>세트</span>
                      <Stepper value={re.targetSets} ariaLabel="세트"
                        onChange={(n) => setSetCount(idx, n)} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                  {!bodyweight && (
                    <div className="field" style={{ gap: 4 }}><span>무게(kg)</span>
                      <Stepper decimal step={2.5} value={re.targetWeight} ariaLabel="무게(kg)"
                        onChange={(n) => updateExercise(idx, { targetWeight: n })} />
                    </div>
                  )}
                  <div className="field" style={{ gap: 4 }}><span>횟수</span>
                    <Stepper value={re.targetReps} ariaLabel="횟수"
                      onChange={(n) => updateExercise(idx, { targetReps: n })} />
                  </div>
                  <div className="field" style={{ gap: 4 }}><span>세트</span>
                    <Stepper value={re.targetSets} ariaLabel="세트"
                      onChange={(n) => setSetCount(idx, n)} />
                  </div>
                </div>
              )}
              <div className="between" style={{ marginTop: 9, alignItems: 'center' }}>
                <button type="button" className="ghost"
                  style={{ minHeight: 0, padding: '2px 4px', color: 'var(--accent)', fontSize: 11, fontWeight: 700 }}
                  onClick={() => toggleSetTargets(idx, !re.setTargets)}>
                  {re.setTargets ? '세트 공통으로' : '세트별로 다르게'}
                </button>
                <button className="ghost" onClick={() => removeExercise(idx)}
                  style={{ minHeight: 0, padding: '2px 4px', color: 'var(--amber)', fontSize: 11, fontWeight: 600 }}>
                  삭제
                </button>
              </div>
            </div>
            {pickerFor === idx && (
              <ExercisePicker title="운동 바꾸기" catalog={catalog} excludeIds={pickerExclude}
                onPick={pickExercise} onClose={() => setPickerFor(null)} />
            )}
          </div>
        )
      })}
      </div>

      {pickerFor === 'add' && (
        <ExercisePicker catalog={catalog} excludeIds={pickerExclude}
          onPick={pickExercise} onClose={() => setPickerFor(null)} onCreate={createAndAdd} />
      )}

      {pickerFor !== 'add' && (
        <button className="tint block" data-tour="add-exercise" disabled={catalog.length === 0} onClick={openPicker}>
          ＋ 운동 추가
        </button>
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
      <button className="dark block" data-tour="save-routine" onClick={() => void save()}>저장</button>
      {id && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button className="ghost" onClick={() => void remove()}
            style={{ color: 'var(--amber)', fontSize: 13, fontWeight: 700 }}>
            이 루틴 삭제
          </button>
        </div>
      )}

      <CoachMarks tourId="routine-edit" steps={ROUTINE_TOUR} />
    </div>
  )
}
