import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, SetTarget, Equipment, Muscle } from '../types'
import { EQUIPMENT_LABELS, incrementForMuscle, incrementFor } from '../types'
import {
  getRoutine, saveRoutine, deleteRoutine, listExercises, addExercise, listRoutines, getSettings, latestBodyMetric,
  addBodyMetricSynced,
} from '../repo'
import { estimateOneRmFromBody } from '../logic/bodyEstimate'
import { appConfirm, appAlert } from '../lib/dialog'
import { prescribe } from '../logic/prescription'
import Stepper from '../components/Stepper'
import ExercisePicker from '../components/ExercisePicker'
import BodyCompPrompt from '../components/BodyCompPrompt'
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
  // 펼친 운동 카드 인덱스(기본 접힘). 저장 상태 표시용 스냅샷.
  const [expanded, setExpanded] = useState<number | null>(null)
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(emptyRoutine()))
  // 체성분이 오래됐을 때 화면 이탈 없이 제자리에서 새로 적는 시트(편집 중 내용 유실 방지)
  const [bodyPrompt, setBodyPrompt] = useState(false)

  useEffect(() => {
    void (async () => {
      setCatalog(await listExercises())
      setDefaultRest((await getSettings()).defaultRestSeconds)
      if (id) {
        const r = await getRoutine(Number(id))
        if (r) { setRoutine(r); setSavedSnapshot(JSON.stringify(r)) }
      }
    })()
  }, [id])

  // 저장 안 된 변경이 있는지(현재 루틴 ≠ 마지막 저장 스냅샷)
  const dirty = JSON.stringify(routine) !== savedSnapshot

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

  /** 세트별 목표에서 si번째 세트를 드롭세트로 켜기/끄기(현재 무게·횟수로 드롭 2단계 시드). */
  function toggleSetDrop(idx: number, si: number, on: boolean) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (!re.setTargets) return r
      const st = re.setTargets.slice()
      const cur = st[si]
      st[si] = on
        ? { ...cur, drops: [{ weight: cur.weight, reps: cur.reps }, { weight: cur.weight, reps: cur.reps }] }
        : { weight: cur.drops?.[0].weight ?? cur.weight, reps: cur.drops?.[0].reps ?? cur.reps }
      list[idx] = { ...re, setTargets: st }
      return { ...r, exercises: list }
    })
  }
  function setDropStep(idx: number, si: number, di: number, patch: Partial<{ weight: number; reps: number }>) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      if (!re.setTargets?.[si]?.drops) return r
      const st = re.setTargets.slice()
      const drops = st[si].drops!.slice()
      drops[di] = { ...drops[di], ...patch }
      st[si] = { ...st[si], drops, weight: drops[0].weight, reps: drops[0].reps }
      list[idx] = { ...re, setTargets: st }
      return { ...r, exercises: list }
    })
  }
  function addDropStep(idx: number, si: number) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      const drops0 = re.setTargets?.[si]?.drops
      if (!drops0) return r
      const st = re.setTargets!.slice()
      const last = drops0[drops0.length - 1]
      st[si] = { ...st[si], drops: [...drops0, { weight: last.weight, reps: last.reps }] }
      list[idx] = { ...re, setTargets: st }
      return { ...r, exercises: list }
    })
  }
  function removeDropStep(idx: number, si: number, di: number) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const re = list[idx]
      const drops0 = re.setTargets?.[si]?.drops
      if (!drops0) return r
      const st = re.setTargets!.slice()
      const drops = drops0.filter((_, i) => i !== di)
      st[si] = drops.length < 2
        ? { weight: (drops[0] ?? st[si]).weight, reps: (drops[0] ?? st[si]).reps }
        : { ...st[si], drops, weight: drops[0].weight, reps: drops[0].reps }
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
    setExpanded(null) // 기본 무게·횟수·세트는 항상 보이므로 세부 설정은 접힌 채로 추가
    setRoutine((r) => ({
      ...r,
      exercises: [...r.exercises, { exerciseId, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: defaultRest }],
    }))
  }

  /** 신체정보로 추정한 시작 무게를 빈 무게 칸(0)에만 채운다(추천만 — 확인 후 적용, 값 있는 칸은 안 건드림). */
  async function autoWeight() {
    const st = await getSettings()
    if (!st.bodyWeightKg || st.bodyWeightKg <= 0) {
      if (await appConfirm('자동 무게 추천에 신체정보(몸무게 등)가 필요해요', { message: '지금 입력할까요?', confirmText: '입력하기' })) navigate('/body')
      return
    }
    // 마지막 체성분 기록이 한 달 넘었으면 새로 기록할지 물어본다(원하면 갱신).
    const latest = await latestBodyMetric()
    if (latest) {
      const days = Math.floor((Date.now() - new Date(latest.date).getTime()) / 86_400_000)
      if (days > 30 && (await appConfirm(`마지막 체성분 기록이 ${days}일 전이에요`, { message: '지금 몸무게를 새로 기록할까요?', confirmText: '새로 기록' }))) { setBodyPrompt(true); return }
    }
    const proposals = routine.exercises
      .map((re, idx) => {
        const ex = exById[re.exerciseId]
        if (!ex || ex.equipment === 'bodyweight') return null
        if (re.targetWeight > 0 || re.setTargets) return null // 이미 정한 값/세트별 목표는 안 건드림
        const est = estimateOneRmFromBody(ex.muscle, st)
        if (!est) return null
        const p = prescribe(st.goal, est.value, ex.incrementKg || incrementForMuscle(ex.muscle))
        return { idx, name: ex.name, weight: p.weight }
      })
      .filter((p): p is { idx: number; name: string; weight: number } => p != null)
    if (proposals.length === 0) {
      await appAlert('자동으로 채울 빈 무게 칸이 없어요', { message: '이미 무게가 있거나 맨몸 운동이에요.' })
      return
    }
    const detail = proposals.map((p) => `· ${p.name} ${p.weight}kg`).join('\n')
    if (!(await appConfirm('이 무게로 채울까요?', { message: `내 신체정보로 추정한 시작 무게예요.\n\n${detail}\n\n대략 추정·참고예요. 빈 무게 칸만 채워요.`, confirmText: '채우기' }))) return
    setRoutine((r) => {
      const list = r.exercises.slice()
      for (const p of proposals) list[p.idx] = { ...list[p.idx], targetWeight: p.weight }
      return { ...r, exercises: list }
    })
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
      incrementKg: incrementFor(draft.muscle, false, draft.equipment),
    })
    setCatalog(await listExercises())
    addExerciseRow(newId)
    setPickerFor(null)
  }

  async function save() {
    if (!routine.name.trim()) { void appAlert('루틴 이름을 입력하세요'); return }
    if (routine.exercises.length === 0) { void appAlert('운동을 하나 이상 추가하세요'); return }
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
    if (!(await appConfirm('이 루틴을 삭제할까요?', { confirmText: '삭제', danger: true }))) return
    await deleteRoutine(Number(id))
    navigate('/')
  }

  return (
    <div>
      <div className="between" style={{ marginBottom: 16 }}>
        <h1 className="title-lg" style={{ fontSize: 20 }}>{id ? '루틴 편집' : '루틴 만들기'}</h1>
        <button className="hchip muted-chip" onClick={() => navigate('/')}>취소</button>
      </div>

      <div className="section-title" style={{ margin: '0 2px 6px' }}>이름</div>
      <input placeholder="예: 가슴" aria-label="루틴 이름" data-tour="routine-name" value={routine.name}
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
        const detailOpen = expanded === idx
        return (
          <div key={idx}>
            <div className="card">
              <div className="between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
                {ex ? (
                  <button type="button" className="exname" style={{ minWidth: 0, textAlign: 'left' }}
                    onClick={() => setPickerFor(pickerFor === idx ? null : idx)} aria-label={`${ex.name} 종목 변경`}>
                    <span className="title-lg" style={{ display: 'block' }}>{ex.name}</span>
                    <span className="small-muted" style={{ display: 'block' }}>{EQUIPMENT_LABELS[ex.equipment]} · {ex.muscle}</span>
                    <span style={{ display: 'block', marginTop: 2, color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>종목 변경 {pickerFor === idx ? '▴' : '▾'}</span>
                  </button>
                ) : (
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">(삭제된 운동)</div>
                  </div>
                )}
                <div className="row" style={{ gap: 5, flex: '0 0 auto' }}>
                  <button style={reorderBtn(idx === 0)} onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="위로">↑</button>
                  <button style={reorderBtn(last)} onClick={() => move(idx, 1)} disabled={last} aria-label="아래로">↓</button>
                </div>
              </div>

              {/* 무게 · 횟수 · 세트 (세트별 목표면 세트별 편집) — 항상 표시 */}
              <div>
                  {re.setTargets ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {re.setTargets.map((st, si) => {
                        const isDrop = !!st.drops && st.drops.length > 0
                        return (
                          <div key={si}>
                            <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                              <span className="small-muted" style={{ width: 40, flex: '0 0 auto', fontWeight: 600 }}>{si + 1}세트</span>
                              {isDrop ? (
                                <span className="small-muted" style={{ flex: 1, fontWeight: 700, color: 'var(--accent)' }}>드롭세트</span>
                              ) : (
                                <>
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
                                </>
                              )}
                              {!bodyweight && (
                                <button type="button" className="ghost" aria-label={`${si + 1}세트 드롭세트`}
                                  style={{ minHeight: 0, padding: '4px 8px', color: 'var(--accent)', fontSize: 11, fontWeight: 700, flex: '0 0 auto' }}
                                  onClick={() => toggleSetDrop(idx, si, !isDrop)}>
                                  {isDrop ? '일반' : '드롭'}
                                </button>
                              )}
                            </div>
                            {isDrop && (
                              <div style={{ marginTop: 6, paddingLeft: 48, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {st.drops!.map((dr, di) => (
                                  <div className="row" key={di} style={{ alignItems: 'flex-end', gap: 8 }}>
                                    <span className="small-muted" style={{ width: 16, flex: '0 0 auto', fontWeight: 700 }}>{di + 1}</span>
                                    <div className="field" style={{ gap: 4 }}><span>무게(kg)</span>
                                      <Stepper decimal step={2.5} value={dr.weight} ariaLabel={`${si + 1}세트 드롭 ${di + 1} 무게`}
                                        onChange={(n) => setDropStep(idx, si, di, { weight: n })} />
                                    </div>
                                    <div className="field" style={{ gap: 4 }}><span>횟수</span>
                                      <Stepper value={dr.reps} ariaLabel={`${si + 1}세트 드롭 ${di + 1} 횟수`}
                                        onChange={(n) => setDropStep(idx, si, di, { reps: n })} />
                                    </div>
                                    {st.drops!.length > 1 && (
                                      <button type="button" className="ghost" aria-label={`드롭 ${di + 1} 삭제`}
                                        style={{ minHeight: 0, padding: '4px 8px', color: 'var(--amber)', fontSize: 12, fontWeight: 700, flex: '0 0 auto' }}
                                        onClick={() => removeDropStep(idx, si, di)}>✕</button>
                                    )}
                                  </div>
                                ))}
                                <button type="button" onClick={() => addDropStep(idx, si)} style={{
                                  alignSelf: 'flex-start', minHeight: 0, padding: '4px 8px', borderRadius: 8, boxShadow: 'none',
                                  border: '1px dashed var(--accent-tint-border)', background: 'var(--accent-tint)', color: 'var(--accent)', fontSize: 11, fontWeight: 700,
                                }}>＋ 드롭 추가</button>
                              </div>
                            )}
                          </div>
                        )
                      })}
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
              </div>

              {/* 세트별 다르게(드롭세트 포함) 토글 — 드롭세트는 '세트별' 모드에서만 설정 가능 */}
              <button type="button" className="ghost"
                style={{ minHeight: 0, padding: '8px 2px 2px', marginTop: 2, color: 'var(--accent)', fontSize: 12, fontWeight: 700, display: 'block' }}
                onClick={() => toggleSetTargets(idx, !re.setTargets)}>
                {re.setTargets
                  ? '세트 공통으로 되돌리기'
                  : bodyweight ? '세트마다 다르게 (세트별 횟수)' : '세트마다 다르게 (드롭세트·세트별 무게)'}
              </button>

              {/* 세부 설정 (접힘): 휴식 */}
              <button type="button" className="ghost"
                style={{ minHeight: 0, padding: '7px 2px 2px', marginTop: 2, color: 'var(--accent)', fontSize: 12, fontWeight: 700, display: 'block' }}
                onClick={() => setExpanded(detailOpen ? null : idx)} aria-expanded={detailOpen}>
                세부 설정 {detailOpen ? '▴' : '▾'}
              </button>
              {detailOpen && (
                <div style={{ marginTop: 6 }}>
                  <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                    <div className="field" style={{ gap: 4 }}><span>휴식(초)</span>
                      <Stepper value={re.restSeconds} step={5} ariaLabel="휴식 시간"
                        onChange={(n) => updateExercise(idx, { restSeconds: n })} />
                    </div>
                  </div>
                </div>
              )}

              {/* 삭제 — 항상 */}
              <div style={{ textAlign: 'right', marginTop: 8 }}>
                <button className="ghost" onClick={() => removeExercise(idx)}
                  style={{ minHeight: 44, padding: '8px 12px', margin: '-8px -8px -8px 0', color: 'var(--amber)', fontSize: 12, fontWeight: 700 }}>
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

      {routine.exercises.length > 0 && (
        <>
          <div className="spacer" />
          <button className="ghost block" onClick={() => void autoWeight()}>🤖 신체정보로 무게 자동 채우기</button>
          <p className="small-muted" style={{ marginTop: 6 }}>빈 무게 칸만 내 신체정보로 추정해 채워요(참고). 적용은 확인 후에만요.</p>
        </>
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
      {dirty && (
        <p className="small-muted" style={{ textAlign: 'center', marginBottom: 8, color: 'var(--amber)', fontWeight: 700, fontSize: 12 }}>
          ● 저장 안 된 변경사항이 있어요
        </p>
      )}
      <button className="dark block" data-tour="save-routine" onClick={() => void save()}>저장</button>
      {id && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button className="ghost" onClick={() => void remove()}
            style={{ color: 'var(--amber)', fontSize: 13, fontWeight: 700 }}>
            이 루틴 삭제
          </button>
        </div>
      )}

      {/* 오래된 체성분 갱신: 제자리 시트로 받아 편집 내용을 유지하고, 저장 후 새 값으로 자동 채우기를 이어간다 */}
      {bodyPrompt && (
        <BodyCompPrompt
          fields={['weight', 'muscle', 'fat']}
          onSave={(m) => { setBodyPrompt(false); void addBodyMetricSynced(m).then(() => autoWeight()) }}
          onSkip={() => setBodyPrompt(false)}
        />
      )}

      <CoachMarks tourId="routine-edit" steps={ROUTINE_TOUR} />
    </div>
  )
}
