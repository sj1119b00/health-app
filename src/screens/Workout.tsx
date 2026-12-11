import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise, Session, SessionEntry, SetRecord, Settings, Equipment, Muscle, BodyField } from '../types'
import { incrementFor, FREE_ROUTINE_ID, setVolume } from '../types'
import {
  listExercises, listRoutines, getRoutine, listAllSessions,
  addSession, addExercise, getSettings, saveSettings, saveRoutine, addBodyMetric,
} from '../repo'
import { finalizeSets } from '../logic/finalize'
import { gritToday, gritGainForSave } from '../logic/grit'
import { formatElapsed } from '../lib/duration'
import { appConfirm } from '../lib/dialog'
import { t, tn } from '../i18n'
import StartSuggestSheet, { type SheetResult } from '../components/StartSuggestSheet'
import { authorizeTrainerApply, applyTrainerChanges } from '../ai/preWorkout'
import { loadCoach } from '../ai/storage'

import type { PreWorkoutContext } from '../ai/preWorkout'
import { collectBody } from '../agent/facts'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel, stepInDisplay } from '../lib/weight'
import { useRestTimer } from '../hooks/useRestTimer'
import { useElapsed } from '../hooks/useElapsed'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import { useRestEndNotification, restEndHaptic, clearDeliveredRestNotification } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import { useRestLiveActivity } from '../lib/restLiveActivityNative'
import { stopRestAlerts } from '../lib/restAlerts'
import ExerciseMemo from '../components/ExerciseMemo'
import ExercisePicker from '../components/ExercisePicker'
import FinishCard from '../components/FinishCard'
import RestTimerBar, { RestOverBanner } from '../components/RestTimerBar'
import RoutineAddAsk, { type RoutineAddItem } from '../components/RoutineAddAsk'
import { getDemoRoutineId, endDemo, buildTrial, TRIAL_ROUTINE_ID, TRIAL_REST_SECONDS } from '../lib/demo'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import RestPermissionBanner from '../components/RestPermissionBanner'
import {
  WorkoutTop, ExerciseTabs, ExerciseHead, ValueRow, StaticValueRow, DropEditor, ActiveSetCard,
  PendingSetRow, DoneSetRow, PrBanner, ExerciseDoneBanner, SetSlot, AddSetButton,
} from '../components/workout/WorkoutParts'
import { setValueText } from '../components/workout/format'
import { useAssembly, useSetFlip, useTabFlip } from '../components/workout/useWorkoutMotion'
import { buildStartSuggestions, type StartSuggestionRow } from '../logic/startSuggestions'
import { onRecAccept, onRecDecline } from '../logic/recDecline'
import { nextRoutine } from '../logic/nextRoutine'
import StartSuggestModal from '../components/StartSuggestModal'
import BodyCompPrompt, { type BodyCompInput } from '../components/BodyCompPrompt'
import { loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, type ActiveWorkEntry, type SetDraft } from '../lib/activeWorkout'
import { runAutoBackup } from '../lib/backupRun'

// 자유 운동: 루틴 없이 시작해서 그때그때 운동을 담아 기록한다. 루틴을 통째로 가져올 수도 있다.
type WorkEntry = ActiveWorkEntry

const DEFAULT_SETS = 3
/** 마지막 ✓ 뒤로 이만큼 지나서 끝내면 '이어서 끝낸 지난 운동'으로 보고 마지막 ✓ 시각에 저장한다. */
const STALE_FINISH_MS = 6 * 3600_000

// 하단 액션 시트(운동/세트 ⋯)의 한 줄 항목 공통 스타일
const sheetItem: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '15px 16px',
  background: 'transparent', border: 'none', fontSize: 15, fontWeight: 700,
  color: 'var(--ink)', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
}

/** 루틴 없이 끝낸 운동을 자동 저장할 때 쓰는 루틴 이름 (예: "2026년 6월 11일 루틴") */
function dateRoutineName(d: Date): string {
  return t('workout.dateRoutineName', {
    y: d.getFullYear(), m: d.getMonth() + 1, day: d.getDate(),
    date: d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
  })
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


interface FinishedSummary {
  title: string; doneSets: number; totalVolume: number; durationSec?: number
  /** 루틴에 없던 운동을 오늘 했으면 종료 후 "루틴에도 넣을까요?"(목업 04) */
  addAsk?: { routineId: number; routineName: string; items: RoutineAddItem[] }
  /** 이번 완료로 오른 그릿(0이면 오늘 이미 적립됨 → 연출 생략). */
  gritGain?: number
  /** 완료 직후 현재 그릿 총점. */
  gritScore?: number
}

/** 그 운동 기록에서 가장 무거운(건너뛰지 않은) 세트 — '지난번' 칩의 대표값 */
function topSet(sets: SetRecord[] | undefined): SetRecord | null {
  const done = (sets ?? []).filter((s) => s.status !== 'skipped')
  return done.length ? done.reduce((a, b) => (b.weight > a.weight ? b : a)) : null
}

// 세트 완료 미니 폭죽: 버튼 누른 자리에서 화면 고정으로 터지는 작은 조각 14개(방향·거리·색·크기)
// 색은 캔버스 조각 색(그릿 주황·파랑·초록·호박)만 쓴다.
const BURST = (() => {
  const colors = ['#ea580c', '#2563eb', '#22c55e', '#fbbf24']
  return Array.from({ length: 14 }, (_, i) => {
    const a = (-Math.PI / 2) + ((i / 14) - 0.5) * Math.PI * 1.7 // 위쪽 부채꼴로 퍼짐
    const r = 34 + (i % 3) * 14
    return { dx: `${(Math.cos(a) * r).toFixed(0)}px`, dy: `${(Math.sin(a) * r).toFixed(0)}px`, c: colors[i % colors.length], s: 5 + (i % 3) * 2 }
  })
})()

/** 저장할 기록의 완료(건너뛰지 않은) 세트 수와 총 볼륨(무게×횟수) — 완료 화면 요약용 */
function summarize(entries: SessionEntry[]): { doneSets: number; totalVolume: number } {
  let doneSets = 0
  let totalVolume = 0
  for (const en of entries) {
    for (const s of en.sets) {
      if (s.status === 'skipped') continue
      doneSets += 1
      totalVolume += setVolume(s)
    }
  }
  return { doneSets, totalVolume }
}

// ── 1분 체험(?trial=1): 실제 운동 화면 그대로, 코치마크가 진짜 조작을 차례로 짚어 준다 ──
// 안내 묶음은 그 순간이 오면 하나씩 뜬다: 처음(조립 후) → 첫 휴식 중 → 두 세트 뒤 → 다 끝냈을 때.
const TRIAL_GROUPS = ['intro', 'rest', 'tabs', 'finish'] as const
type TrialGroup = typeof TRIAL_GROUPS[number]

function trialSteps(group: TrialGroup): CoachStep[] {
  switch (group) {
    case 'intro': return [
      { title: t('rdw.trial.c.welcome.title'), body: t('rdw.trial.c.welcome.body') },
      { target: 'set-weight', title: t('rdw.trial.c.adjust.title'), body: t('rdw.trial.c.adjust.body') },
      { target: 'set-check', title: t('rdw.trial.c.complete.title'), body: t('rdw.trial.c.complete.body') },
    ]
    case 'rest': return [{ target: 'rest-bar', title: t('rdw.trial.c.rest.title'), body: t('rdw.trial.c.rest.body', { n: TRIAL_REST_SECONDS }) }]
    case 'tabs': return [{ target: 'ex-tabs', title: t('rdw.trial.c.tabs.title'), body: t('rdw.trial.c.tabs.body') }]
    case 'finish': return [{ target: 'finish', title: t('rdw.trial.c.finish.title'), body: t('rdw.trial.c.finish.body') }]
  }
}

/** 체험 안내 한 묶음. 단계 배열을 고정해 매초 다시 그려져도(시계·휴식) 안내 위치를 다시 잡지 않게 한다. */
function TrialCoach({ group, onDone }: { group: TrialGroup; onDone: () => void }) {
  const steps = useMemo(() => trialSteps(group), [group])
  return <CoachMarks always tourId={`trial-${group}`} steps={steps} onFinish={onDone} />
}

export default function Workout() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  // 1분 체험 모드: 메모리에서만 돈다(진행 중 운동 저장소·DB·알림 어디에도 쓰지 않음).
  const [trial] = useState(() => searchParams.get('trial') === '1')
  // 이미 본 체험 안내 묶음. 닫으면 그다음 순간의 묶음으로 넘어간다.
  const [trialSeen, setTrialSeen] = useState<TrialGroup[]>([])
  const trialDone = useMemo(() => Object.fromEntries(TRIAL_GROUPS.map((g) => [g, () => setTrialSeen((s) => (s.includes(g) ? s : [...s, g]))])) as Record<TrialGroup, () => void>, [])

  const [catalog, setCatalog] = useState<Exercise[]>([])
  const [routines, setRoutines] = useState<Routine[]>([])
  const [defaultRest, setDefaultRest] = useState(90)
  // 운동별 가장 최근에 실제로 한 무게·횟수 → 운동을 담을 때 기본값으로 미리 채워준다.
  const [lastPerf, setLastPerf] = useState<Record<number, { weight: number; reps: number }>>({})

  // 시작 제안 모달: 대기 중인 루틴 시작 정보
  const [trainer, setTrainer] = useState<{ built: { id: number; name: string; entries: WorkEntry[] }; context: PreWorkoutContext; rows: StartSuggestionRow[]; bodyEnabled: boolean } | null>(null)

  const startEpoch = useRef(0)
  useEffect(() => () => { startEpoch.current++ }, [])
  const [pending, setPending] = useState<{ built: { id: number; name: string; entries: WorkEntry[] }; rows: StartSuggestionRow[] } | null>(null)
  // §4.2: 부위는 계속 훈련 중인데 이 종목만 오래 쉰 경우 카드에 보일 중립 한 줄. 닫으면 이번 운동 동안 숨김.
  const [cardNotes, setCardNotes] = useState<Record<number, string>>({})
  const [allSessions, setAllSessions] = useState<Session[]>([])
  const [goalSettings, setGoalSettings] = useState<Settings | null>(null)

  const [routineId, setRoutineId] = useState<number>(FREE_ROUTINE_ID)
  const [routineName, setRoutineName] = useState('')
  const [work, setWork] = useState<WorkEntry[]>([])
  // 이번 운동 메모(선택). 진행 중에도 저장돼 나갔다 와도 유지된다.
  const [note, setNote] = useState('')
  // 운동 시작(첫 운동 담긴) 시점 ms. 총 운동 시간 계산·복원용.
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [lastDoneAt, setLastDoneAt] = useState<number | null>(null)
  // 운동 탭으로 고른 현재 운동(인덱스). 자동 점프 없이 사용자가 고른 운동에 머문다.
  const [curIdx, setCurIdx] = useState(0)
  // 선택(입력 중) 세트 index. 기본 = 첫 미완료 세트. 탭하면 그 세트가 선택되어 맨 위로.
  const [selIdx, setSelIdx] = useState<number | null>(null)
  // 제자리에서 무게·횟수만 고치는 완료 세트 index(있으면 그 행이 수정 폼으로).
  const [editIdx, setEditIdx] = useState<number | null>(null)
  // 첫 진입 때 1회만 '첫 미완료 운동'으로 포커스를 맞추기 위한 가드.
  const focusInit = useRef(false)
  // 운동 탭 가로 스크롤을 전환 시 처음으로 되돌리기 위한 참조.
  const tabsRef = useRef<HTMLDivElement>(null)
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
  // 시작 화면에서 사용자가 직접 고른 루틴(없으면 다음 차례 루틴이 선택돼 있다).
  const [pickId, setPickId] = useState<number | null>(null)
  // 더보기(⋯) 메뉴 열림 상태: 세트별("ei:si")·운동별(ei). 하단 액션 시트로 표시.
  const [setMenu, setSetMenu] = useState<string | null>(null)
  const [exMenu, setExMenu] = useState<number | null>(null)
  // 헤더 ⋯ → 오늘 전체 메모 시트 열림 상태.
  const [noteSheet, setNoteSheet] = useState(false)

  // 휴식 바에 보일 '방금 한 세트'(앱 재시작으로 복원된 휴식이면 모름 → 생략).
  const [lastDone, setLastDone] = useState<string | null>(null)
  // 휴식이 저절로 끝난 순간 3.5초 동안 "휴식 끝!" 배너(건너뛰기로 끝낸 건 제외).
  const [restOver, setRestOver] = useState<{ id: number } | null>(null)
  useEffect(() => {
    if (!restOver) return
    const h = setTimeout(() => setRestOver(null), 3500)
    return () => clearTimeout(h)
  }, [restOver])

  const timer = useRestTimer(() => {
    playBeep()
    vibrate()
    void restEndHaptic()
    if (document.visibilityState === 'hidden') void notifyRestDone()
    setRestOver((r) => ({ id: (r?.id ?? 0) + 1 }))
  })
  // 휴식 시작(endsAt 설정) 시 네이티브 로컬 알림 예약, 끝/건너뛰기(null) 시 취소. 웹에선 no-op.
  // 체험의 짧은 휴식은 화면 안에서만 보여 준다(시스템 알림·팝업·Live Activity 없음).
  useRestEndNotification(trial ? null : timer.endsAt)
  // 휴식 중 카운트다운을 다른 앱 위 플로팅 팝업으로(오버레이 권한 있을 때). 웹/권한없으면 no-op·알림만.
  useRestOverlay(trial ? null : timer.endsAt)
  // iOS: 같은 endsAt를 다이나믹 아일랜드·잠금화면 Live Activity로. 안드로이드/웹에선 no-op.
  useRestLiveActivity(trial ? null : timer.endsAt)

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

  // 운동별 지금까지의 최고 무게(이번 운동 제외) → '최고' 칩·개인 최고기록 판정.
  const bestByExercise = useMemo(() => {
    const m: Record<number, number> = {}
    for (const s of allSessions) {
      for (const e of s.entries) {
        for (const x of e.sets) if (x.status !== 'skipped' && x.weight > (m[e.exerciseId] ?? 0)) m[e.exerciseId] = x.weight
      }
    }
    return m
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

      // 1분 체험: 준비된 짧은 루틴을 메모리에만 담는다. 진행 중이던 실제 운동은 읽지도 덮어쓰지도 않는다.
      // '지난번·최고' 칩은 체험용 가짜 어제 기록으로만 계산한다(실제 기록과 섞지 않음).
      if (trial) {
        void endDemo().catch(() => { /* 옛 데모 흔적 정리 실패는 조용히 무시 */ })
        const tr = buildTrial(exs, new Date())
        if (tr.entries.length === 0) { navigate('/', { replace: true }); return }
        setAllSessions(tr.history)
        setRoutineId(TRIAL_ROUTINE_ID); setRoutineName(t('rdw.trial.title')); setWork(tr.entries)
        setStartedAt(Date.now())
        setReady(true)
        return
      }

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
        setLastDoneAt(saved.lastDoneAt ?? null)
        if (saved.restEndsAt) timer.resume(saved.restEndsAt)
        setReady(true)
        return
      }

      // 홈에서 특정 루틴의 "시작"을 눌러 들어온 경우 그 루틴을 바로 담는다.
      const rid = searchParams.get('routine')
      // startRoutine은 아래에 선언된 안정적인 함수 선언(hoisting)이라 재할당 우려가 없다.
      // eslint-disable-next-line react-hooks/immutability
      if (rid) { await startRoutine(Number(rid), sessions, mapById(exs), st, perf, Date.now()) }
      setReady(true)
    })()
    // 마운트 시 1회만. timer.resume은 안정적.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // work가 처음 채워지는 순간 시작 시각을 기록(이미 있으면 유지)하고, 체성분 입력(설정 시)을
  // 1회 띄운다. 운동을 담는 지점에서 호출한다(effect 안에서 setState하면 연쇄 렌더가 발생).
  // bodyEnabled는 마운트 중 startRoutine처럼 bodyLog state가 아직 반영 전인 경우 설정값을 직접 넘긴다.
  function markStarted(bodyEnabled = bodyLog.enabled) {
    setStartedAt((prev) => prev ?? Date.now())
    if (bodyEnabled && !bodyPromptShown.current) { bodyPromptShown.current = true; setBodyPrompt(true) }
  }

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
  // 체험은 저장하지도 지우지도 않는다 — 진행 중이던 실제 운동이 그대로 남는다.
  // 운동을 끝낸 뒤(완료 화면)엔 다시 저장하지 않는다 — 휴식이 멈추며 endsAt가 바뀌어도 "진행 중인 운동"이 되살아나지 않게.
  const endedRef = useRef(false)
  useEffect(() => {
    if (!ready || trial || endedRef.current) return
    if (work.length === 0 && routineId === FREE_ROUTINE_ID) { clearActiveWorkout(); return }
    saveActiveWorkout({ routineId, routineName, work, restEndsAt: timer.endsAt, note, startedAt: startedAt ?? undefined, lastDoneAt: lastDoneAt ?? undefined })
  }, [ready, trial, routineId, routineName, work, timer.endsAt, note, startedAt, lastDoneAt])

  // 앱으로 돌아오면 남은 휴식 끝 알림 정리 (웹=서비스워커, 네이티브=로컬 알림)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void clearRestNotification()
      void clearDeliveredRestNotification()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // 첫 진입(루틴 시작·이어하기) 때 한 번만 첫 미완료 운동으로 포커스를 맞춘다.
  useEffect(() => {
    if (!ready || focusInit.current || work.length === 0) return
    focusInit.current = true
    const fi = work.findIndex((e) => e.sets.some((s) => s == null))
    setCurIdx(fi >= 0 ? fi : 0)
    // work 내용 전체가 아니라 '처음 채워질 때' 한 번만 포커스를 잡으면 된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, work.length])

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

  // 새로 추가한 운동(맨 끝)으로 포커스를 옮긴다. 추가했으면 그 운동을 바로 하도록.
  function focusNewExercise() {
    setCurIdx(work.length) // append 직전 길이 = 새 운동 인덱스
    setSelIdx(null); setEditIdx(null)
    setExAnim((a) => ({ n: a.n + 1, dir: 'r' }))
    setPr(null); setDoneMsg(null)
  }

  /** 고르기 카드에서 후보에서 뺄 운동 id (add: 담긴 전체 / 변경: 다른 카드에 담긴 것) */
  const pickerExclude = useMemo(() => {
    if (typeof pickerFor === 'number') {
      return new Set(work.filter((_, i) => i !== pickerFor).map((e) => e.exerciseId))
    }
    return addedIds
  }, [pickerFor, addedIds, work])

  /**
   * ei 카드의 운동을 ex로 교체. 적어둔 무게·횟수·세트 수·순서·완료 상태는 하나도 건드리지 않고
   * 종목만 바꾼다(종목을 잘못 골랐을 때 다시 적지 않아도 되게). 완료한 세트가 있어도 바꿀 수 있다.
   * 완료 기록(SetRecord)은 운동 id를 따로 들고 있지 않고 이 항목 안에 들어 있어서, exerciseId 한 곳만
   * 바꾸면 화면·되돌리기·종료 저장이 한 번에 같이 따라온다(지난 기록은 건드리지 않는다).
   */
  function swapExercise(ei: number, ex: Exercise) {
    setWork((w) => {
      const next = w.slice()
      next[ei] = { ...next[ei], exerciseId: ex.id! }
      return next
    })
  }

  /** 최근 운동 칩에서 바로 담기 */
  function quickAdd(ex: Exercise) {
    unlockAudio(); requestNotifyPermission()
    markStarted()
    setWork((w) => [...w, entryFor(ex)])
  }

  /** 고른 운동을 담거나(add) 그 카드의 종목을 교체한다 */
  function onPickExercise(ex: Exercise) {
    if (typeof pickerFor === 'number') {
      swapExercise(pickerFor, ex)
    } else {
      unlockAudio(); requestNotifyPermission()
      focusNewExercise()
      markStarted()
      setWork((w) => [...w, entryFor(ex)])
    }
    setPickerFor(null)
  }

  /** 검색 픽커의 "직접 추가"로 새 운동을 만든다(운동 화면·시작 추천 시트 공용) */
  async function makeExercise(draft: { name: string; muscle: Muscle; equipment: Equipment }): Promise<Exercise> {
    const ex: Exercise = {
      name: draft.name, muscle: draft.muscle, equipment: draft.equipment,
      incrementKg: incrementFor(draft.muscle, false, draft.equipment),
    }
    ex.id = await addExercise(ex)
    setCatalog(await listExercises())
    return ex
  }

  /** 검색 픽커에서 직접 추가한 새 운동을 만들어 바로 담는다 */
  async function createAndAdd(draft: { name: string; muscle: Muscle; equipment: Equipment }) {
    const ex = await makeExercise(draft)
    unlockAudio(); requestNotifyPermission()
    focusNewExercise()
    markStarted()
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
      // 예전에 사진으로 가져와 세트 수가 소수(3.5)로 저장된 루틴도 열리게(Array(3.5)는 오류)
      const n = Math.max(1, Math.round(re.targetSets) || 1)
      return {
        exerciseId: re.exerciseId,
        targetWeight: tw,
        targetReps: tr,
        restSeconds: re.restSeconds,
        sets: Array(n).fill(null),
        drafts: Array.from({ length: n }, () => ({ weight: tw, reps: tr })),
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
    now: number,
  ) {
    unlockAudio(); requestNotifyPermission()
    const epoch = ++startEpoch.current
    const r = await getRoutine(rid)
    if (!r?.id || epoch !== startEpoch.current) return
    const built = { id: r.id, name: r.name, entries: buildEntriesFrom(r, perf) }
    // 무게 추천 끔(suggestWeight===false)이면 시작 제안 모달을 띄우지 않는다(지난번 무게로 미리채움·참고표시는 유지).
    // now(현재 시각)는 호출부(effect·핸들러)에서 넘긴다 — 렌더 중 Date.now() 호출을 피한다.
    const sugg = settings.suggestWeight === false
      ? { rows: [], cardNotes: {} }
      : buildStartSuggestions(r, sessions, exMap, settings, now, perf)
    setCardNotes(sugg.cardNotes)
    if (loadCoach().consent && settings.suggestWeight !== false) {
      const body = await collectBody().catch(() => undefined) // AI 시작 점검에 신체 정보도 함께(있을 때만)
      if (epoch !== startEpoch.current) return
      setTrainer({ built, rows: sugg.rows, bodyEnabled: settings.bodyLogEnabled === true, context: { routine: { id: r.id, name: r.name }, ...(body ? { body } : {}), entries: built.entries, catalog: Object.values(exMap).map(e => ({ id: e.id, name: exName(e.name), equipment: e.equipment })), localSuggestions: sugg.rows, recentSessions: [...sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map(s => ({ date: s.date, entries: s.entries.filter(e => r.exercises.some(re => re.exerciseId === e.exerciseId)).map(e => ({ exerciseId: e.exerciseId, sets: e.sets.filter(set => set.status !== 'skipped').slice(0, 20).map(set => ({ weight: set.weight, reps: set.reps, ...(set.drops ? { drops: set.drops.map(d => ({ weight: d.weight, reps: d.reps })) } : {}) })) })) })), suggestWeight: true } })
      return
    }
    if (sugg.rows.length > 0) { setPending({ built, rows: sugg.rows }); return }
    commitStart(built, settings.bodyLogEnabled === true)
  }

  function commitStart(built: { id: number; name: string; entries: WorkEntry[] }, bodyEnabled = bodyLog.enabled) {
    setRoutineId(built.id); setRoutineName(built.name); setWork(built.entries)
    if (built.entries.length > 0) markStarted(bodyEnabled)
  }

  // 무게 추천 설정 저장(로컬 state + IndexedDB). goalSettings 없으면 무시.
  function persistSettings(next: Settings) {
    setGoalSettings(next)
    void saveSettings(next)
  }

  // 엔진 추천 반영(선택한 운동의 무게·목표 횟수) — 기본 시트·AI 시트 공용
  function applyEngine(entries: WorkEntry[], applyById: Record<number, { weight: number; reps?: number }>): WorkEntry[] {
    return entries.map((e) => {
      const a = applyById[e.exerciseId]
      if (a == null || a.weight <= 0 || e.setTargets) return e
      const nr = a.reps
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps })))
        .map((d, i) => (e.sets[i] == null ? { weight: a.weight, reps: nr ?? d.reps } : d))
      return { ...e, targetWeight: a.weight, ...(nr != null && nr > 0 ? { targetReps: nr } : {}), drafts }
    })
  }

  // 모달 "선택 적용하고 시작": 선택한 운동 무게·목표횟수 반영 + 거절 연속 리셋(수락)
  function applyPending(applyById: Record<number, { weight: number; reps?: number }>) {
    if (!pending) return
    commitStart({ ...pending.built, entries: applyEngine(pending.built.entries, applyById) })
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

  async function importRoutine(rid: number, now: number) {
    if (!goalSettings) return
    await startRoutine(rid, allSessions, exById, goalSettings, lastPerf, now)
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
    // 드롭 편집기는 선택(파란) 행에서만 보이므로 이 세트를 선택해 맨 위로 올린다.
    setEditIdx(null)
    setSelIdx(si)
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

  // 방금 완료한 세트(폭죽 표시용). id로 같은 세트를 다시 완료해도 또 터진다.
  const [burst, setBurst] = useState<{ x: number; y: number; id: number } | null>(null)
  useEffect(() => {
    if (!burst) return
    const h = setTimeout(() => setBurst(null), 900)
    return () => clearTimeout(h)
  }, [burst])

  // 세트 카드 이동 모션(FLIP): 탭·완료·되돌리기로 순서가 바뀌면 옛 자리에서 새 자리로 미끄러진다
  // (새 '이번 세트'는 파란 빛, 내려간 카드는 연파랑→흰색). 운동 탭 카드도 순서가 바뀌면 가로로 미끄러진다.
  const setListRef = useRef<HTMLDivElement>(null)
  useSetFlip(setListRef)
  const noteTabScroll = useTabFlip(tabsRef)
  // 화면이 처음 열릴 때 1.5초 조립(조립 중에도 누를 수 있다).
  const asm = useAssembly(ready && !finished && !trainer && !pending && work.length > 0)

  // 운동 이름 줄이 바뀔 때 들어오는 방향(오른쪽 운동이면 오른쪽에서). n이 바뀌면 다시 재생.
  const [exAnim, setExAnim] = useState<{ n: number; dir: 'r' | 'l' }>({ n: 0, dir: 'r' })
  // 방금 끝낸 세트(체크 그리기·초록 고리·+볼륨 떠오름) 1.3초.
  const [fresh, setFresh] = useState<{ k: string; id: number } | null>(null)
  useEffect(() => {
    if (!fresh) return
    const h = setTimeout(() => setFresh(null), 1300)
    return () => clearTimeout(h)
  }, [fresh])
  // 개인 최고기록 배너 4.2초(그 운동을 보고 있을 때만).
  const [pr, setPr] = useState<{ ei: number; detail: string; id: number } | null>(null)
  useEffect(() => {
    if (!pr) return
    const h = setTimeout(() => setPr(null), 4200)
    return () => clearTimeout(h)
  }, [pr])
  // 운동 하나를 다 끝냈을 때 "X 끝! · 다음은 Y" 배너(다른 운동으로 가면 사라짐).
  const [doneMsg, setDoneMsg] = useState<number | null>(null)

  // ✓ = 이 세트 완료(기록 + 휴식 시작). 이후 아직 안 한 세트엔 방금 한 값을 이어준다.
  function completeSet(ei: number, si: number, at?: { x: number; y: number }) {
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
    // 개인 최고: 지난 기록 최고와 이번 운동에서 이미 끝낸 세트보다 무거우면(지난 기록이 있을 때만).
    const hist = weighted ? (bestByExercise[entry.exerciseId] ?? 0) : 0
    if (hist > 0) {
      const before = Math.max(hist, ...entry.sets.map((s, i) => (i !== si && s && s.status !== 'skipped' ? s.weight : 0)))
      if (record.weight > before) setPr((p) => ({ ei, detail: t('rdw.prDetail', { v: setValueText(true, record), old: fmtWeight(before) }), id: (p?.id ?? 0) + 1 }))
    }
    setFresh((f) => ({ k: `${ei}:${si}`, id: (f?.id ?? 0) + 1 }))
    setLastDone(`${ex ? exName(ex.name) : t('history.exercise.fallback')} ${setValueText(weighted, record)}`)
    setRestOver(null)
    setDoneMsg(entry.sets.every((s, i) => i === si || s != null) ? ei : null)
    // ✓ 누름 처리기 안(렌더 중이 아님)이라 현재 시각을 읽어도 된다
    // eslint-disable-next-line react-hooks/purity
    setLastDoneAt(Date.now())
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
    if (at) setBurst((b) => ({ ...at, id: (b?.id ?? 0) + 1 }))
    // 운동을 다 끝내도 다음 운동으로 자동 점프하지 않는다(완료한 세트를 그대로 보여줌).
    // 선택을 비워 자동(첫 미완료)으로 — 다음 미완료 세트가 펼쳐진다. 다 끝나면 펼친 입력 없음.
    setEditIdx(null)
    setSelIdx(null)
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
      // 드롭세트면 첫 드롭도 같이 고친다(weight·reps는 첫 드롭과 같아야 표시·볼륨·지난 기록이 맞다)
      sets[si] = { ...prev, status, weight, reps, ...(prev.drops?.length ? { drops: [{ weight, reps }, ...prev.drops.slice(1)] } : {}) }
      next[ei] = { ...e, sets }
      return next
    })
  }

  // 완료 세트의 ↩를 누르면 미완료로 되돌린다(휴식은 건드리지 않음). 기록값으로 draft 시드.
  // 되돌린 세트는 '지금 하는 세트'가 되어 제자리에서 선택(펼침)된다.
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
    setEditIdx(null)
    setSelIdx(si)
  }

  // 대기 세트를 탭하면 그 세트를 선택(입력)으로 — 제자리에서 펼쳐진다.
  function selectSet(si: number) {
    setEditIdx(null)
    setSelIdx(si)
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
    const remaining = work[ei]?.sets.filter((_, i) => i !== si) ?? []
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
    // 선택·수정 인덱스 보정(현재 운동 세트가 한 칸씩 당겨짐).
    setEditIdx((cur) => (cur == null ? cur : cur === si ? null : cur > si ? cur - 1 : cur))
    setSelIdx((cur) => {
      if (cur == null) return cur
      if (cur === si) { const fu = remaining.findIndex((s) => s == null); return fu >= 0 ? fu : null }
      return cur > si ? cur - 1 : cur
    })
  }

  async function removeExercise(ei: number) {
    // 진행 중 기록을 통째로 날리지 않도록, 완료/입력한 세트가 있으면 한 번 더 확인한다.
    // (아직 아무것도 안 한 운동은 오추가로 보고 바로 뺀다.)
    const e = work[ei]
    const ex = exById[e.exerciseId]
    const hasRecorded = e.sets.some((s) => s != null)
    const exLabel = ex?.name ? exName(ex.name) : t('workout.thisExercise')
    if (hasRecorded && !(await appConfirm(t('workout.removeExercise.confirm', { name: exLabel }), { message: t('workout.removeExercise.msg'), confirmText: t('workout.removeExercise.cta'), danger: true }))) return
    setPickerFor(null)
    setExMenu(null)
    const remaining = work.filter((_, i) => i !== ei)
    setWork(remaining)
    // 자유 운동에서 마지막 운동까지 빼면 시작 시각도 초기화(경과시간·저장이 이어지지 않게).
    if (remaining.length === 0 && routineId === FREE_ROUTINE_ID) setStartedAt(null)
    // 포커스를 남은 운동으로 다시 맞추고 선택 세트도 그 운동의 첫 미완료로.
    const newCur = Math.max(0, Math.min(ei <= curIdx ? curIdx - 1 : curIdx, remaining.length - 1))
    const fx = remaining[newCur]
    const fu = fx ? fx.sets.findIndex((s) => s == null) : -1
    setCurIdx(newCur)
    setEditIdx(null)
    setSelIdx(fu >= 0 ? fu : null)
    setPr(null); setDoneMsg(null) // 운동 순번이 당겨지므로 배너는 비운다
  }

  // 종료 더블탭 가드: 2중 저장이 세션 기록을 중복시킨다(그릿은 하루 단위 중복 제거라 영향 없음).
  const finishingRef = useRef(false)
  async function finish() {
    if (finishingRef.current) return
    finishingRef.current = true
    try { await doFinish() } finally { finishingRef.current = false }
  }

  async function doFinish() {
    const entries: SessionEntry[] = []
    const routineExercises: RoutineExercise[] = []
    // 완료(✓)한 세트만 기록한다. 체크 안 한 세트는 저장하지 않는다(사용자 결정).
    const incomplete: { name: string; count: number }[] = []
    for (const e of work) {
      const completed = e.sets.filter((s): s is SetRecord => s != null)
      const missing = e.sets.length - completed.length
      if (missing > 0) incomplete.push({ name: exName(exById[e.exerciseId]?.name ?? t('history.exercise.fallback')), count: missing })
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
    // 1분 체험: 아무것도 저장하지 않고, 실제라면 오를 그릿만 메모리에서 계산해 체험 완료 화면으로.
    if (trial) {
      if (entries.length === 0) { navigate('/'); return }
      const now = new Date()
      const real = await listAllSessions()
      const after: Session[] = [...real, { routineId: TRIAL_ROUTINE_ID, date: now.toISOString(), entries, note: '', origin: 'workout' }]
      setFinished({
        title: routineName, ...summarize(entries),
        durationSec: startedAt != null ? Math.round((Date.now() - startedAt) / 1000) : undefined,
        gritGain: gritGainForSave(real, after, now), gritScore: gritToday(after, now),
      })
      return
    }
    if (entries.length === 0) {
      if (!(await appConfirm(t('workout.finish.emptyTitle'), { message: t('workout.finish.emptyMsg'), confirmText: t('workout.finish.emptyCta') }))) return
      endedRef.current = true; timer.skip(); stopRestAlerts(); clearActiveWorkout(); navigate('/'); return
    }
    // 체크 안 한 세트가 있으면 어디에 몇 개인지 알려주고 한 번 더 확인한다.
    if (incomplete.length > 0) {
      const total = incomplete.reduce((a, b) => a + b.count, 0)
      const detail = incomplete.map((i) => t('workout.finish.detailItem', { name: i.name, count: i.count })).join(', ')
      if (!(await appConfirm(tn('workout.finish.incompleteTitle', total), { message: `${detail}\n${t('workout.finish.incompleteMsg')}`, confirmText: t('workout.finish.saveAndExit') }))) return
    }
    // 끝내기를 못 누르고 나갔다가 몇 시간~며칠 뒤 이어서 끝내면, 운동한 날은 마지막 ✓ 시각이다
    // (끝낸 날로 저장하면 그날 운동이 쉰 날이 되고 운동 시간이 수십 시간이 된다 — 페르소나 시뮬 11/22).
    const now = new Date()
    const stale = lastDoneAt != null && now.getTime() - lastDoneAt > STALE_FINISH_MS
    const doneAt = stale ? new Date(lastDoneAt) : now
    // 루틴 없이 한 운동은 그 날짜 이름의 루틴으로 저장하고 세션을 연결 → 다음에 가져와서 이어할 수 있다
    let sessionRoutineId = routineId
    if (routineId === FREE_ROUTINE_ID) {
      const existing = await listRoutines()
      const names = new Set(existing.map((r) => r.name))
      const base = dateRoutineName(doneAt)
      let name = base
      for (let n = 2; names.has(name); n++) name = `${base} (${n})`
      sessionRoutineId = await saveRoutine({ name, order: existing.length, exercises: routineExercises })
    }
    const durationSec = startedAt != null ? Math.max(0, Math.round((doneAt.getTime() - startedAt) / 1000)) : undefined
    // 그릿은 저장된 기록에서 파생 계산한다(수동 값 없음). 저장 직전/후 세션으로 상승분을 구한다.
    const beforeSessions = await listAllSessions()
    // 세션 날짜도 같은 now로: 자정 직전에 읽기(await) 사이에서 날짜가 넘어가면
    // 오늘 총점 리플레이가 세션 날짜에 못 미쳐 gain이 잘못 잡히는 창을 없앤다.
    await addSession({ routineId: sessionRoutineId, date: doneAt.toISOString(), entries, note: note.trim(), durationSec, origin: 'workout' })
    // 운동이 끝났으니 휴식도 끝: 타이머를 멈추고 남은 휴식 알림·팝업·Live Activity를 끈다(완료 화면에서 휴식 끝 알림이 오지 않게)
    endedRef.current = true
    timer.skip()
    stopRestAlerts()
    clearActiveWorkout()
    void runAutoBackup() // 자동 백업 (fire-and-forget — 종료 연출을 기다리게 하지 않음)
    // 완료한(건너뛰지 않은) 세트 수와 총 볼륨(무게×횟수)을 요약해 완료 화면으로.
    const { doneSets, totalVolume } = summarize(entries)
    const afterSessions = await listAllSessions()
    const gritScore = gritToday(afterSessions, now)
    const gritGain = gritGainForSave(beforeSessions, afterSessions, now)
    // 저장된 루틴으로 한 운동이고, 루틴에 없던 운동을 오늘 했으면 종료 후 한 번 묻는다(자유 운동·체험 제외)
    let addAsk: FinishedSummary['addAsk']
    if (routineId != null && routineId !== FREE_ROUTINE_ID && routineId !== getDemoRoutineId()) {
      const r = await getRoutine(routineId)
      if (r) {
        const items = routineExercises.filter((e) => !r.exercises.some((x) => x.exerciseId === e.exerciseId)).flatMap((e): RoutineAddItem[] => {
          const ex = exById[e.exerciseId]
          if (!ex) return []
          // 오늘 한 세트 중 가장 무거운 세트를 목표로(다음에 루틴으로 시작할 때 그대로 이어지게)
          const done = entries.find((x) => x.exerciseId === e.exerciseId)?.sets.filter((x) => x.status !== 'skipped') ?? []
          const top = done.reduce<SetRecord | null>((a, b) => (!a || b.weight > a.weight ? b : a), null)
          return [{ exercise: { exerciseId: e.exerciseId, targetWeight: top?.weight ?? e.targetWeight, targetReps: top?.reps ?? e.targetReps, targetSets: e.targetSets, restSeconds: e.restSeconds ?? 90 }, name: ex.name, muscle: ex.muscle, bodyweight: ex.equipment === 'bodyweight' }]
        })
        if (items.length) addAsk = { routineId, routineName: r.name, items }
      }
    }
    setFinished({ title: routineName || t('workout.finishTitleFallback'), doneSets, totalVolume, durationSec, gritGain, gritScore, addAsk })
  }

  // 뒤로/나가기는 진행상태를 지우지 않는다. 홈으로만 이동(나중에 이어하기).
  function leave() {
    navigate('/')
  }

  if (!ready) return <p className="muted">{t('workout.loading')}</p>

  if (finished) {
    // 완료 화면(캔버스 fin)이 그릿 상승 연출을 겸한다: 저장 전 점수 → 지금 점수 카운트업 + "+N GRIT" 칩.
    return (
      <>
      {finished.addAsk && (
        <RoutineAddAsk routineName={finished.addAsk.routineName} items={finished.addAsk.items}
          onSkip={() => setFinished((f) => (f ? { ...f, addAsk: undefined } : f))}
          onAdd={async (picked) => {
            const ask = finished.addAsk!
            const r = await getRoutine(ask.routineId)
            if (r) await saveRoutine({ ...r, exercises: [...r.exercises, ...picked.filter((p) => !r.exercises.some((x) => x.exerciseId === p.exerciseId))] })
            setFinished((f) => (f ? { ...f, addAsk: undefined } : f))
          }} />
      )}
      <FinishCard
        title={finished.title}
        doneSets={finished.doneSets}
        totalVolume={finished.totalVolume}
        durationSec={finished.durationSec}
        gritGain={finished.gritGain}
        gritScore={finished.gritScore}
        onHome={() => navigate('/')}
        onHistory={trial ? undefined : () => navigate('/history')}
        trial={trial}
      />
      </>
    )
  }

  // AI 연동 시작 추천: 기본 추천을 바로 보여 주고 AI는 뒤에서(목업 04). 적용 전 동의·계정을 다시 확인한다.
  // 시트에서 직접 추가한 운동은 루틴 뒤에 붙인다(이미 담긴 운동은 건너뜀)
  // 시트 뒤에 운동 화면 윤곽을 깐다(목업 04: 시트는 운동 화면 위에 뜬다 — 빈 회색 화면이 아니라)
  const behind = (name: string) => (
    <div aria-hidden="true" style={{ pointerEvents: 'none' }}>
      <div className="topbar" style={{ marginBottom: 14 }}>
        <span className="backbtn">‹</span>
        <h1 style={{ margin: 0, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</h1>
        <span className="hchip" style={{ background: 'var(--ink)', color: '#fff' }}>{t('workout.finishButton')}</span>
      </div>
      {[110, 200, 64].map((h, i) => <div key={i} className="hw-skel" style={{ height: h, marginBottom: 12, animation: 'none' }} />)}
    </div>
  )
  const withAdded = (entries: WorkEntry[], added: Exercise[]) => [...entries, ...added.filter((ex) => !entries.some((e) => e.exerciseId === ex.id)).map(entryFor)]
  if (trainer) return <>{behind(trainer.built.name)}<StartSuggestSheet rows={trainer.rows} context={trainer.context} exerciseName={(id) => trainer.context.catalog.find((e) => e.id === id)?.name ?? t('history.exercise.fallback')}
    catalog={catalog} onCreateExercise={makeExercise}
    onApply={async ({ engine, ai, aiSelected, added }: SheetResult) => {
      let entries = applyEngine(trainer.built.entries, engine)
      if (aiSelected.size) { await authorizeTrainerApply(ai); entries = applyTrainerChanges(entries, ai, aiSelected) }
      commitStart({ ...trainer.built, entries: withAdded(entries, added) }, trainer.bodyEnabled); setTrainer(null)
      if (goalSettings && Object.keys(engine).length) persistSettings(onRecAccept(goalSettings))
    }}
    onKeep={(added) => {
      commitStart({ ...trainer.built, entries: withAdded(trainer.built.entries, added) }, trainer.bodyEnabled); setTrainer(null)
      if (goalSettings && trainer.rows.length) { const { next, ask } = onRecDecline(goalSettings); persistSettings(next); if (ask) setAskDisableRec(true) }
    }}
    onNothing={() => { commitStart(trainer.built, trainer.bodyEnabled); setTrainer(null) }} /></>

  if (pending) {
    return (
      <>
      {behind(pending.built.name)}
      <StartSuggestModal
        rows={pending.rows}
        routineName={pending.built.name}
        onAccept={applyPending}
        onKeep={keepOriginal}
      />
      </>
    )
  }

  const totalSets = work.reduce((a, e) => a + e.sets.length, 0)
  const doneSets = work.reduce((a, e) => a + e.sets.filter((s) => s != null).length, 0)

  // ── 빈 화면: 루틴 선택(프레임 2) ──────────────────────────
  if (work.length === 0) {
    // 기본 선택 = 다음 차례 루틴. 사용자가 다른 루틴을 누르면 그쪽으로 바뀐다.
    const turnId = nextRoutine(routines, allSessions)?.id
    const selId = pickId != null && routines.some((r) => r.id === pickId) ? pickId : turnId
    return (
      <div>
        <div className="topbar" style={{ marginBottom: 6 }}>
          <button className="backbtn" aria-label={t('common.back')} onClick={() => navigate('/')}>‹</button>
          <h1 style={{ margin: 0 }}>{t('workout.start.title')}</h1>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '0 0 18px' }}>
          {routines.length > 0 ? t('workout.start.subWithRoutines') : t('workout.start.subNoRoutines')}
        </p>

        {routines.length > 0 && (
          <>
            <p className="section-title">{t('workout.start.myRoutines')}</p>
            <div role="radiogroup" aria-label={t('workout.start.myRoutines')} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
              {routines.map((r) => {
                const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
                const on = r.id === selId
                return (
                  <button type="button" role="radio" aria-checked={on} className="card block" key={r.id}
                    style={{ textAlign: 'left', marginBottom: 0, padding: '14px 16px', ...(on ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1.5px var(--accent)' } : {}) }} onClick={() => setPickId(r.id!)}>
                    <span className="between" style={{ gap: 12 }}>
                      <span style={{ minWidth: 0 }}>
                        <span className="rr-name" style={{ display: 'block' }}>{r.name}</span>
                        <span className="rr-sub" style={{ display: 'block' }}>{tn('workout.start.exerciseCount', r.exercises.length)} · {tn('unit.setsN', sets)}</span>
                      </span>
                      <span className="row" style={{ gap: 8, flex: '0 0 auto' }}>
                        {r.id === turnId && <span className="badge">{t('workout.start.todayTurn')}</span>}
                        <span aria-hidden style={{ width: 24, height: 24, borderRadius: 999, border: `2px solid ${on ? 'var(--accent)' : 'var(--faint)'}`, background: on ? 'var(--accent)' : 'transparent', color: '#fff', fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on ? '✓' : ''}</span>
                      </span>
                    </span>
                    {/* 고른 루틴은 시작 전에 무엇을 하는지 한 번 확인할 수 있게 운동 목록을 펼친다. */}
                    {on && (
                      <span style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                        {r.exercises.map((re, i) => {
                          const ex = exById[re.exerciseId]
                          return (
                            <span key={i} className="between" style={{ gap: 10, fontSize: 14 }}>
                              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{ex ? exName(ex.name) : t('history.exercise.fallback')}</span>
                              <span className="small-muted" style={{ whiteSpace: 'nowrap', flex: '0 0 auto' }}>{tn('unit.setsN', re.targetSets)} · {setValueText(ex?.equipment !== 'bodyweight', { weight: re.targetWeight, reps: re.targetReps })}</span>
                            </span>
                          )
                        })}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <button type="button" className="primary block" disabled={selId == null} style={{ minHeight: 54, fontSize: 16, fontWeight: 800, marginBottom: 22 }}
              onClick={() => { if (selId != null) void importRoutine(selId, Date.now()) }}>
              {t('workout.start.go')}
            </button>
          </>
        )}

        {routines.length > 0 && (
          <div style={{ position: 'relative', textAlign: 'center', marginBottom: 18 }}>
            <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, background: 'var(--border)' }} />
            <span className="small-muted" style={{ position: 'relative', background: 'var(--bg)', padding: '0 12px' }}>{t('common.or')}</span>
          </div>
        )}
        {pickerFor !== 'add' && recentExercises.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <p className="section-title">{t('workout.start.recent')}</p>
            <div className="chips">
              {recentExercises.map((ex) => (
                <button key={ex.id} type="button" className="chip" onClick={() => quickAdd(ex)}>{t('workout.start.quickAdd', { name: exName(ex.name) })}</button>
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
            <span className="title-lg" style={{ display: 'block' }}>{t('workout.start.noRoutine')}</span>
            <span className="small-muted" style={{ display: 'block', marginTop: 6, fontWeight: 500, whiteSpace: 'normal', wordBreak: 'keep-all', lineHeight: 1.5 }}>
              {t('workout.start.noRoutineDesc')}
            </span>
          </button>
        )}
        {routines.length === 0 && pickerFor !== 'add' && (
          <button className="ghost block" style={{ marginTop: 12, color: 'var(--accent)', fontWeight: 700 }} onClick={() => navigate('/routine/new', { state: { from: '/workout' } })}>
            {t('workout.start.createRoutineFirst')}
          </button>
        )}
      </div>
    )
  }

  // ── 진행 화면(캔버스 WorkoutScreen): 상단 시간·볼륨·진행 + 운동 탭 카드 + 이 운동 세트 ─────
  const isFree = routineId === FREE_ROUTINE_ID
  const isRoutine = !isFree

  // 포커스(현재 탭) 운동. 자동 점프 없이 curIdx에만 따른다.
  const focusIdx = Math.min(curIdx, work.length - 1)
  const focusEx = work[focusIdx]
  const fx = exById[focusEx.exerciseId]
  const fWeighted = fx?.equipment !== 'bodyweight'
  const fName = fx ? exName(fx.name) : `(${t('history.exercise.fallback')})`
  const nameOf = (e: WorkEntry) => { const x = exById[e.exerciseId]; return x ? exName(x.name) : t('history.exercise.fallback') }
  const weightedOf = (e: WorkEntry) => exById[e.exerciseId]?.equipment !== 'bodyweight'

  // 탭 순서: 고른 운동을 맨 앞, 그다음 아직 안 끝난 운동, 완료한 운동은 맨 오른쪽으로 모은다.
  const tabDone = (e: WorkEntry) => e.sets.length > 0 && e.sets.every((s) => s != null)
  const restTabs = work.map((_, i) => i).filter((i) => i !== focusIdx)
  const tabOrder = [focusIdx, ...restTabs.filter((i) => !tabDone(work[i])), ...restTabs.filter((i) => tabDone(work[i]))]
  // 선택(입력 중) 세트: 명시 선택이 있으면 그것, 없으면 첫 미완료 세트(자동).
  const autoSel = focusEx.sets.findIndex((s) => s == null)
  const effSel = (selIdx != null && focusEx.sets[selIdx] == null) ? selIdx : (autoSel >= 0 ? autoSel : null)
  const setIdxs = focusEx.sets.map((_, i) => i)
  // 순서: 이번 세트(선택) 맨 위 → 남은 세트 → 끝낸 세트. 탭하면 맨 위로 올라오고 완료하면 아래로 내려간다(FLIP).
  const setOrder = [
    ...setIdxs.filter((i) => i === effSel),
    ...setIdxs.filter((i) => i !== effSel && focusEx.sets[i] == null),
    ...setIdxs.filter((i) => focusEx.sets[i] != null),
  ]

  // 상단 숫자: 조립 중엔 0부터 올라간다.
  const volumeKg = work.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s && s.status !== 'skipped' ? setVolume(s) : 0), 0), 0)
  const clock = formatElapsed(Math.floor(elapsed * asm.p))
  const volumeText = Math.round(kgToDisplay(volumeKg) * asm.p).toLocaleString()

  // 개인 최고: 지난 기록 최고(hist)를 처음 넘은 세트에 '최고' 태그. 넘을수록 기준(curBest)이 올라간다.
  const hist = fWeighted ? (bestByExercise[focusEx.exerciseId] ?? 0) : 0
  const prSis = new Set<number>()
  let curBest = hist
  if (hist > 0) focusEx.sets.forEach((s, i) => { if (s && s.status !== 'skipped' && s.weight > curBest) { prSis.add(i); curBest = s.weight } })

  // '지난번' 칩: 지난 기록의 같은 번째 세트(없으면 그날 가장 무거운 세트). 기록이 없으면 첫 도전.
  const lastSets = lastByExercise[focusEx.exerciseId]
  const sameSet = effSel != null ? lastSets?.[effSel] : undefined
  const lastPick = sameSet && sameSet.status !== 'skipped' ? sameSet : topSet(lastSets)
  const lastChip = lastPick ? t('rdw.lastChip', { v: setValueText(fWeighted, lastPick) }) : t('workout.firstTry')

  // 다음에 할 세트(휴식 바·휴식 끝 배너): 지금 운동의 이번 세트 → 없으면 남은 운동의 첫 세트.
  const nextIdx = work.findIndex((e, i) => i !== focusIdx && e.sets.some((s) => s == null))
  const nextText = (() => {
    if (effSel != null) return t('rdw.rest.next', { v: `${fName} · ${setValueText(fWeighted, draftAt(focusEx, effSel))}` })
    if (nextIdx >= 0) {
      const e = work[nextIdx]
      return t('rdw.rest.next', { v: `${nameOf(e)} · ${setValueText(weightedOf(e), draftAt(e, e.sets.findIndex((s) => s == null)))}` })
    }
    return t('rdw.rest.lastSet')
  })()

  // ⋯ 시트 대상(세트)
  const setMenuParts = setMenu ? setMenu.split(':').map(Number) : null
  const setMenuEntry = setMenuParts ? work[setMenuParts[0]] : null
  const setMenuRecord = setMenuEntry && setMenuParts ? setMenuEntry.sets[setMenuParts[1]] : null
  const setMenuDone = setMenuRecord != null
  const setMenuDraft = setMenuEntry && setMenuParts ? draftAt(setMenuEntry, setMenuParts[1]) : null
  const setMenuIsDrop = !!setMenuDraft?.drops && setMenuDraft.drops.length > 0
  const setMenuWeighted = setMenuEntry ? exById[setMenuEntry.exerciseId]?.equipment !== 'bodyweight' : false
  // 운동 추가('add')·교체(포커스 운동)는 오버레이 픽커로 띄운다. 세트를 완료했어도 바꿀 수 있다.
  const pickerOpen = pickerFor === 'add' || pickerFor === focusIdx

  // 운동 탭 전환: 고른 운동을 맨 앞으로(가로 FLIP), 이름 줄은 방향에 맞게 밀려 들어온다.
  // 선택은 비워 새 운동의 첫 미완료로 자동.
  function switchTab(i: number) {
    if (i === focusIdx) return
    setExMenu(null); setSetMenu(null)
    setSelIdx(null); setEditIdx(null)
    setExAnim((a) => ({ n: a.n + 1, dir: i > focusIdx ? 'r' : 'l' }))
    setPr(null); setDoneMsg(null)
    setCurIdx(i)
    if (tabsRef.current) { noteTabScroll(tabsRef.current.scrollLeft); tabsRef.current.scrollLeft = 0 }
  }

  const setMenuKey = (si: number) => `${focusIdx}:${si}`
  const menuBtn = (si: number, cls: string) => (
    <button type="button" className={`${cls} m-press`} aria-label={t('set.menuAria')}
      onClick={(e) => { e.stopPropagation(); setSetMenu(setMenu === setMenuKey(si) ? null : setMenuKey(si)) }}>⋯</button>
  )
  const weightAmount = `${stepInDisplay(2.5)}${unitLabel()}`
  const repsAmount = tn('unit.repsN', 1)

  // 세트 한 칸: 이번 세트(파란 카드·입력·완료) / 제자리 수정 / 끝낸 세트(초록·되돌리기·⋯) / 남은 세트(탭해서 시작).
  function renderSetRow(si: number): { kind: string; node: ReactNode } {
    const set = focusEx.sets[si]
    const d = draftAt(focusEx, si)

    // 완료 기록 제자리 수정(무게·횟수만, 점선 + 검은 버튼). 올라가지 않는다.
    if (set != null && editIdx === si) {
      return {
        kind: 'edit',
        node: (
          <div className="rdw-edit">
            <div className="rdw-edit-h">
              <span className="rdw-check" aria-hidden><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
              <span className="ell">{t('set.editRecordLabel')}</span>
            </div>
            {fWeighted && (
              <ValueRow light label={t('set.weightWord')} value={kgToDisplay(set.weight)} step={stepInDisplay(2.5)} decimal unit={unitLabel()}
                ariaLabel={t('set.aria.editWeight')} amount={weightAmount} onChange={(n) => editCompletedSet(focusIdx, si, displayToKg(n), set.reps)} />
            )}
            <ValueRow light label={t('set.repsWord')} value={set.reps} step={1} unit={t('unit.reps')}
              ariaLabel={t('set.aria.editReps')} amount={repsAmount} onChange={(n) => editCompletedSet(focusIdx, si, fWeighted ? set.weight : 0, n)} />
            <button type="button" className="rdw-edit-done m-press nw" onClick={() => setEditIdx(null)}>{t('set.editDone')}</button>
          </div>
        ),
      }
    }

    // 이번 세트 — 파란 카드: 무게·횟수 한 줄씩(−/큰 숫자/+) + 완료.
    if (set == null && effSel === si) {
      const isDrop = !!d.drops && d.drops.length > 0
      const tg = focusEx.setTargets?.[si] ?? { weight: focusEx.targetWeight, reps: focusEx.targetReps }
      const willPr = hist > 0 && (isDrop ? d.drops![0].weight : d.weight) > curBest
      return {
        kind: 'sel',
        node: (
          <ActiveSetCard tag={isDrop ? t('set.dropSetTag') : undefined} target={isRoutine ? t('rdw.target', { v: setValueText(fWeighted, tg) }) : undefined}
            menu={menuBtn(si, 'rdw-act-menu')} willPr={willPr} onComplete={(at) => completeSet(focusIdx, si, at)}>
            {isDrop ? (
              <DropEditor drops={d.drops!} addLabel={t('set.addDropStage')}
                onChange={(di, w, r) => updateDrop(focusIdx, si, di, w, r)} onAdd={() => addDrop(focusIdx, si)} onRemove={(di) => removeDrop(focusIdx, si, di)} />
            ) : (
              <>
                {fWeighted
                  ? <ValueRow label={t('set.weightWord')} value={kgToDisplay(d.weight)} step={stepInDisplay(2.5)} decimal unit={unitLabel()} tour="set-weight"
                      ariaLabel={t('set.weightWord')} amount={weightAmount} onChange={(n) => updateDraft(focusIdx, si, displayToKg(n), d.reps)} />
                  : <StaticValueRow label={t('set.weightWord')} text={t('common.bodyweight')} />}
                <ValueRow label={t('set.repsWord')} value={d.reps} step={1} unit={t('unit.reps')}
                  ariaLabel={t('set.repsWord')} amount={repsAmount} onChange={(n) => updateDraft(focusIdx, si, fWeighted ? d.weight : 0, n)} />
              </>
            )}
          </ActiveSetCard>
        ),
      }
    }

    // 끝낸 세트 — 초록 줄 + 되돌리기 + ⋯. 방금 끝낸 줄은 체크가 그려지고 +볼륨이 떠오른다.
    if (set != null) {
      const vol = setVolume(set)
      return {
        kind: 'done',
        node: (
          <DoneSetRow value={setValueText(fWeighted, { weight: set.weight, reps: set.reps, drops: set.drops })} drop={!!set.drops && set.drops.length > 0}
            pr={prSis.has(si)} fresh={fresh?.k === `${focusIdx}:${si}`}
            floatText={vol > 0 ? `+${Math.round(kgToDisplay(vol)).toLocaleString()}${unitLabel()}` : undefined}
            onUndo={() => uncompleteSet(focusIdx, si)} menu={menuBtn(si, 'rdw-rowmenu')} />
        ),
      }
    }

    // 남은 세트 — 탭하면 이번 세트가 되어 맨 위로.
    return {
      kind: 'idle',
      node: <PendingSetRow text={setValueText(fWeighted, d)} drop={!!d.drops && d.drops.length > 0} onSelect={() => selectSet(si)} menu={menuBtn(si, 'rdw-rowmenu')} />,
    }
  }

  // 지금 띄울 체험 안내 묶음(조립이 끝난 뒤, 하나씩 순서대로).
  const seenTrial = (g: TrialGroup) => trialSeen.includes(g)
  let trialCoach: TrialGroup | null = null
  if (trial && !asm.on) {
    if (!seenTrial('intro')) trialCoach = 'intro'
    else if (!seenTrial('rest') && timer.running) trialCoach = 'rest'
    else if (!seenTrial('tabs') && doneSets >= 2) trialCoach = 'tabs'
    else if (!seenTrial('finish') && doneSets === totalSets) trialCoach = 'finish'
  }

  const tabItems = tabOrder.map((i) => {
    const e = work[i]
    const on = i === focusIdx
    return {
      key: i, name: nameOf(e), on, fin: tabDone(e),
      done: e.sets.filter((s) => s != null).length, total: e.sets.length,
      segs: e.sets.map((s, si) => (s != null ? 'done' as const : on && si === effSel ? 'act' as const : '' as const)),
    }
  })

  return (
    <div className="rdw" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      maxWidth: 480, margin: '0 auto', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', minHeight: 0,
      background: 'var(--bg)', zIndex: 5,
    }}>
      {burst && (
        <div key={burst.id} className="set-burst" data-testid="set-burst" aria-hidden style={{ left: burst.x, top: burst.y }}>
          {BURST.map((p, i) => <i key={i} style={{ '--dx': p.dx, '--dy': p.dy, '--c': p.c, width: p.s, height: p.s, marginLeft: -p.s / 2, marginTop: -p.s / 2, animationDelay: `${(i % 4) * 25}ms` } as CSSProperties} />)}
        </div>
      )}
      {bodyPrompt && (
        <BodyCompPrompt fields={bodyLog.fields} onSave={(m) => void saveBody(m)} onSkip={() => setBodyPrompt(false)} />
      )}
      {askDisableRec && goalSettings && (
        <div className="sheet-backdrop">
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 6 }}>{t('workout.disableRec.title')}</div>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: '.84rem', lineHeight: 1.55 }}>
              {t('workout.disableRec.desc')}
            </p>
            <button className="primary block" onClick={() => { persistSettings({ ...goalSettings, suggestWeight: false }); setAskDisableRec(false) }}>
              {t('workout.disableRec.yes')}
            </button>
            <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }}
              onClick={() => { persistSettings({ ...goalSettings, recNeverAskDisable: true }); setAskDisableRec(false) }}>
              {t('workout.disableRec.no')}
            </button>
          </div>
        </div>
      )}

      {/* 고정 상단: 뒤로·제목·끝내기 + 시간·볼륨·남은 세트·진행 고리 / 운동 탭 카드. 가운데만 스크롤. */}
      <WorkoutTop title={routineName || t('workout.freeTitle')} sub={trial ? tn('rdw.trial.sub', work.length) : tn('rdw.sub', work.length)}
        backLabel={trial ? t('rdw.trial.backAria') : t('rdw.backAria')} onBack={leave}
        menu={<button type="button" className="rdw-icon m-press" aria-label={t('workout.noteSheet.menuAria')} onClick={() => setNoteSheet(true)}>⋯</button>}
        onFinish={() => void finish()} finishTour="finish"
        clock={clock} volume={volumeText} volumeUnit={unitLabel()}
        left={totalSets - doneSets} done={doneSets} total={totalSets} asm={asm.on} />
      {/* 체험에선 운동 추가·교체·빼기를 숨긴다(새 운동 만들기가 DB에 쓰므로 체험 범위 밖). */}
      <ExerciseTabs rowRef={tabsRef} items={tabItems} onPick={switchTab} onAdd={trial ? undefined : openPicker} addDisabled={catalog.length === 0} asm={asm.on} />

      {/* 스크롤 가운데: 이 운동 이름·칩 → 배너 → 세트(이번 → 남은 → 끝낸) → 세트 추가 */}
      <div className="rdw-body" style={{ overflowY: 'auto' }}>
        {!trial && <RestPermissionBanner />}
        <ExerciseHead key={`h${exAnim.n}`} name={fName} anim={exAnim.n === 0 ? '' : exAnim.dir} asm={asm.on}
          menu={trial ? undefined : <button type="button" className="rdw-exmenu m-press" aria-label={t('workout.exerciseMenu')} onClick={() => setExMenu(exMenu === focusIdx ? null : focusIdx)}>⋯</button>}
          chips={(
            <>
              <span className="rdw-chip num nw">{lastChip}</span>
              {curBest > 0 && <span className="rdw-chip best num nw">{t('rdw.bestChip', { v: fmtWeight(curBest) })}</span>}
              {fx && !trial && <button type="button" className="rdw-chip m-press nw" onClick={() => setPickerFor(pickerFor === focusIdx ? null : focusIdx)}>{t('workout.swap')}</button>}
            </>
          )} />

        {cardNotes[focusEx.exerciseId] && (
          <div className="rdw-note">
            <span>{cardNotes[focusEx.exerciseId]}</span>
            <button type="button" aria-label={t('workout.dismissNote')}
              onClick={() => setCardNotes((n) => { const { [focusEx.exerciseId]: _, ...rest } = n; return rest })}>✕</button>
          </div>
        )}

        <ExerciseMemo value={focusEx.note ?? ''} onChange={(v) => setEntryNote(focusIdx, v)} />

        {pr && pr.ei === focusIdx && <PrBanner key={pr.id} detail={pr.detail} />}
        {doneMsg === focusIdx && tabDone(focusEx) && nextIdx >= 0 && (
          <ExerciseDoneBanner name={fName} nextName={nameOf(work[nextIdx])} onNext={() => switchTab(nextIdx)} />
        )}

        <div ref={setListRef} className="rdw-sets">
          {setOrder.map((si, k) => {
            const r = renderSetRow(si)
            const key = `${focusIdx}:${si}`
            return <SetSlot key={key} k={key} kind={r.kind} asmIdx={asm.on ? k : null}>{r.node}</SetSlot>
          })}
        </div>
        <AddSetButton onClick={() => addSet(focusIdx)} asmCount={asm.on ? setOrder.length : null} />
      </div>

      {/* 세트 사이 휴식: 매 세트 완료마다 시작(completeSet) — 아래 떠 있는 바. 저절로 끝나면 3.5초 "휴식 끝!" */}
      {timer.running && (
        <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total} lastDone={lastDone ?? undefined} next={nextText}
          onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
      )}
      {!timer.running && restOver && <RestOverBanner key={restOver.id} next={nextText} onStart={() => setRestOver(null)} />}

      {trialCoach && <TrialCoach key={trialCoach} group={trialCoach} onDone={trialDone[trialCoach]} />}

      {/* 운동 추가/바꾸기 픽커(오버레이) */}
      {pickerOpen && (
        <ExercisePicker title={pickerFor === 'add' ? t('picker.title') : t('workout.swapExerciseTitle')} catalog={catalog} excludeIds={pickerExclude}
          onPick={onPickExercise} onClose={() => setPickerFor(null)} onCreate={pickerFor === 'add' ? createAndAdd : undefined} />
      )}

      {/* 헤더 ⋯ → 오늘 전체 메모 시트 */}
      {noteSheet && (
        <div className="sheet-backdrop" onClick={() => setNoteSheet(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 10 }}>{t('workout.noteSheet.title')}</div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('workout.noteSheet.placeholder')}
              aria-label={t('workout.noteSheet.aria')}
              style={{ width: '100%', minHeight: 90, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }}
            />
            {isFree && (
              <p className="small-muted" style={{ marginTop: 10 }}>
                {t('workout.noteSheet.autoSaveHint', { name: dateRoutineName(new Date()) })}
              </p>
            )}
            <button className="dark block" style={{ marginTop: 12 }} onClick={() => setNoteSheet(false)}>{t('common.close')}</button>
          </div>
        </div>
      )}

      {/* 운동 ⋯ 액션 시트 */}
      {exMenu != null && work[exMenu] && (
        <div className="sheet-backdrop" onClick={() => setExMenu(null)} style={{ alignItems: 'flex-end' }}>
          <div onClick={(ev) => ev.stopPropagation()} style={{ width: '100%', maxWidth: 480, padding: 14, boxSizing: 'border-box' }}>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden', marginBottom: 9 }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 12, fontWeight: 700, color: 'var(--slate-400)' }}>{exName(exById[work[exMenu].exerciseId]?.name ?? t('history.exercise.fallback'))}</div>
              <button style={{ ...sheetItem, borderBottom: '1px solid var(--border)', color: 'var(--accent)' }} onClick={() => { const i = exMenu; setExMenu(null); setPickerFor(i) }}>{t('workout.replaceExercise')}</button>
              <button style={{ ...sheetItem, color: '#dc2626' }} onClick={() => { const i = exMenu; setExMenu(null); void removeExercise(i) }}>{t('workout.removeExerciseMenu')}</button>
            </div>
            <button style={{ ...sheetItem, background: '#fff', borderRadius: 16, textAlign: 'center' }} onClick={() => setExMenu(null)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}

      {/* 세트 ⋯ 액션 시트 */}
      {setMenuParts && setMenuEntry && (
        <div className="sheet-backdrop" onClick={() => setSetMenu(null)} style={{ alignItems: 'flex-end' }}>
          <div onClick={(ev) => ev.stopPropagation()} style={{ width: '100%', maxWidth: 480, padding: 14, boxSizing: 'border-box' }}>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden', marginBottom: 9 }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 12, fontWeight: 700, color: 'var(--slate-400)' }}>
                {setMenuRecord != null
                  ? setValueText(setMenuWeighted, { weight: setMenuRecord.weight, reps: setMenuRecord.reps, drops: setMenuRecord.drops })
                  : setMenuDraft ? setValueText(setMenuWeighted, setMenuDraft) : t('set.fallback')}
              </div>
              {setMenuDone ? (
                <button style={{ ...sheetItem, color: 'var(--accent)', borderBottom: '1px solid var(--border)' }}
                  onClick={() => { const si = setMenuParts[1]; setSetMenu(null); setEditIdx(si) }}>{t('set.edit')}</button>
              ) : setMenuWeighted && (setMenuIsDrop
                ? <button style={{ ...sheetItem, color: '#7c3aed', borderBottom: '1px solid var(--border)' }} onClick={() => convertToNormalSet(setMenuParts[0], setMenuParts[1])}>{t('set.toNormal')}</button>
                : <button style={{ ...sheetItem, color: '#7c3aed', borderBottom: '1px solid var(--border)' }} onClick={() => convertToDropSet(setMenuParts[0], setMenuParts[1])}>{t('set.toDrop')}</button>)}
              {setMenuEntry.sets.length > 1 && (
                <button style={{ ...sheetItem, color: '#dc2626' }} onClick={() => { const [ei, si] = setMenuParts; setSetMenu(null); removeSet(ei, si) }}>{t('set.delete')}</button>
              )}
            </div>
            <button style={{ ...sheetItem, background: '#fff', borderRadius: 16, textAlign: 'center' }} onClick={() => setSetMenu(null)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
