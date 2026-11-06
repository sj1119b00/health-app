import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, SetTarget, Equipment, Muscle } from '../types'
import { incrementForMuscle, incrementFor } from '../types'
import {
  getRoutine, saveRoutine, deleteRoutine, listExercises, addExercise, listRoutines, getSettings, latestBodyMetric,
  addBodyMetricSynced,
} from '../repo'
import { estimateOneRmFromBody } from '../logic/bodyEstimate'
import { appConfirm, appAlert } from '../lib/dialog'
import { prescribe } from '../logic/prescription'
import { t, tn } from '../i18n'
import { muscleLabel, equipLabel } from '../i18n/labels'
import { exName } from '../data/exerciseNamesEn'
import { kgToDisplay, displayToKg, unitLabel, stepInDisplay, fmtWeight } from '../lib/weight'
import Stepper from '../components/Stepper'
import ExercisePicker from '../components/ExercisePicker'
import BodyCompPrompt from '../components/BodyCompPrompt'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import { PageTop } from '../routineChange/rdoParts'
import '../styles/rd-routines.css'

/** 카드 우측 순서 이동 화살표(연한 회색 라운드 사각, 끝이면 흐리게) */
const reorderBtn = (disabled: boolean): CSSProperties => ({
  width: 28, height: 28, minHeight: 0, padding: 0, flex: '0 0 auto',
  borderRadius: 9, background: 'var(--surface-50)', border: 'none',
  color: 'var(--ink)', fontSize: 13, fontWeight: 700, boxShadow: 'none',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  opacity: disabled ? 0.35 : 1,
})

function routineTour(): CoachStep[] {
  return [
    {
      target: 'routine-name',
      title: t('routine.name'),
      body: t('routine.tour.name.body'),
    },
    {
      target: 'add-exercise',
      title: t('workout.addExercise'),
      body: t('routine.tour.addExercise.body'),
    },
    {
      target: 'save-routine',
      title: t('common.save'),
      body: t('routine.tour.save.body'),
    },
  ]
}

const emptyRoutine = (): Routine => ({ name: '', order: 0, exercises: [] })

export default function RoutineEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  // 저장·취소·삭제 뒤 돌아갈 곳: 루틴 관리는 루틴 탭이 기본, 운동 시작 화면에서 만들러 왔으면 그리로
  const location = useLocation()
  const backTo = (location.state as { from?: string } | null)?.from === '/workout' ? '/workout' : '/routines'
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
  // 취소(아이폰은 가장자리 스와이프로도 눌린다): 저장 안 된 변경이 있으면 한 번 묻는다
  async function cancel() {
    if (dirty && !(await appConfirm(t('routine.discard.title'), { confirmText: t('routine.discard.cta'), danger: true }))) return
    navigate(backTo, { replace: true })
  }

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
      if (await appConfirm(t('routine.autoWeight.needBody.title'), { message: t('routine.autoWeight.needBody.msg'), confirmText: t('routine.autoWeight.needBody.cta') })) navigate('/body')
      return
    }
    // 마지막 체성분 기록이 한 달 넘었으면 새로 기록할지 물어본다(원하면 갱신).
    const latest = await latestBodyMetric()
    if (latest) {
      const days = Math.floor((Date.now() - new Date(latest.date).getTime()) / 86_400_000)
      if (days > 30 && (await appConfirm(t('routine.autoWeight.stale.title', { days }), { message: t('routine.autoWeight.stale.msg'), confirmText: t('routine.autoWeight.stale.cta') }))) { setBodyPrompt(true); return }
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
      await appAlert(t('routine.autoWeight.none.title'), { message: t('routine.autoWeight.none.msg') })
      return
    }
    const detail = proposals.map((p) => t('routine.autoWeight.confirm.item', { name: exName(p.name), weight: fmtWeight(p.weight) })).join('\n')
    if (!(await appConfirm(t('routine.autoWeight.confirm.title'), { message: t('routine.autoWeight.confirm.msg', { detail }), confirmText: t('routine.autoWeight.confirm.cta') }))) return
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
    if (!routine.name.trim()) { void appAlert(t('routine.validation.needName')); return }
    if (routine.exercises.length === 0) { void appAlert(t('routine.validation.needExercise')); return }
    let order = routine.order
    if (!id) order = (await listRoutines()).length
    // 세트별 목표가 있으면 대표값(targetSets/targetWeight/targetReps)을 동기화 → 기존 읽기 코드 호환
    const normalized = routine.exercises.map((re) =>
      re.setTargets && re.setTargets.length > 0
        ? { ...re, targetSets: re.setTargets.length, targetWeight: re.setTargets[0].weight, targetReps: re.setTargets[0].reps }
        : re)
    await saveRoutine({ ...routine, order, exercises: normalized })
    navigate(backTo, { replace: true })
  }

  async function remove() {
    if (!id) return
    if (!(await appConfirm(t('routine.delete.confirm'), { confirmText: t('common.delete'), danger: true }))) return
    await deleteRoutine(Number(id))
    navigate(backTo, { replace: true })
  }

  return (
    <div>
      <PageTop title={id ? t('routine.editTitle') : t('routine.create')} backLabel={t('common.cancel')} onBack={() => void cancel()} />


      <div className="rdo-label m-rise">{t('routine.nameLabel')}</div>
      <input className="m-rise" placeholder={t('routine.namePlaceholder')} aria-label={t('routine.name')} data-tour="routine-name" value={routine.name}
        onChange={(e) => update({ name: e.target.value })}
        style={{ fontWeight: 700, marginBottom: 18, ['--d' as string]: '40ms' }} />

      <h2 className="m-rise" style={{ ['--d' as string]: '80ms' }}>{t('routine.exercisesTitle')} <span className="faint num">({routine.exercises.length})</span></h2>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {routine.exercises.length === 0 && (
        <div className="card" style={{
          border: '1px dashed var(--border)', background: 'var(--bg)', boxShadow: 'none',
          textAlign: 'center', padding: 22, color: 'var(--slate-400)',
          fontSize: 13, fontWeight: 500,
        }}>
          {t('routine.exercises.empty')}
        </div>
      )}

      {routine.exercises.map((re, idx) => {
        const ex = exById[re.exerciseId]
        const bodyweight = ex?.equipment === 'bodyweight'
        const last = idx === routine.exercises.length - 1
        const detailOpen = expanded === idx
        return (
          <div key={idx}>
            <div className="card m-rise" style={{ marginBottom: 0, ['--d' as string]: `${120 + Math.min(idx, 8) * 60}ms` }}>
              <div className="between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
                {ex ? (
                  <button type="button" className="exname" style={{ minWidth: 0, textAlign: 'left' }}
                    onClick={() => setPickerFor(pickerFor === idx ? null : idx)} aria-label={t('routine.aria.swapExercise', { name: exName(ex.name) })}>
                    <span className="title-lg" style={{ display: 'block' }}>{exName(ex.name)}</span>
                    <span className="small-muted" style={{ display: 'block' }}>{equipLabel(ex.equipment)} · {muscleLabel(ex.muscle)}</span>
                    <span style={{ display: 'block', marginTop: 2, color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>{t('routine.swapExercise')} {pickerFor === idx ? '▴' : '▾'}</span>
                  </button>
                ) : (
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">{t('routine.exerciseDeleted')}</div>
                  </div>
                )}
                <div className="row" style={{ gap: 5, flex: '0 0 auto' }}>
                  <button style={reorderBtn(idx === 0)} onClick={() => move(idx, -1)} disabled={idx === 0} aria-label={t('routine.aria.moveUp')}>↑</button>
                  <button style={reorderBtn(last)} onClick={() => move(idx, 1)} disabled={last} aria-label={t('routine.aria.moveDown')}>↓</button>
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
                              <span className="small-muted" style={{ width: 40, flex: '0 0 auto', fontWeight: 600 }}>{tn('unit.setsN', si + 1)}</span>
                              {isDrop ? (
                                <span className="small-muted" style={{ flex: 1, fontWeight: 700, color: 'var(--accent)' }}>{t('set.dropSetTag')}</span>
                              ) : (
                                <>
                                  {!bodyweight && (
                                    <div className="field" style={{ gap: 4 }}><span>{t('set.weightLabelUnit', { unit: unitLabel() })}</span>
                                      <Stepper decimal step={stepInDisplay(2.5)} value={kgToDisplay(st.weight)} ariaLabel={t('set.aria.weight', { n: si + 1 })}
                                        onChange={(n) => setPerSet(idx, si, { weight: displayToKg(n) })} />
                                    </div>
                                  )}
                                  <div className="field" style={{ gap: 4 }}><span>{t('set.repsWord')}</span>
                                    <Stepper value={st.reps} ariaLabel={t('set.aria.reps', { n: si + 1 })}
                                      onChange={(n) => setPerSet(idx, si, { reps: n })} />
                                  </div>
                                </>
                              )}
                              {!bodyweight && (
                                <button type="button" className="ghost" aria-label={t('routine.aria.setDropToggle', { n: si + 1 })}
                                  style={{ minHeight: 0, padding: '4px 8px', color: 'var(--accent)', fontSize: 11, fontWeight: 700, flex: '0 0 auto' }}
                                  onClick={() => toggleSetDrop(idx, si, !isDrop)}>
                                  {isDrop ? t('routine.normalShort') : t('set.dropBadge')}
                                </button>
                              )}
                            </div>
                            {isDrop && (
                              <div style={{ marginTop: 6, paddingLeft: 48, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {st.drops!.map((dr, di) => (
                                  <div className="row" key={di} style={{ alignItems: 'flex-end', gap: 8 }}>
                                    <span className="small-muted" style={{ width: 16, flex: '0 0 auto', fontWeight: 700 }}>{di + 1}</span>
                                    <div className="field" style={{ gap: 4 }}><span>{t('set.weightLabelUnit', { unit: unitLabel() })}</span>
                                      <Stepper decimal step={stepInDisplay(2.5)} value={kgToDisplay(dr.weight)} ariaLabel={t('routine.aria.setDropWeight', { set: si + 1, drop: di + 1 })}
                                        onChange={(n) => setDropStep(idx, si, di, { weight: displayToKg(n) })} />
                                    </div>
                                    <div className="field" style={{ gap: 4 }}><span>{t('set.repsWord')}</span>
                                      <Stepper value={dr.reps} ariaLabel={t('routine.aria.setDropReps', { set: si + 1, drop: di + 1 })}
                                        onChange={(n) => setDropStep(idx, si, di, { reps: n })} />
                                    </div>
                                    {st.drops!.length > 1 && (
                                      <button type="button" className="ghost" aria-label={t('set.aria.dropDelete', { n: di + 1 })}
                                        style={{ minHeight: 0, padding: '4px 8px', color: 'var(--danger)', fontSize: 12, fontWeight: 700, flex: '0 0 auto' }}
                                        onClick={() => removeDropStep(idx, si, di)}>✕</button>
                                    )}
                                  </div>
                                ))}
                                <button type="button" onClick={() => addDropStep(idx, si)} style={{
                                  alignSelf: 'flex-start', minHeight: 0, padding: '4px 8px', borderRadius: 8, boxShadow: 'none',
                                  border: '1px dashed var(--accent-tint-border)', background: 'var(--accent-tint)', color: 'var(--accent)', fontSize: 11, fontWeight: 700,
                                }}>{t('set.addDrop')}</button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                      <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                        <div className="field" style={{ gap: 4 }}><span>{t('set.setsWord')}</span>
                          <Stepper value={re.targetSets} ariaLabel={t('set.setsWord')}
                            onChange={(n) => setSetCount(idx, n)} />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                      {!bodyweight && (
                        <div className="field" style={{ gap: 4 }}><span>{t('set.weightLabelUnit', { unit: unitLabel() })}</span>
                          <Stepper decimal step={stepInDisplay(2.5)} value={kgToDisplay(re.targetWeight)} ariaLabel={t('set.weightLabelUnit', { unit: unitLabel() })}
                            onChange={(n) => updateExercise(idx, { targetWeight: displayToKg(n) })} />
                        </div>
                      )}
                      <div className="field" style={{ gap: 4 }}><span>{t('set.repsWord')}</span>
                        <Stepper value={re.targetReps} ariaLabel={t('set.repsWord')}
                          onChange={(n) => updateExercise(idx, { targetReps: n })} />
                      </div>
                      <div className="field" style={{ gap: 4 }}><span>{t('set.setsWord')}</span>
                        <Stepper value={re.targetSets} ariaLabel={t('set.setsWord')}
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
                  ? t('routine.setTargets.off')
                  : bodyweight ? t('routine.setTargets.onBodyweight') : t('routine.setTargets.onWeighted')}
              </button>

              {/* 세부 설정 (접힘): 휴식 */}
              <button type="button" className="ghost"
                style={{ minHeight: 0, padding: '7px 2px 2px', marginTop: 2, color: 'var(--accent)', fontSize: 12, fontWeight: 700, display: 'block' }}
                onClick={() => setExpanded(detailOpen ? null : idx)} aria-expanded={detailOpen}>
                {t('routine.detailToggle')} {detailOpen ? '▴' : '▾'}
              </button>
              {detailOpen && (
                <div style={{ marginTop: 6 }}>
                  <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                    <div className="field" style={{ gap: 4 }}><span>{t('routine.restSecondsLabel')}</span>
                      <Stepper value={re.restSeconds} step={5} ariaLabel={t('routine.aria.restTime')}
                        onChange={(n) => updateExercise(idx, { restSeconds: n })} />
                    </div>
                  </div>
                </div>
              )}

              {/* 삭제 — 항상 */}
              <div style={{ textAlign: 'right', marginTop: 8 }}>
                <button className="ghost" onClick={() => removeExercise(idx)}
                  style={{ minHeight: 44, padding: '8px 12px', margin: '-8px -8px -8px 0', color: 'var(--danger)', fontSize: 12, fontWeight: 700 }}>
                  {t('common.delete')}
                </button>
              </div>
            </div>
            {pickerFor === idx && (
              <ExercisePicker title={t('routine.swapPickerTitle')} catalog={catalog} excludeIds={pickerExclude}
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
        <button className="tint block nw m-press" data-tour="add-exercise" disabled={catalog.length === 0} onClick={openPicker} style={{ marginTop: 10 }}>
          {t('routine.addExerciseCta')}
        </button>
      )}

      {routine.exercises.length > 0 && (
        <>
          <div className="spacer" />
          <button className="ghost block" onClick={() => void autoWeight()}>{t('routine.autoWeightCta')}</button>
          <p className="small-muted" style={{ marginTop: 6 }}>{t('routine.autoWeightHint')}</p>
        </>
      )}

      {/* 새 루틴이고 아직 비어 있을 때만: 만들기 시작하면 숨겨 입력 손실(이동) 방지 */}
      {!id && routine.exercises.length === 0 && (
        <>
          <div className="spacer" />
          <button className="block" onClick={() => navigate('/recommended')}>{t('routine.emptyState.recommendedCta')}</button>
          <p className="small-muted" style={{ marginTop: 8 }}>{t('routine.emptyState.recommendedHint')}</p>
        </>
      )}

      <div className="spacer" />
      {dirty && (
        <p className="small-muted" style={{ textAlign: 'center', marginBottom: 8, color: 'var(--amber)', fontWeight: 700, fontSize: 12 }}>
          {t('routine.unsavedNotice')}
        </p>
      )}
      <button className="dark block nw m-press" data-tour="save-routine" onClick={() => void save()}>{t('common.save')}</button>
      {id && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button className="ghost" onClick={() => void remove()}
            style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 700 }}>
            {t('routine.deleteCta')}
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

      <CoachMarks tourId="routine-edit" steps={routineTour()} />
    </div>
  )
}
