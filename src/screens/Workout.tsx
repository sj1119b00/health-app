import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Session, SessionEntry, SetRecord, Settings, Equipment, Muscle, BodyField } from '../types'
import { incrementFor, FREE_ROUTINE_ID, setVolume } from '../types'
import {
  listExercises, listRoutines, getRoutine, listAllSessions,
  addSession, addExercise, getSettings, saveSettings, saveRoutine, addBodyMetric,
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
import Stepper from '../components/Stepper'
import CompletedSetRow from '../components/CompletedSetRow'
import UpcomingSetRow from '../components/UpcomingSetRow'
import ExerciseMemo from '../components/ExerciseMemo'
import ExercisePicker from '../components/ExercisePicker'
import FinishCard from '../components/FinishCard'
import RestTimerBar from '../components/RestTimerBar'
import OverlayPermissionBanner from '../components/OverlayPermissionBanner'
import { buildStartSuggestions, type StartSuggestionRow } from '../logic/startSuggestions'
import { onRecAccept, onRecDecline } from '../logic/recDecline'
import StartSuggestModal from '../components/StartSuggestModal'
import BodyCompPrompt, { type BodyCompInput } from '../components/BodyCompPrompt'
import { loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, type ActiveWorkEntry, type SetDraft } from '../lib/activeWorkout'

// 자유 운동: 루틴 없이 시작해서 그때그때 운동을 담아 기록한다. 루틴을 통째로 가져올 수도 있다.
type WorkEntry = ActiveWorkEntry

const DEFAULT_SETS = 3

// 하단 액션 시트(운동/세트 ⋯)의 한 줄 항목 공통 스타일
const sheetItem: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '15px 16px',
  background: 'transparent', border: 'none', fontSize: 15, fontWeight: 700,
  color: 'var(--ink)', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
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
  // 아코디언: 펼쳐진(활성) 운동. null이면 첫 미완료 운동을 자동으로.
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  // 운동별 '마지막에 수정한 세트'의 무게·횟수. 세트 추가 시 새 세트 기본값으로 쓴다.
  const lastEdited = useRef<Record<number, { weight: number; reps: number }>>({})

  // 운동 종료로 기록을 저장하면 완료 화면을 띄운다(바로 이동하지 않음).
  const [finished, setFinished] = useState<FinishedSummary | null>(null)

  // 체성분 입력(설정 시): 운동 시작 순간 1회. bodyPromptShown으로 중복/이어하기 재노출 방지.
  const [bodyLog, setBodyLog] = useState<{ enabled: boolean; fields: BodyField[] }>({ enabled: false, fields: ['weight', 'muscle', 'fat'] })
  const [bodyPrompt, setBodyPrompt] = useState(false)
  const bodyPromptShown = useRef(false)

  // 추천 끄기 제안 팝업(거절 한도 도달 시). 운동 시작 후 위에 뜬다.
  const [askDisableRec, setAskDisableRec] = useState(false)

  // 운동 고르기 카드: 'add'면 새로 추가, 숫자면 그 인덱스 카드의 종목 변경
  const [pickerFor, setPickerFor] = useState<'add' | number | null>(null)
  // 더보기(⋯) 메뉴 열림 상태: 세트별("ei:si")·운동별(ei). 하단 액션 시트로 표시.
  const [setMenu, setSetMenu] = useState<string | null>(null)
  const [exMenu, setExMenu] = useState<number | null>(null)
  // 하단 "오늘 운동" 전환·추가 시트 열림 상태.
  const [bSheet, setBSheet] = useState(false)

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

  // 운동별 '지난번 기록' = 그 운동을 마지막으로 한 세션의 세트들(루틴 무관·세트번호 매칭).
  const lastByExercise = useMemo(() => {
    const lastDate: Record<number, string> = {}
    const map: Record<number, SetRecord[]> = {}
    for (const s of allSessions) {
      for (const e of s.entries) {
        if (!lastDate[e.exerciseId] || s.date > lastDate[e.exerciseId]) {
          lastDate[e.exerciseId] = s.date
          map[e.exerciseId] = e.sets
        }
      }
    }
    return map
  }, [allSessions])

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
      setBodyLog({ enabled: st.bodyLogEnabled === true, fields: st.bodyLogFields ?? ['weight', 'muscle', 'fat'] })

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
    if (work.length > 0 && startedAt == null) {
      setStartedAt(Date.now())
      // 새로 시작하는 운동이면 체성분 입력(설정 시)을 1회 띄운다. 시작·타이머는 막지 않는다.
      if (bodyLog.enabled && !bodyPromptShown.current) { bodyPromptShown.current = true; setBodyPrompt(true) }
    } else if (work.length === 0 && routineId === FREE_ROUTINE_ID && startedAt != null) setStartedAt(null)
  }, [ready, work.length, startedAt, routineId, bodyLog.enabled])

  // 체성분 시트 저장: 입력 항목만 BodyMetric으로, 최신 몸무게·골격근량은 1RM 추정용 신체정보에도 반영.
  async function saveBody(m: BodyCompInput) {
    setBodyPrompt(false)
    if (Object.keys(m).length === 0) return
    await addBodyMetric({ date: new Date().toISOString(), ...m })
    if (m.weightKg != null || m.skeletalMuscleKg != null) {
      const s = await getSettings()
      await saveSettings({
        ...s,
        ...(m.weightKg != null ? { bodyWeightKg: m.weightKg } : {}),
        ...(m.skeletalMuscleKg != null ? { skeletalMuscleKg: m.skeletalMuscleKg } : {}),
      })
    }
  }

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
      incrementKg: incrementFor(draft.muscle, false, draft.equipment),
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
          // 루틴에 드롭세트로 정해 둔 세트는 드롭 단계를 그대로 미리채운다.
          drafts: re.setTargets.map((t) => t.drops && t.drops.length > 0
            ? { weight: t.drops[0].weight, reps: t.drops[0].reps, drops: t.drops.map((d) => ({ ...d })) }
            : { weight: t.weight, reps: t.reps }),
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
    // 무게 추천 끔(suggestWeight===false)이면 시작 제안 모달을 띄우지 않는다(지난번 무게로 미리채움·참고표시는 유지).
    const rows = settings.suggestWeight === false ? [] : buildStartSuggestions(r, sessions, exMap, settings, Date.now(), perf)
    if (rows.length > 0) { setPending({ built, rows }); return }
    commitStart(built)
  }

  function commitStart(built: { id: number; name: string; entries: WorkEntry[] }) {
    setRoutineId(built.id); setRoutineName(built.name); setWork(built.entries)
    setMode('workout')
  }

  // 무게 추천 설정 저장(로컬 state + IndexedDB). goalSettings 없으면 무시.
  function persistSettings(next: Settings) {
    setGoalSettings(next)
    void saveSettings(next)
  }

  // 모달 "선택 적용하고 시작": 선택한 운동 무게 반영 + 거절 연속 리셋(수락)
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
    if (goalSettings) persistSettings(onRecAccept(goalSettings))
  }

  // 모달 "추천 없이 시작": 원래 무게로 시작 + 거절 연속 증가(한도면 끄기 팝업)
  function keepOriginal() {
    if (!pending) return
    commitStart(pending.built)
    setPending(null)
    if (goalSettings) {
      const { next, ask } = onRecDecline(goalSettings)
      persistSettings(next)
      if (ask) setAskDisableRec(true)
    }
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

  // 운동별 메모 자동저장.
  function setEntryNote(ei: number, note: string) {
    setWork((w) => { const next = w.slice(); next[ei] = { ...next[ei], note }; return next })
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
      // 다음 빈 세트들을 방금 한 값으로 이어준다. 단 세트별 목표(setTargets)가 있으면 그 값을 보존한다.
      if (!e.setTargets) {
        for (let j = si + 1; j < sets.length; j++) {
          if (sets[j] == null) drafts[j] = { weight: draft.weight, reps: draft.reps }
        }
      }
      next[ei] = { ...e, sets, drafts }
      return next
    })
    timer.start(entry.restSeconds)
    // 이 세트가 마지막 빈 세트였으면 운동 완료 → 다음 미완료 운동으로 활성 이동.
    if (entry.sets.filter((s) => s == null).length <= 1) {
      const nextEx = work.findIndex((we, k) => k !== ei && we.sets.some((s) => s == null))
      if (nextEx >= 0) setActiveIndex(nextEx)
    }
  }

  // 완료된 세트의 무게·횟수를 그 자리에서 수정(되돌리기 대신). 휴식은 시작하지 않음.
  function editCompletedSet(ei: number, si: number, weight: number, reps: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const sets = e.sets.slice()
      const prev = sets[si]
      if (!prev) return w
      const status = weight === e.targetWeight && reps === e.targetReps ? 'done' : 'modified'
      sets[si] = { ...prev, status, weight, reps }
      next[ei] = { ...e, sets }
      return next
    })
  }

  // 완료 세트의 체크를 누르면 미완료로 되돌린다(휴식은 건드리지 않음). 기록값으로 draft 시드.
  function uncompleteSet(ei: number, si: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const rec = e.sets[si]
      if (!rec) return w
      const sets = e.sets.slice()
      sets[si] = null
      const drafts = (e.drafts ?? sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      drafts[si] = { weight: rec.weight, reps: rec.reps, ...(rec.drops ? { drops: rec.drops } : {}) }
      next[ei] = { ...e, sets, drafts }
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
        ...(e.note?.trim() ? { note: e.note.trim() } : {}),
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
        onKeep={keepOriginal}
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
        <div className="topbar" style={{ marginBottom: 6 }}>
          <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/')}>‹</button>
          <h1 style={{ margin: 0 }}>운동 시작</h1>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '0 0 18px' }}>어떤 루틴으로 할까요?</p>

        {routines.length > 0 && (
          <>
            <p className="section-title">내 루틴으로 시작</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
              {routines.map((r) => {
                const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
                return (
                  <button className="card between block" key={r.id} style={{ textAlign: 'left', marginBottom: 0, padding: '14px 16px' }} onClick={() => void importRoutine(r.id!)}>
                    <span className="row" style={{ gap: 13, minWidth: 0 }}>
                      <span style={{ width: 6, height: 40, borderRadius: 99, background: 'var(--accent)', flex: '0 0 auto' }} />
                      <span style={{ minWidth: 0 }}>
                        <span className="rr-name" style={{ display: 'block' }}>{r.name}</span>
                        <span className="rr-sub" style={{ display: 'block' }}>{r.exercises.length}개 운동 · {sets}세트</span>
                      </span>
                    </span>
                    <span aria-hidden style={{ width: 42, height: 42, borderRadius: 999, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', boxShadow: 'var(--shadow-blue)' }}>
                      <span style={{ width: 0, height: 0, borderLeft: '13px solid #fff', borderTop: '8px solid transparent', borderBottom: '8px solid transparent', marginLeft: 3 }} />
                    </span>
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

  // ── 진행 화면: 한 세트 집중(포커스 바) ─────────────────────
  // 포커스 운동: 사용자가 고른 것(activeIndex) 우선, 없으면 첫 미완료, 그것도 없으면 0.
  const firstIncomplete = work.findIndex((e) => e.sets.some((s) => s == null))
  const focusIdx = activeIndex != null && activeIndex < work.length
    ? activeIndex
    : firstIncomplete >= 0 ? firstIncomplete : 0
  const focusEx = work[focusIdx]
  const fx = exById[focusEx.exerciseId]
  const fWeighted = fx?.equipment !== 'bodyweight'
  const fName = fx?.name ?? '(운동)'
  const fTotal = focusEx.sets.length
  const fNoSets = focusEx.sets.every((s) => s == null)
  const fNextIdx = focusEx.sets.findIndex((s) => s == null)
  const isFree = routineId === FREE_ROUTINE_ID
  const isRoutine = !isFree
  // 포커스 운동 목표 줄
  const fSubLine = focusEx.setTargets
    ? `세트별 목표 · ${fTotal}세트`
    : !fWeighted
      ? `맨몸 · ${focusEx.targetReps}회 · ${fTotal}세트`
      : isRoutine
        ? `목표 ${focusEx.targetWeight}kg · ${focusEx.targetReps}회 · ${fTotal}세트`
        : `${focusEx.targetReps}회 · ${fTotal}세트`
  // 포커스 바(다음 세트) 입력값·참고
  const fDraft = fNextIdx >= 0 ? draftAt(focusEx, fNextIdx) : null
  const fIsDrop = !!fDraft?.drops && fDraft.drops.length > 0
  const fLast = fNextIdx >= 0 ? lastByExercise[focusEx.exerciseId]?.[fNextIdx] : undefined
  const fLastRef = fLast && fLast.status !== 'skipped'
    ? `지난번 · ${fLast.drops && fLast.drops.length > 0
      ? fLast.drops.map((x) => `${x.weight}×${x.reps}`).join('→')
      : `${fWeighted ? `${fLast.weight}kg·` : ''}${fLast.reps}회`}`
    : '첫 도전'
  const fSetKey = `${focusIdx}:${fNextIdx}`

  // 상단 모드 배지
  const modeLabel = isFree ? '자유' : '루틴'
  const modeColor = isFree ? '#7c3aed' : 'var(--accent-press)'
  const modeBg = isFree ? '#f3eeff' : 'var(--accent-tint)'

  // ⋯ 시트 대상(운동/세트)
  const setMenuParts = setMenu ? setMenu.split(':').map(Number) : null
  const setMenuDraft = setMenuParts ? draftAt(work[setMenuParts[0]], setMenuParts[1]) : null
  const setMenuIsDrop = !!setMenuDraft?.drops && setMenuDraft.drops.length > 0
  const setMenuWeighted = setMenuParts ? exById[work[setMenuParts[0]].exerciseId]?.equipment !== 'bodyweight' : false
  // 운동 추가('add')·교체(포커스 운동, 세트 없을 때)는 오버레이 픽커로 띄운다.
  const pickerOpen = pickerFor === 'add' || (pickerFor === focusIdx && fNoSets)

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0,
      bottom: 'calc(var(--tabbar-h) + env(safe-area-inset-bottom))',
      maxWidth: 480, margin: '0 auto',
      display: 'flex', flexDirection: 'column', minHeight: 0,
      background: 'var(--bg)', zIndex: 5,
    }}>
      {bodyPrompt && (
        <BodyCompPrompt fields={bodyLog.fields} onSave={(m) => void saveBody(m)} onSkip={() => setBodyPrompt(false)} />
      )}
      {askDisableRec && goalSettings && (
        <div className="sheet-backdrop">
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 6 }}>무게 추천을 끌까요?</div>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: '.84rem', lineHeight: 1.55 }}>
              최근에 추천을 거의 안 쓰셨어요. 끄면 시작할 때 더 이상 안 물어봐요. 나중에 설정에서 다시 켤 수 있어요.
            </p>
            <button className="primary block" onClick={() => { persistSettings({ ...goalSettings, suggestWeight: false }); setAskDisableRec(false) }}>
              네, 꺼주세요
            </button>
            <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }}
              onClick={() => { persistSettings({ ...goalSettings, recNeverAskDisable: true }); setAskDisableRec(false) }}>
              아니요, 계속 받을게요
            </button>
          </div>
        </div>
      )}

      {/* 고정 상단: 헤더 + 진행바 + 휴식 타이머 + 포커스 바(지금 할 한 세트). 가운데 기록·관리만 스크롤. */}
      <div style={{ flex: '0 0 auto', background: 'var(--bg)' }}>
        <div style={{ background: '#fff', borderBottom: '1px solid var(--border)' }}>
          <div className="topbar" style={{ margin: '0 0 6px', padding: '8px 16px 0' }}>
            <button className="backbtn" aria-label="뒤로" onClick={leave}>‹</button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row" style={{ gap: 6, minWidth: 0 }}>
                <h1 style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{routineName || '자유 운동'}</h1>
                <span style={{ fontSize: 9, fontWeight: 700, color: modeColor, background: modeBg, borderRadius: 6, padding: '3px 6px', flex: '0 0 auto' }}>{modeLabel}</span>
              </div>
              <div className="num-font" style={{ fontSize: 12, fontWeight: 700, color: 'var(--slate-400)', marginTop: 2 }}>● 총 {formatElapsed(elapsed)}</div>
            </div>
            <button className="hchip" style={{ background: 'var(--ink)', color: '#fff' }} onClick={() => void finish()}>운동 종료</button>
          </div>
          <div className="between" style={{ alignItems: 'baseline', padding: '0 16px 6px' }}>
            <span className="small-muted" style={{ fontWeight: 600 }}>전체 진행</span>
            <span>
              <span className="num-font" style={{ fontWeight: 800, fontSize: 15 }}>{doneSets}</span>
              <span className="faint" style={{ fontSize: 12, fontWeight: 600 }}> / {totalSets} 세트</span>
            </span>
          </div>
          <div role="progressbar" aria-label="전체 진행률"
            aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0}
            style={{ height: 7, background: 'var(--surface-50)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: totalSets > 0 ? `${(doneSets / totalSets) * 100}%` : '0%', background: 'var(--green)', transition: 'width .4s cubic-bezier(.3,.8,.3,1)' }} />
          </div>
        </div>

        {timer.running && (
          <div style={{ padding: '10px 16px 0' }}>
            <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total}
              onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
          </div>
        )}

        {/* ── 포커스 바: 지금 할 한 세트만 크게 ── */}
        {fNextIdx >= 0 ? (
          <div style={{ background: '#fff', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '12px 16px 15px', marginTop: timer.running ? 8 : 6 }}>
            <div className="between" style={{ marginBottom: 9 }}>
              <span className="small-muted" style={{ fontWeight: 700 }}>운동 {focusIdx + 1} / {work.length}</span>
              <span className="small-muted">{fLastRef}</span>
            </div>
            <div className="between" style={{ marginBottom: 11 }}>
              <span className="row" style={{ gap: 7, minWidth: 0 }}>
                <span style={{ fontSize: 21, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fName}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', flex: '0 0 auto' }}>{fNextIdx + 1}세트</span>
                {fIsDrop && <span style={{ fontSize: 9, fontWeight: 700, color: '#7c3aed', background: '#f3eeff', borderRadius: 6, padding: '3px 7px', flex: '0 0 auto' }}>드롭세트</span>}
              </span>
              <button className="small" aria-label="세트 메뉴" onClick={() => setSetMenu(setMenu === fSetKey ? null : fSetKey)}
                style={{ padding: '4px 9px', lineHeight: 1, fontWeight: 800, color: 'var(--muted)', flex: '0 0 auto' }}>⋯</button>
            </div>
            {/* 세트 진행 점 */}
            <div style={{ display: 'flex', gap: 5, marginBottom: 13 }}>
              {focusEx.sets.map((s, si) => (
                <div key={si} style={{ flex: 1, height: 6, borderRadius: 99, background: s != null ? 'var(--green)' : si === fNextIdx ? 'var(--accent)' : 'var(--surface-50)' }} />
              ))}
            </div>
            {fIsDrop && fDraft ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
                {fDraft.drops!.map((dr, di) => (
                  <div key={di} className="setrow-active" style={{ borderColor: '#e9defb' }}>
                    <span style={{ width: 40, flex: '0 0 auto', fontSize: 11, fontWeight: 700, color: '#7c3aed' }}>{di === 0 ? '시작' : `드롭${di}`}</span>
                    <div className="setrow-vals">
                      <span className="setval"><NumberField decimal value={dr.weight} onChange={(n) => updateDrop(focusIdx, fNextIdx, di, n, dr.reps)} ariaLabel={`드롭 ${di + 1} 무게`} /><span className="u">kg</span></span>
                      <span className="setval-x">×</span>
                      <span className="setval"><NumberField value={dr.reps} onChange={(n) => updateDrop(focusIdx, fNextIdx, di, dr.weight, n)} ariaLabel={`드롭 ${di + 1} 횟수`} /><span className="u">회</span></span>
                    </div>
                    {fDraft.drops!.length > 1 && <button className="setskip" aria-label={`드롭 ${di + 1} 삭제`} onClick={() => removeDrop(focusIdx, fNextIdx, di)}>✕</button>}
                  </div>
                ))}
                <button type="button" onClick={() => addDrop(focusIdx, fNextIdx)} style={{ width: '100%', minHeight: 0, padding: 8, borderRadius: 10, boxShadow: 'none', border: '1px dashed #e9defb', background: '#f3eeff', color: '#7c3aed', fontSize: 12, fontWeight: 700 }}>＋ 드롭 단계 추가</button>
              </div>
            ) : fDraft ? (
              <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                {fWeighted ? (
                  <div style={{ flex: 1, background: 'var(--surface-50)', border: '1px solid var(--border)', borderRadius: 13, padding: '8px 8px 9px' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--slate-400)', textAlign: 'center', marginBottom: 5 }}>무게(kg)</div>
                    <Stepper className="big" value={fDraft.weight} onChange={(n) => updateDraft(focusIdx, fNextIdx, n, fDraft.reps)} step={2.5} decimal ariaLabel="무게" />
                  </div>
                ) : (
                  <div style={{ flex: 1, background: 'var(--surface-50)', border: '1px solid var(--border)', borderRadius: 13, padding: '8px 8px 9px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--slate-400)', marginBottom: 5 }}>무게</div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', background: '#fff', borderRadius: 8, padding: '6px 14px' }}>맨몸</span>
                  </div>
                )}
                <div style={{ flex: 1, background: 'var(--surface-50)', border: '1px solid var(--border)', borderRadius: 13, padding: '8px 8px 9px' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--slate-400)', textAlign: 'center', marginBottom: 5 }}>횟수(회)</div>
                  <Stepper className="big" value={fDraft.reps} onChange={(n) => updateDraft(focusIdx, fNextIdx, fWeighted ? fDraft.weight : 0, n)} step={1} ariaLabel="횟수" />
                </div>
              </div>
            ) : null}
            <button data-tour="set-check" aria-label="이 세트 완료" onClick={() => completeSet(focusIdx, fNextIdx)}
              style={{ width: '100%', minHeight: 56, borderRadius: 14, background: 'var(--accent)', border: 'none', color: '#fff', fontSize: 17, fontWeight: 800, boxShadow: 'var(--shadow-blue)' }}>눌러서 완료 ✓</button>
          </div>
        ) : (
          <div style={{ background: 'var(--green-bg)', borderTop: '1px solid var(--green-border)', borderBottom: '1px solid var(--green-border)', padding: 16, textAlign: 'center', marginTop: timer.running ? 8 : 6 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--green-600)' }}>{fName} 완료 ✓</div>
            <div className="small-muted" style={{ marginTop: 3 }}>아래 ‘오늘 운동’에서 다른 운동을 골라요</div>
          </div>
        )}
      </div>

      {/* 스크롤 가운데: 이 운동 기록 · 관리 (이 영역만 스크롤된다) */}
      <div className="noscrollbar" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px 14px' }}>
        <OverlayPermissionBanner />
        <p className="section-title" style={{ marginTop: 0 }}>이 운동 기록 · 관리</p>
        <div className="card" style={{ border: '1.5px solid var(--border)' }}>
        <div className="between" style={{ marginBottom: 4 }}>
          {fNoSets ? (
            <button type="button" className="exname" style={{ minWidth: 0 }} onClick={() => setPickerFor(pickerFor === focusIdx ? null : focusIdx)}>
              <span className="row" style={{ gap: 6, minWidth: 0 }}>
                <span className="title-lg" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fName}</span>
                {fx && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-tint)', borderRadius: 6, padding: '3px 7px', flex: '0 0 auto' }}>교체 ⇄</span>}
              </span>
              {fx && <span className="small-muted" style={{ display: 'block', marginTop: 2 }}>{fSubLine}</span>}
            </button>
          ) : (
            <div style={{ minWidth: 0 }}>
              <div className="title-lg">{fName}</div>
              {fx && <div className="small-muted" style={{ marginTop: 2 }}>{fSubLine}</div>}
            </div>
          )}
          <button className="small" aria-label="운동 메뉴" onClick={() => setExMenu(exMenu === focusIdx ? null : focusIdx)}
            style={{ padding: '4px 9px', lineHeight: 1, fontWeight: 800, color: 'var(--muted)', flex: '0 0 auto' }}>⋯</button>
        </div>

        <ExerciseMemo value={focusEx.note ?? ''} onChange={(v) => setEntryNote(focusIdx, v)} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {focusEx.sets.map((set, si) => {
            if (set != null) {
              return <CompletedSetRow key={si} index={si} set={set} weighted={fWeighted}
                onEdit={(w, r) => editCompletedSet(focusIdx, si, w, r)}
                onUndo={() => uncompleteSet(focusIdx, si)}
                onDelete={focusEx.sets.length > 1 ? () => removeSet(focusIdx, si) : undefined} />
            }
            // 진행 중(다음) 세트는 상단 포커스 바에 있으니 여기선 건너뛴다. 나머지 안 한 세트는 계획 미리보기.
            if (si === fNextIdx) return null
            return <UpcomingSetRow key={si} index={si} weighted={fWeighted} draft={draftAt(focusEx, si)} />
          })}
          <button type="button" onClick={() => addSet(focusIdx)} style={{
            width: '100%', minHeight: 0, padding: 8, borderRadius: 11, boxShadow: 'none',
            border: '1px dashed var(--border)', background: 'transparent',
            color: 'var(--faint)', fontSize: 12, fontWeight: 600,
          }}>＋ 세트 추가</button>
        </div>
        </div>
      </div>

      {/* 고정 하단: 오늘 운동 전환·추가 (항상 같은 자리에 고정) */}
      <div style={{ flex: '0 0 auto', background: '#fff', borderTop: '1px solid var(--border)', padding: '10px 16px calc(10px + env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={() => setBSheet(true)}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-50)', border: '1px solid var(--border)', borderRadius: 14, padding: '14px 16px', textAlign: 'left', boxShadow: 'none' }}>
          <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--slate-700)' }}>오늘 운동 {work.length}개 · 전환·추가</span>
          <span aria-hidden style={{ color: 'var(--slate-400)', fontWeight: 800 }}>▾</span>
        </button>
        <button className="ghost block" style={{ marginTop: 2, minHeight: 36 }} onClick={leave}>나중에 이어하기</button>
      </div>

      {/* 운동 추가/바꾸기 픽커(오버레이) */}
      {pickerOpen && (
        <div className="sheet-backdrop" onClick={() => setPickerFor(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, margin: '0 auto', maxHeight: '88vh', overflowY: 'auto', padding: '0 12px calc(12px + env(safe-area-inset-bottom))' }}>
            <ExercisePicker title={pickerFor === 'add' ? '운동 고르기' : '운동 바꾸기'} catalog={catalog} excludeIds={pickerExclude}
              onPick={onPickExercise} onClose={() => setPickerFor(null)} onCreate={pickerFor === 'add' ? createAndAdd : undefined} />
          </div>
        </div>
      )}

      {/* 운동 전환 시트 */}
      {bSheet && (
        <div className="sheet-backdrop" onClick={() => setBSheet(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 12 }}>오늘 운동</div>
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 13 }}>
              {work.map((e, i) => {
                const ex = exById[e.exerciseId]
                const d = e.sets.filter((s) => s != null).length
                const full = e.sets.length > 0 && d === e.sets.length
                const act = i === focusIdx
                return (
                  <button key={i} type="button" onClick={() => { setActiveIndex(i); setBSheet(false) }}
                    className="between block" style={{ background: act ? 'var(--accent-tint)' : 'var(--surface-50)', border: `1.5px solid ${act ? 'var(--accent-soft)' : 'var(--border)'}`, borderRadius: 13, padding: '13px 15px', textAlign: 'left', marginBottom: 0 }}>
                    <span className="row" style={{ gap: 9, minWidth: 0 }}>
                      <span aria-hidden style={{ width: 26, height: 26, borderRadius: 8, background: full ? 'var(--green-bg)' : 'var(--accent-tint)', color: full ? 'var(--green-600)' : 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, flex: '0 0 auto', fontFamily: 'var(--font-num)' }}>{full ? '✓' : i + 1}</span>
                      <span style={{ fontWeight: 700, fontSize: 14, color: act ? 'var(--accent-press)' : 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ex?.name ?? '운동'}</span>
                    </span>
                    <span className="num-font" style={{ fontWeight: 700, fontSize: 12, flex: '0 0 auto', color: full ? 'var(--green-600)' : act ? 'var(--accent)' : 'var(--slate-400)' }}>{full ? '완료' : `${d}/${e.sets.length}`}</span>
                  </button>
                )
              })}
            </div>
            <button className="tint block" disabled={catalog.length === 0} onClick={() => { setBSheet(false); openPicker() }}>＋ 운동 추가</button>
            {routines.length > 0 && isFree && (
              <button className="ghost block" onClick={() => { setBSheet(false); setMode('pickRoutine') }}>📋 루틴 가져오기</button>
            )}
            <div style={{ marginTop: 8 }}>
              <div className="small-muted" style={{ fontWeight: 600, marginBottom: 6 }}>오늘 전체 메모</div>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="오늘 운동 전체 메모 (선택) — 컨디션, 다음에 바꿀 점 등"
                aria-label="전체 메모"
                style={{ width: '100%', minHeight: 52, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }}
              />
            </div>
            {isFree && (
              <p className="small-muted" style={{ marginTop: 10 }}>
                종료하면 오늘 운동이 "{dateRoutineName(new Date())}"으로 자동 저장돼요. 이름은 설정 → 루틴 관리에서 바꿀 수 있어요.
              </p>
            )}
          </div>
        </div>
      )}

      {/* 운동 ⋯ 액션 시트 */}
      {exMenu != null && work[exMenu] && (
        <div className="sheet-backdrop" onClick={() => setExMenu(null)} style={{ alignItems: 'flex-end' }}>
          <div onClick={(ev) => ev.stopPropagation()} style={{ width: '100%', maxWidth: 480, padding: 14, boxSizing: 'border-box' }}>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden', marginBottom: 9 }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 12, fontWeight: 700, color: 'var(--slate-400)' }}>{exById[work[exMenu].exerciseId]?.name ?? '운동'}</div>
              {work[exMenu].sets.every((s) => s == null) && (
                <button style={{ ...sheetItem, borderBottom: '1px solid var(--border)', color: 'var(--accent)' }} onClick={() => { const i = exMenu; setExMenu(null); setPickerFor(i) }}>다른 운동으로 교체</button>
              )}
              <button style={{ ...sheetItem, color: '#dc2626' }} onClick={() => { const i = exMenu; setExMenu(null); removeExercise(i) }}>운동 빼기</button>
            </div>
            <button style={{ ...sheetItem, background: '#fff', borderRadius: 16, textAlign: 'center' }} onClick={() => setExMenu(null)}>취소</button>
          </div>
        </div>
      )}

      {/* 세트 ⋯ 액션 시트 */}
      {setMenuParts && work[setMenuParts[0]] && (
        <div className="sheet-backdrop" onClick={() => setSetMenu(null)} style={{ alignItems: 'flex-end' }}>
          <div onClick={(ev) => ev.stopPropagation()} style={{ width: '100%', maxWidth: 480, padding: 14, boxSizing: 'border-box' }}>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden', marginBottom: 9 }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 12, fontWeight: 700, color: 'var(--slate-400)' }}>{setMenuParts[1] + 1}세트</div>
              {setMenuWeighted && (setMenuIsDrop
                ? <button style={{ ...sheetItem, color: '#7c3aed', borderBottom: '1px solid var(--border)' }} onClick={() => convertToNormalSet(setMenuParts[0], setMenuParts[1])}>일반 세트로 되돌리기</button>
                : <button style={{ ...sheetItem, color: '#7c3aed', borderBottom: '1px solid var(--border)' }} onClick={() => convertToDropSet(setMenuParts[0], setMenuParts[1])}>드롭세트로 만들기</button>)}
              {work[setMenuParts[0]].sets.length > 1 && (
                <button style={{ ...sheetItem, color: '#dc2626' }} onClick={() => { const [ei, si] = setMenuParts; setSetMenu(null); removeSet(ei, si) }}>세트 삭제</button>
              )}
            </div>
            <button style={{ ...sheetItem, background: '#fff', borderRadius: 16, textAlign: 'center' }} onClick={() => setSetMenu(null)}>취소</button>
          </div>
        </div>
      )}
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
