import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Session, SessionEntry, SetRecord, Settings, Equipment, Muscle } from '../types'
import { incrementForMuscle, FREE_ROUTINE_ID, setVolume } from '../types'
import {
  listExercises, listRoutines, getRoutine, listAllSessions,
  addSession, addExercise, getSettings, saveRoutine,
} from '../repo'
import { finalizeSets } from '../logic/finalize'
import { formatElapsed } from '../lib/duration'
import { useRestTimer } from '../hooks/useRestTimer'
import { useElapsed } from '../hooks/useElapsed'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import { useRestEndNotification, restEndHaptic } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import NumberField from '../components/NumberField'
import ExercisePicker from '../components/ExercisePicker'
import FinishCard from '../components/FinishCard'
import RestTimerBar from '../components/RestTimerBar'
import OverlayPermissionBanner from '../components/OverlayPermissionBanner'
import { buildStartSuggestions, type StartSuggestionRow } from '../logic/startSuggestions'
import StartSuggestModal from '../components/StartSuggestModal'
import { loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, type ActiveWorkEntry, type SetDraft } from '../lib/activeWorkout'

// 자유 운동: 루틴 없이 시작해서 그때그때 운동을 담아 기록한다. 루틴을 통째로 가져올 수도 있다.
type WorkEntry = ActiveWorkEntry

const DEFAULT_SETS = 3

// 더보기(⋯) 팝오버 메뉴 공통 스타일
const overflowMenuStyle: CSSProperties = {
  position: 'absolute', right: 0, top: '100%', zIndex: 30, marginTop: 4,
  background: '#fff', border: '1px solid var(--border)', borderRadius: 10,
  boxShadow: '0 6px 20px rgba(0,0,0,.12)', padding: 6, minWidth: 140,
  display: 'flex', flexDirection: 'column', gap: 2,
}
const menuItemStyle: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '9px 11px', borderRadius: 8,
  background: 'transparent', border: 'none', fontSize: 13, fontWeight: 600,
  color: 'var(--slate-700)', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
}

/** 루틴 없이 끝낸 운동을 자동 저장할 때 쓰는 루틴 이름 (예: "2026년 6월 11일 루틴") */
function dateRoutineName(d: Date): string {
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴`
}

function mapById(exs: Exercise[]): Record<number, Exercise> {
  const m: Record<number, Exercise> = {}
  exs.forEach((e) => { if (e.id != null) m[e.id] = e })
  return m
}

// 저장된(또는 옛 버전) 운동에 drafts가 없으면 채워준다. (drafts = 세트별 현재 입력값)
function normalizeWork(work: WorkEntry[]): WorkEntry[] {
  return work.map((e) => {
    if (e.drafts && e.drafts.length === e.sets.length) return e
    const drafts: SetDraft[] = e.sets.map((s) =>
      s && s.status !== 'skipped'
        ? { weight: s.weight, reps: s.reps, ...(s.drops ? { drops: s.drops } : {}) }
        : { weight: e.targetWeight, reps: e.targetReps })
    return { ...e, drafts }
  })
}

type Mode = 'workout' | 'pickRoutine'

interface FinishedSummary { title: string; doneSets: number; totalVolume: number; durationSec?: number }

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
  // 이번 운동 메모(선택). 진행 중에도 저장돼 나갔다 와도 유지된다.
  const [note, setNote] = useState('')
  // 운동 시작(첫 운동 담긴) 시점 ms. 총 운동 시간 계산·복원용.
  const [startedAt, setStartedAt] = useState<number | null>(null)
  // 운동별 '마지막에 수정한 세트'의 무게·횟수. 세트 추가 시 새 세트 기본값으로 쓴다.
  const lastEdited = useRef<Record<number, { weight: number; reps: number }>>({})

  // 운동 종료로 기록을 저장하면 완료 화면을 띄운다(바로 이동하지 않음).
  const [finished, setFinished] = useState<FinishedSummary | null>(null)

  // 운동 고르기 카드: 'add'면 새로 추가, 숫자면 그 인덱스 카드의 종목 변경
  const [pickerFor, setPickerFor] = useState<'add' | number | null>(null)
  // 더보기(⋯) 메뉴 열림 상태: 세트별("ei:si")·운동별(ei)
  const [setMenu, setSetMenu] = useState<string | null>(null)
  const [exMenu, setExMenu] = useState<number | null>(null)

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    void restEndHaptic()
    if (document.visibilityState === 'hidden') void notifyRestDone()
  })
  // 휴식 시작(endsAt 설정) 시 네이티브 로컬 알림 예약, 끝/건너뛰기(null) 시 취소. 웹에선 no-op.
  useRestEndNotification(timer.endsAt)
  // 휴식 중 카운트다운을 다른 앱 위 플로팅 팝업으로(오버레이 권한 있을 때). 웹/권한없으면 no-op·알림만.
  useRestOverlay(timer.endsAt)

  const exById = useMemo(() => mapById(catalog), [catalog])
  const addedIds = useMemo(() => new Set(work.map((e) => e.exerciseId)), [work])
  // 상단바 실시간 ⏱: 운동이 담겨 있을 때만 흐른다.
  const elapsed = useElapsed(work.length > 0 ? startedAt : null)

  // 루틴 없이 시작할 때 빠른 담기용: 기록에 남은 최근 한 운동(최신순, 최대 6개).
  const recentExercises = useMemo(() => {
    const lastDate = new Map<number, string>()
    for (const s of allSessions) {
      for (const e of s.entries) {
        const prev = lastDate.get(e.exerciseId)
        if (!prev || s.date > prev) lastDate.set(e.exerciseId, s.date)
      }
    }
    return [...lastDate.entries()]
      .sort((a, b) => b[1].localeCompare(a[1]))
      .map(([id]) => exById[id])
      .filter((e): e is Exercise => e != null)
      .slice(0, 6)
  }, [allSessions, exById])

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
      const saved = loadActiveWorkout()
      if (saved) {
        setRoutineId(saved.routineId); setRoutineName(saved.routineName); setWork(normalizeWork(saved.work))
        setNote(saved.note ?? '')
        setStartedAt(saved.startedAt ?? Date.now())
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

  // 첫 운동이 담기는 순간 운동 시작 시각을 기록(이미 있으면 유지). 비면 초기화.
  useEffect(() => {
    if (!ready) return
    if (work.length > 0 && startedAt == null) setStartedAt(Date.now())
    else if (work.length === 0 && routineId === FREE_ROUTINE_ID && startedAt != null) setStartedAt(null)
  }, [ready, work.length, startedAt, routineId])

  // 진행 상태 저장 (세트 체크 등 work 변경 시마다 즉시 저장 → 나가도 유지)
  useEffect(() => {
    if (!ready) return
    if (work.length === 0 && routineId === FREE_ROUTINE_ID) { clearActiveWorkout(); return }
    saveActiveWorkout({ routineId, routineName, work, restEndsAt: timer.endsAt, note, startedAt: startedAt ?? undefined })
  }, [ready, routineId, routineName, work, timer.endsAt, note, startedAt])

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
    const tw = weighted ? (last?.weight ?? 20) : 0
    const tr = last?.reps ?? 10
    return {
      exerciseId: ex.id!,
      targetWeight: tw,
      targetReps: tr,
      restSeconds: defaultRest,
      sets: Array(DEFAULT_SETS).fill(null),
      drafts: Array.from({ length: DEFAULT_SETS }, () => ({ weight: tw, reps: tr })),
    }
  }

  function openPicker() { setPickerFor('add') }

  /** 고르기 카드에서 후보에서 뺄 운동 id (add: 담긴 전체 / 변경: 다른 카드에 담긴 것) */
  const pickerExclude = useMemo(() => {
    if (typeof pickerFor === 'number') {
      return new Set(work.filter((_, i) => i !== pickerFor).map((e) => e.exerciseId))
    }
    return addedIds
  }, [pickerFor, addedIds, work])

  /** ei 카드의 운동을 ex로 교체(목표 무게·횟수는 새 운동의 최근 수행값으로) */
  function swapExercise(ei: number, ex: Exercise) {
    setWork((w) => {
      const next = w.slice()
      const fresh = entryFor(ex)
      const count = next[ei].sets.length
      next[ei] = {
        ...next[ei],
        exerciseId: fresh.exerciseId,
        targetWeight: fresh.targetWeight,
        targetReps: fresh.targetReps,
        drafts: Array.from({ length: count }, () => ({ weight: fresh.targetWeight, reps: fresh.targetReps })),
      }
      return next
    })
  }

  /** 최근 운동 칩에서 바로 담기 */
  function quickAdd(ex: Exercise) {
    unlockAudio(); requestNotifyPermission()
    setWork((w) => [...w, entryFor(ex)])
  }

  /** 고른 운동을 담거나(add) 그 카드의 종목을 교체한다 */
  function onPickExercise(ex: Exercise) {
    if (typeof pickerFor === 'number') {
      swapExercise(pickerFor, ex)
    } else {
      unlockAudio(); requestNotifyPermission()
      setWork((w) => [...w, entryFor(ex)])
    }
    setPickerFor(null)
  }

  /** 검색 픽커에서 직접 추가한 새 운동을 만들어 바로 담는다 */
  async function createAndAdd(draft: { name: string; muscle: Muscle; equipment: Equipment }) {
    const ex: Exercise = {
      name: draft.name, muscle: draft.muscle, equipment: draft.equipment,
      incrementKg: draft.equipment === 'bodyweight' ? 0 : incrementForMuscle(draft.muscle),
    }
    ex.id = await addExercise(ex)
    setCatalog(await listExercises())
    unlockAudio(); requestNotifyPermission()
    setWork((w) => [...w, entryFor(ex)])
    setPickerFor(null)
  }

  // 루틴 항목을 base 무게(직전 수행, 폴백 루틴 저장값)로 만든다.
  // 세트별 목표(setTargets)가 있으면 그 값을 세트마다 그대로 가져와 미리채움에 쓴다.
  function buildEntriesFrom(r: Routine, perf: Record<number, { weight: number; reps: number }>): WorkEntry[] {
    return r.exercises.map((re) => {
      if (re.setTargets && re.setTargets.length > 0) {
        return {
          exerciseId: re.exerciseId,
          targetWeight: re.setTargets[0].weight,
          targetReps: re.setTargets[0].reps,
          restSeconds: re.restSeconds,
          setTargets: re.setTargets,
          sets: Array(re.setTargets.length).fill(null),
          drafts: re.setTargets.map((t) => ({ weight: t.weight, reps: t.reps })),
        }
      }
      const tw = perf[re.exerciseId]?.weight ?? re.targetWeight
      const tr = re.targetReps
      return {
        exerciseId: re.exerciseId,
        targetWeight: tw,
        targetReps: tr,
        restSeconds: re.restSeconds,
        sets: Array(re.targetSets).fill(null),
        drafts: Array.from({ length: re.targetSets }, () => ({ weight: tw, reps: tr })),
      }
    })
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
    const entries = pending.built.entries.map((e) => {
      const nw = weightById[e.exerciseId]
      if (nw == null || nw <= 0 || e.setTargets) return e
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps })))
        .map((d, i) => (e.sets[i] == null ? { weight: nw, reps: d.reps } : d))
      return { ...e, targetWeight: nw, drafts }
    })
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

  // 입력칸을 바꾸면 즉시 work에 저장(자동저장). 마지막 수정값도 기억해 세트 추가 기본값으로 쓴다.
  function updateDraft(ei: number, si: number, weight: number, reps: number) {
    lastEdited.current[work[ei].exerciseId] = { weight, reps }
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      drafts[si] = { weight, reps }
      next[ei] = { ...e, drafts }
      return next
    })
  }

  // 세트별 현재 draft를 안전하게 꺼낸다.
  function draftAt(e: WorkEntry, si: number): SetDraft {
    return e.drafts?.[si] ?? { weight: e.targetWeight, reps: e.targetReps }
  }
  function patchDraft(ei: number, si: number, patch: (d: SetDraft) => SetDraft) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      drafts[si] = patch(drafts[si] ?? { weight: e.targetWeight, reps: e.targetReps })
      next[ei] = { ...e, drafts }
      return next
    })
  }

  // 이 세트를 드롭세트로 전환(현재 값으로 드롭 2묶음 시드). 일반 세트로 되돌리기도.
  function convertToDropSet(ei: number, si: number) {
    setSetMenu(null)
    patchDraft(ei, si, (d) => ({ weight: d.weight, reps: d.reps, drops: [{ weight: d.weight, reps: d.reps }, { weight: d.weight, reps: d.reps }] }))
  }
  function convertToNormalSet(ei: number, si: number) {
    setSetMenu(null)
    patchDraft(ei, si, (d) => ({ weight: d.drops?.[0].weight ?? d.weight, reps: d.drops?.[0].reps ?? d.reps }))
  }
  function updateDrop(ei: number, si: number, di: number, weight: number, reps: number) {
    patchDraft(ei, si, (d) => {
      if (!d.drops) return d
      const drops = d.drops.slice()
      drops[di] = { weight, reps }
      return { ...d, drops, weight: drops[0].weight, reps: drops[0].reps }
    })
  }
  function addDrop(ei: number, si: number) {
    patchDraft(ei, si, (d) => {
      if (!d.drops) return d
      const last = d.drops[d.drops.length - 1]
      return { ...d, drops: [...d.drops, { weight: last.weight, reps: last.reps }] }
    })
  }
  function removeDrop(ei: number, si: number, di: number) {
    patchDraft(ei, si, (d) => {
      if (!d.drops) return d
      const drops = d.drops.filter((_, i) => i !== di)
      // 드롭이 2개 미만으로 줄면 일반 세트로 되돌린다.
      if (drops.length < 2) { const base = drops[0] ?? d; return { weight: base.weight, reps: base.reps } }
      return { ...d, drops, weight: drops[0].weight, reps: drops[0].reps }
    })
  }

  // ✓ = 이 세트 완료(기록 + 휴식 시작). 이후 아직 안 한 세트엔 방금 한 값을 이어준다.
  function completeSet(ei: number, si: number) {
    const entry = work[ei]
    const ex = exById[entry.exerciseId]
    const weighted = ex?.equipment !== 'bodyweight'
    const draft = draftAt(entry, si)
    let record: SetRecord
    if (draft.drops && draft.drops.length > 0) {
      // 드롭세트: weight/reps는 첫(가장 무거운) 드롭과 같게 유지.
      record = { status: 'modified', weight: draft.drops[0].weight, reps: draft.drops[0].reps, drops: draft.drops }
    } else {
      const weight = weighted ? draft.weight : 0
      const reps = draft.reps
      const status = weight === entry.targetWeight && reps === entry.targetReps ? 'done' : 'modified'
      record = { status, weight, reps }
    }
    lastEdited.current[entry.exerciseId] = { weight: draft.weight, reps: draft.reps }
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const sets = e.sets.slice()
      sets[si] = record
      const drafts = (e.drafts ?? sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      for (let j = si + 1; j < sets.length; j++) {
        if (sets[j] == null) drafts[j] = { weight: draft.weight, reps: draft.reps }
      }
      next[ei] = { ...e, sets, drafts }
      return next
    })
    timer.start(entry.restSeconds)
  }

  function undoSet(ei: number, si: number) {
    // 완료를 취소하면 그 세트 때문에 시작된 휴식 타이머·예약 알림도 멈춘다.
    // (endsAt이 null이 되면 useRestEndNotification이 네이티브 예약 알림을 취소한다.)
    timer.skip()
    setWork((w) => {
      const next = w.slice()
      const sets = next[ei].sets.slice()
      sets[si] = null
      next[ei] = { ...next[ei], sets }
      return next
    })
  }

  function addSet(ei: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      // 새 세트는 '마지막에 수정한 세트' 값으로 채운다(없으면 마지막 세트 현재값 → 목표값 순).
      const lastIdx = e.sets.length - 1
      const lastSet = lastIdx >= 0 ? e.sets[lastIdx] : null
      const fallback = lastSet && lastSet.status !== 'skipped'
        ? { weight: lastSet.weight, reps: lastSet.reps }
        : (drafts[lastIdx] ?? { weight: e.targetWeight, reps: e.targetReps })
      const seed = lastEdited.current[e.exerciseId] ?? fallback
      next[ei] = { ...e, sets: [...e.sets, null], drafts: [...drafts, { weight: seed.weight, reps: seed.reps }] }
      return next
    })
  }

  function removeSet(ei: number, si: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      next[ei] = {
        ...e,
        sets: e.sets.filter((_, i) => i !== si),
        drafts: (e.drafts ?? []).filter((_, i) => i !== si),
      }
      return next
    })
  }

  function removeExercise(ei: number) {
    // 진행 중 기록을 통째로 날리지 않도록, 완료/입력한 세트가 있으면 한 번 더 확인한다.
    // (아직 아무것도 안 한 운동은 오추가로 보고 바로 뺀다.)
    const e = work[ei]
    const ex = exById[e.exerciseId]
    const hasRecorded = e.sets.some((s) => s != null)
    if (hasRecorded && !confirm(`'${ex?.name ?? '이 운동'}'을(를) 뺄까요? 완료한 세트 기록도 사라져요.`)) return
    setPickerFor(null)
    setWork((w) => w.filter((_, i) => i !== ei))
  }

  async function finish() {
    const entries: SessionEntry[] = []
    const routineExercises: RoutineExercise[] = []
    // 완료(✓)한 세트만 기록한다. 체크 안 한 세트는 저장하지 않는다(사용자 결정).
    const incomplete: { name: string; count: number }[] = []
    for (const e of work) {
      const completed = e.sets.filter((s): s is SetRecord => s != null)
      const missing = e.sets.length - completed.length
      if (missing > 0) incomplete.push({ name: exById[e.exerciseId]?.name ?? '운동', count: missing })
      if (completed.length === 0) continue // 한 세트도 완료 안 한 운동은 기록하지 않음
      entries.push({
        exerciseId: e.exerciseId,
        targetWeight: e.targetWeight,
        targetReps: e.targetReps,
        targetSets: completed.length,
        sets: finalizeSets(completed),
      })
      routineExercises.push({
        exerciseId: e.exerciseId,
        targetWeight: e.targetWeight,
        targetReps: e.targetReps,
        targetSets: completed.length,
        restSeconds: e.restSeconds,
      })
    }
    if (entries.length === 0) {
      if (!confirm('기록된 세트가 없어요. 저장하지 않고 나갈까요?')) return
      clearActiveWorkout(); navigate('/'); return
    }
    // 체크 안 한 세트가 있으면 어디에 몇 개인지 알려주고 한 번 더 확인한다.
    if (incomplete.length > 0) {
      const total = incomplete.reduce((a, b) => a + b.count, 0)
      const detail = incomplete.map((i) => `${i.name} ${i.count}개`).join(', ')
      if (!confirm(`아직 체크 안 한 세트가 ${total}개 있어요 (${detail}).\n완료한 세트만 저장하고 종료할까요? 체크 안 한 세트는 기록에 안 남아요.`)) return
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
    const durationSec = startedAt != null ? Math.round((Date.now() - startedAt) / 1000) : undefined
    await addSession({ routineId: sessionRoutineId, date: new Date().toISOString(), entries, note: note.trim(), durationSec })
    clearActiveWorkout()
    // 완료한(건너뛰지 않은) 세트 수와 총 볼륨(무게×횟수)을 요약해 완료 화면으로.
    let doneSets = 0
    let totalVolume = 0
    for (const en of entries) {
      for (const s of en.sets) {
        if (s.status === 'skipped') continue
        doneSets += 1
        totalVolume += setVolume(s)
      }
    }
    setFinished({ title: routineName || '운동', doneSets, totalVolume, durationSec })
  }

  // 뒤로/나가기는 진행상태를 지우지 않는다. 홈으로만 이동(나중에 이어하기).
  function leave() {
    navigate('/')
  }

  if (!ready) return <p className="muted">불러오는 중…</p>

  if (finished) {
    return (
      <FinishCard
        title={finished.title}
        doneSets={finished.doneSets}
        totalVolume={finished.totalVolume}
        durationSec={finished.durationSec}
        onHome={() => navigate('/')}
        onHistory={() => navigate('/history')}
      />
    )
  }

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

  // ── 빈 화면: 루틴 선택(프레임 2) ──────────────────────────
  if (work.length === 0) {
    return (
      <div>
        <div className="between" style={{ marginBottom: 18 }}>
          <h1 style={{ margin: 0 }}>운동 시작</h1>
          <button className="hchip" aria-label="홈으로" onClick={() => navigate('/')}>홈</button>
        </div>

        {routines.length > 0 && (
          <>
            <p className="section-title">내 루틴으로 시작</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
              {routines.map((r) => {
                const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
                return (
                  <button className="routine-row" key={r.id} onClick={() => void importRoutine(r.id!)}>
                    <span>
                      <span className="rr-name" style={{ display: 'block' }}>{r.name}</span>
                      <span className="rr-sub" style={{ display: 'block' }}>{r.exercises.length}개 운동 · {sets}세트</span>
                    </span>
                    <span className="rr-go">▶ 시작</span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {routines.length > 0 && (
          <div style={{ position: 'relative', textAlign: 'center', marginBottom: 18 }}>
            <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, background: 'var(--border)' }} />
            <span className="small-muted" style={{ position: 'relative', background: 'var(--bg)', padding: '0 12px' }}>또는</span>
          </div>
        )}
        {pickerFor !== 'add' && recentExercises.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <p className="section-title">최근 한 운동</p>
            <div className="chips">
              {recentExercises.map((ex) => (
                <button key={ex.id} type="button" className="chip" onClick={() => quickAdd(ex)}>＋ {ex.name}</button>
              ))}
            </div>
          </div>
        )}
        {pickerFor === 'add' ? (
          <ExercisePicker catalog={catalog} excludeIds={pickerExclude}
            onPick={onPickExercise} onClose={() => setPickerFor(null)} onCreate={createAndAdd} />
        ) : (
          <button className="card block" disabled={catalog.length === 0} onClick={openPicker}
            style={{ borderStyle: 'dashed', borderWidth: 1.5, borderColor: 'var(--faint)', textAlign: 'center', padding: 22 }}>
            <span aria-hidden style={{
              width: 52, height: 52, borderRadius: 15, background: 'var(--accent-tint)', color: 'var(--accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px',
              fontSize: 26, fontWeight: 700,
            }}>＋</span>
            <span className="title-lg" style={{ display: 'block' }}>루틴 없이 시작</span>
            <span className="small-muted" style={{ display: 'block', marginTop: 6, fontWeight: 500 }}>
              운동을 하나씩 담아 기록하고, 끝내면 오늘 날짜 루틴으로 자동 저장돼요.
            </span>
          </button>
        )}
      </div>
    )
  }

  // ── 진행 화면: 세트 기록 + 휴식 타이머(프레임 5·6) ───────
  return (
    <div>
      <div className="topbar" style={{ marginBottom: 14 }}>
        <button className="backbtn" aria-label="뒤로" onClick={leave}>‹</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0 }}>{routineName || '자유 운동'}</h1>
          <div className="num-font" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)', marginTop: 2 }}>⏱ {formatElapsed(elapsed)}<span style={{ color: 'var(--slate-400)', fontWeight: 600 }}> · 운동 중</span></div>
        </div>
        <button className="hchip" style={{ background: 'var(--ink)', color: '#fff' }} onClick={() => void finish()}>운동 종료</button>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div className="between" style={{ alignItems: 'baseline', marginBottom: 7 }}>
          <span className="small-muted" style={{ fontWeight: 600 }}>전체 진행</span>
          <span>
            <span className="num-font" style={{ fontWeight: 800, fontSize: 15 }}>{doneSets}</span>
            <span className="faint" style={{ fontSize: 12, fontWeight: 600 }}> / {totalSets} 세트</span>
          </span>
        </div>
        <div className="progressbar">
          <span style={{ width: totalSets > 0 ? `${(doneSets / totalSets) * 100}%` : '0%' }} />
        </div>
      </div>

      <OverlayPermissionBanner />

      {timer.running && (
        <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total}
          onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
      )}

      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.equipment !== 'bodyweight'
        // 세트를 하나라도 기록하면 기록이 다른 운동에 붙지 않도록 종목 변경을 닫는다.
        const noSets = e.sets.every((s) => s == null)
        const doneCount = e.sets.filter((s) => s != null).length
        const targetLine = e.setTargets
          ? `세트별 목표 · ${e.sets.length}세트`
          : weighted
            ? `목표 ${e.targetWeight}kg · ${e.targetReps}회 × ${e.sets.length}세트`
            : `맨몸 · ${e.targetReps}회 × ${e.sets.length}세트`
        return (
          <div key={ei}>
            <div className="card" style={{ borderRadius: 18 }}>
              <div className="between" style={{ marginBottom: 11 }}>
                {noSets ? (
                  <button type="button" className="exname" onClick={() => setPickerFor(pickerFor === ei ? null : ei)}>
                    <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                    {ex && (
                      <span className="small-muted" style={{ display: 'block' }}>
                        {targetLine} ·{' '}
                        <span style={{ color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                          종목 변경 {pickerFor === ei ? '▴' : '▾'}
                        </span>
                      </span>
                    )}
                  </button>
                ) : (
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span className="title-lg">{ex?.name ?? '(운동)'}</span>
                    {ex && <span className="small-muted" style={{ display: 'block' }}>{targetLine}</span>}
                  </div>
                )}
                <span className="row" style={{ gap: 8, flex: '0 0 auto' }}>
                  <span className="badge" style={{
                    background: 'var(--surface-50)',
                    color: doneCount > 0 && doneCount === e.sets.length ? 'var(--green-600)' : 'var(--muted)',
                  }}>{doneCount}/{e.sets.length}</span>
                  <span style={{ position: 'relative' }}>
                    <button className="small" aria-label="운동 메뉴" onClick={() => setExMenu(exMenu === ei ? null : ei)}
                      style={{ padding: '4px 9px', lineHeight: 1, fontWeight: 800, color: 'var(--muted)' }}>⋯</button>
                    {exMenu === ei && (
                      <div style={overflowMenuStyle}>
                        <button style={menuItemStyle} onClick={() => { setExMenu(null); removeExercise(ei) }}>운동 빼기</button>
                      </div>
                    )}
                  </span>
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {lastPerf[e.exerciseId] && (
                  <p className="small-muted" style={{ margin: '0 2px', fontSize: 11, fontWeight: 600, color: 'var(--faint)' }}>
                    지난번 {weighted ? `${lastPerf[e.exerciseId].weight}kg · ` : ''}{lastPerf[e.exerciseId].reps}회
                  </p>
                )}
                {e.sets.some((s) => s == null) && (
                  <p className="small-muted" style={{ margin: '0 2px', fontSize: 11, fontWeight: 600 }}>✓ 눌러야 완료돼요</p>
                )}
                {e.sets.map((set, si) => {
                  const d = e.drafts?.[si] ?? { weight: e.targetWeight, reps: e.targetReps }
                  const key = `${ei}:${si}`
                  return (
                    <SetRow key={si} index={si} set={set} weighted={weighted} draft={d}
                      menuOpen={setMenu === key}
                      onToggleMenu={() => setSetMenu(setMenu === key ? null : key)}
                      onChange={(w, r) => updateDraft(ei, si, w, r)}
                      onChangeDrop={(di, w, r) => updateDrop(ei, si, di, w, r)}
                      onAddDrop={() => addDrop(ei, si)}
                      onRemoveDrop={(di) => removeDrop(ei, si, di)}
                      onConvertToDrop={() => convertToDropSet(ei, si)}
                      onConvertToNormal={() => convertToNormalSet(ei, si)}
                      onComplete={() => completeSet(ei, si)}
                      onUndo={() => undoSet(ei, si)}
                      onRemove={e.sets.length > 1 ? () => { setSetMenu(null); removeSet(ei, si) } : undefined} />
                  )
                })}
                <button type="button" onClick={() => addSet(ei)} style={{
                  width: '100%', minHeight: 0, padding: 8, borderRadius: 11, boxShadow: 'none',
                  border: '1px dashed var(--border)', background: 'transparent',
                  color: 'var(--faint)', fontSize: 12, fontWeight: 600,
                }}>＋ 세트 추가</button>
              </div>
            </div>
            {pickerFor === ei && noSets && (
              <ExercisePicker title="운동 바꾸기" catalog={catalog} excludeIds={pickerExclude}
                onPick={onPickExercise} onClose={() => setPickerFor(null)} />
            )}
          </div>
        )
      })}

      {/* 운동 더 담기 (picker 열리면 입구 버튼 대신 picker만) */}
      {pickerFor === 'add' ? (
        <ExercisePicker catalog={catalog} excludeIds={pickerExclude}
          onPick={onPickExercise} onClose={() => setPickerFor(null)} onCreate={createAndAdd} />
      ) : (
        <>
          <button className="tint block" disabled={catalog.length === 0} onClick={openPicker}>＋ 운동 추가</button>
          {routines.length > 0 && routineId === FREE_ROUTINE_ID && (
            <>
              <div className="spacer" />
              <button className="ghost block" onClick={() => setMode('pickRoutine')}>📋 루틴 가져오기</button>
            </>
          )}
        </>
      )}

      {routineId === FREE_ROUTINE_ID && (
        <p className="small-muted" style={{ marginTop: 12 }}>
          종료하면 오늘 운동이 "{dateRoutineName(new Date())}"으로 자동 저장돼요. 이름은 설정 → 루틴 관리에서 바꿀 수 있어요.
        </p>
      )}
      <div style={{ marginTop: 14 }}>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="오늘 운동 메모 (선택) — 컨디션, 다음에 바꿀 점 등"
          aria-label="운동 메모"
          style={{ width: '100%', minHeight: 56, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }}
        />
      </div>
      <button className="ghost block" onClick={leave}>나중에 이어하기</button>
    </div>
  )
}

function SetRow(props: {
  index: number
  set: SetRecord | null
  weighted: boolean
  draft: SetDraft
  menuOpen: boolean
  onToggleMenu: () => void
  onChange: (weight: number, reps: number) => void
  onChangeDrop: (di: number, weight: number, reps: number) => void
  onAddDrop: () => void
  onRemoveDrop: (di: number) => void
  onConvertToDrop: () => void
  onConvertToNormal: () => void
  onComplete: () => void
  onUndo: () => void
  onRemove?: () => void
}) {
  const {
    index, set, weighted, draft, menuOpen, onToggleMenu, onChange, onChangeDrop, onAddDrop,
    onRemoveDrop, onConvertToDrop, onConvertToNormal, onComplete, onUndo, onRemove,
  } = props

  // 완료된 세트(드롭세트면 묶음 전체) 표시
  if (set) {
    const skipped = set.status === 'skipped'
    const dropped = set.drops && set.drops.length > 0
    const label = skipped
      ? '건너뜀'
      : dropped
        ? set.drops!.map((d) => `${d.weight}kg×${d.reps}`).join(' → ')
        : `${weighted ? `${set.weight}kg · ` : ''}${set.reps}회`
    return (
      <div className={`setrow-done${skipped ? ' skip' : ''}`}>
        <span className={`setdot ${skipped ? 'skip' : 'done'}`}>{skipped ? index + 1 : '✓'}</span>
        <span className={`setrow-label${skipped ? ' skip' : ''}`} style={{ minWidth: 0 }}>
          {dropped && <span className="badge" style={{ marginRight: 6, background: 'var(--accent-tint)', color: 'var(--accent)' }}>드롭</span>}
          {label}
        </span>
        <button className="setskip" onClick={onUndo}>되돌리기</button>
      </div>
    )
  }

  const isDrop = !!draft.drops && draft.drops.length > 0
  const hasMenu = weighted || !!onRemove
  const menu = hasMenu && (
    <span style={{ position: 'relative' }}>
      <button className="setskip" aria-label="세트 메뉴" onClick={onToggleMenu} style={{ fontWeight: 800 }}>⋯</button>
      {menuOpen && (
        <div style={overflowMenuStyle}>
          {weighted && (isDrop
            ? <button style={menuItemStyle} onClick={onConvertToNormal}>일반 세트로</button>
            : <button style={menuItemStyle} onClick={onConvertToDrop}>드롭세트로 만들기</button>)}
          {onRemove && <button style={{ ...menuItemStyle, color: '#dc2626' }} onClick={onRemove}>세트 삭제</button>}
        </div>
      )}
    </span>
  )

  // 드롭세트 편집(한 세트 = 무게를 낮춰가며 여러 묶음)
  if (isDrop) {
    const drops = draft.drops!
    return (
      <div style={{ border: '1px solid var(--accent-tint-border)', borderRadius: 12, padding: 10, background: 'var(--accent-tint)' }}>
        <div className="between" style={{ marginBottom: 8 }}>
          <span className="badge" style={{ background: 'var(--accent)', color: '#fff' }}>드롭세트</span>
          <span className="row" style={{ gap: 6 }}>
            <button className="setcheck" aria-label="이 세트 완료" onClick={onComplete}>✓</button>
            {menu}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {drops.map((dr, di) => (
            <div key={di} className="setrow-active" style={{ background: '#fff', borderRadius: 9, padding: '4px 8px' }}>
              <span className="small-muted" style={{ width: 16, fontWeight: 700 }}>{di + 1}</span>
              <div className="setrow-vals">
                <span className="setval"><NumberField decimal value={dr.weight} onChange={(n) => onChangeDrop(di, n, dr.reps)} ariaLabel={`드롭 ${di + 1} 무게`} /><span className="u">kg</span></span>
                <span className="setval-x">×</span>
                <span className="setval"><NumberField value={dr.reps} onChange={(n) => onChangeDrop(di, dr.weight, n)} ariaLabel={`드롭 ${di + 1} 횟수`} /><span className="u">회</span></span>
              </div>
              {drops.length > 1 && <button className="setskip" aria-label={`드롭 ${di + 1} 삭제`} onClick={() => onRemoveDrop(di)}>✕</button>}
            </div>
          ))}
        </div>
        <button type="button" onClick={onAddDrop} style={{
          width: '100%', minHeight: 0, padding: 7, marginTop: 8, borderRadius: 10, boxShadow: 'none',
          border: '1px dashed var(--accent-tint-border)', background: '#fff',
          color: 'var(--accent)', fontSize: 12, fontWeight: 700,
        }}>＋ 드롭 추가</button>
      </div>
    )
  }

  // 일반 세트 입력
  return (
    <div className="setrow-active">
      <div className="setrow-vals">
        {weighted ? (
          <>
            <span className="setval"><NumberField decimal value={draft.weight} onChange={(n) => onChange(n, draft.reps)} ariaLabel="무게" /><span className="u">kg</span></span>
            <span className="setval-x">×</span>
          </>
        ) : (
          <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>맨몸</span>
        )}
        <span className="setval"><NumberField value={draft.reps} onChange={(n) => onChange(draft.weight, n)} ariaLabel="횟수" /><span className="u">회</span></span>
      </div>
      <button className="setcheck" aria-label="이 세트 완료" onClick={onComplete}>✓</button>
      {menu}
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
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="between" style={{ marginBottom: 4 }}>
          <span className="title-lg">루틴 가져오기</span>
          <button className="hchip" onClick={onClose}>닫기</button>
        </div>
        <p className="muted" style={{ margin: '0 0 14px' }}>가져올 루틴을 고르면 그 루틴의 운동들이 담겨요.</p>
        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 11 }}>
          {routines.map((r) => {
            const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
            return (
              <button className="card between block" key={r.id} style={{ textAlign: 'left', marginBottom: 0 }}
                onClick={() => onPick(r.id!)}>
                <div className="row" style={{ gap: 13 }}>
                  <span style={{ width: 7, height: 42, borderRadius: 99, background: 'var(--accent)', flex: '0 0 auto' }} />
                  <div>
                    <div className="title-lg">{r.name}</div>
                    <div className="small-muted">
                      {r.exercises.map((re) => exById[re.exerciseId]?.name).filter(Boolean).join(', ') || `${r.exercises.length}개 운동 · ${sets}세트`}
                    </div>
                  </div>
                </div>
                <span className="badge" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}>가져오기</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
