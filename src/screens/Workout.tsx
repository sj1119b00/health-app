import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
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
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel, stepInDisplay } from '../lib/weight'
import { useRestTimer } from '../hooks/useRestTimer'
import { useElapsed } from '../hooks/useElapsed'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'
import { requestNotifyPermission, notifyRestDone, clearRestNotification } from '../lib/notify'
import { useRestEndNotification, restEndHaptic, clearDeliveredRestNotification } from '../lib/restTimerNative'
import { useRestOverlay } from '../lib/restOverlayNative'
import { useRestLiveActivity } from '../lib/restLiveActivityNative'
import NumberField from '../components/NumberField'
import Stepper from '../components/Stepper'
import ExerciseMemo from '../components/ExerciseMemo'
import ExercisePicker from '../components/ExercisePicker'
import FinishCard from '../components/FinishCard'
import GritCelebration from '../components/GritCelebration'
import RoutineAddAsk, { type RoutineAddItem } from '../components/RoutineAddAsk'
import { getDemoRoutineId } from '../lib/demo'
import RestTimerBar from '../components/RestTimerBar'
import RestPermissionBanner from '../components/RestPermissionBanner'
import { buildStartSuggestions, type StartSuggestionRow } from '../logic/startSuggestions'
import { onRecAccept, onRecDecline } from '../logic/recDecline'
import StartSuggestModal from '../components/StartSuggestModal'
import BodyCompPrompt, { type BodyCompInput } from '../components/BodyCompPrompt'
import { loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, type ActiveWorkEntry, type SetDraft } from '../lib/activeWorkout'
import { runAutoBackup } from '../lib/backupRun'

// 자유 운동: 루틴 없이 시작해서 그때그때 운동을 담아 기록한다. 루틴을 통째로 가져올 수도 있다.
type WorkEntry = ActiveWorkEntry

const DEFAULT_SETS = 3

// 하단 액션 시트(운동/세트 ⋯)의 한 줄 항목 공통 스타일
const sheetItem: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '15px 16px',
  background: 'transparent', border: 'none', fontSize: 15, fontWeight: 700,
  color: 'var(--ink)', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
}

// 세트 행 3상태(선택/완료/대기) 공통 스타일 조각들.
const statBase: CSSProperties = { width: 26, height: 26, borderRadius: 99, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 800 }
const statDone: CSSProperties = { ...statBase, background: 'var(--green)', color: '#fff' }
const statSel: CSSProperties = { ...statBase, background: 'var(--accent)', color: '#fff', fontSize: 11 }
const statIdle: CSSProperties = { ...statBase, background: '#fff', border: '2px solid var(--faint)' }
const rowMenuBtn: CSSProperties = { padding: '4px 9px', lineHeight: 1, fontWeight: 800, fontSize: 18, color: 'var(--muted)', flex: '0 0 auto', background: 'transparent', border: 'none', minHeight: 0, boxShadow: 'none' }
const capStyle: CSSProperties = { fontSize: 10, fontWeight: 700, color: 'var(--slate-400)', textAlign: 'center', marginBottom: 5 }
const inputBox: CSSProperties = { flex: 1, minWidth: 0, background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 13, padding: '8px 8px 9px' }
const editBox: CSSProperties = { flex: 1, minWidth: 0, background: '#fff', border: '1px solid var(--border)', borderRadius: 13, padding: '8px 8px 9px' }
const dropTag: CSSProperties = { fontSize: 9, fontWeight: 800, color: '#7c3aed', background: '#f3eeff', borderRadius: 6, padding: '2px 6px', flex: '0 0 auto' }
const dropAddBtn: CSSProperties = { width: '100%', minHeight: 0, padding: 8, borderRadius: 10, boxShadow: 'none', border: '1px dashed #e9defb', background: '#f3eeff', color: '#7c3aed', fontSize: 12, fontWeight: 700 }
const undoBtn: CSSProperties = { flex: '0 0 auto', width: 32, height: 32, borderRadius: 9, border: '1px solid var(--green-border)', background: '#fff', color: 'var(--green-600)', fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0, boxShadow: 'none' }
const valCell: CSSProperties = { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'var(--font-num)', fontSize: 15 }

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

// 세트 한 줄에 보일 "무게×횟수"(드롭이면 체인) 텍스트.
function setValueText(weighted: boolean, d: { weight: number; reps: number; drops?: { weight: number; reps: number }[] }): string {
  if (d.drops && d.drops.length > 0) {
    return d.drops.map((x) => `${weighted ? `${kgToDisplay(x.weight)}×` : ''}${x.reps}`).join(' → ')
  }
  return weighted ? `${fmtWeight(d.weight)} × ${tn('unit.repsN', d.reps)}` : `${t('common.bodyweight')} × ${tn('unit.repsN', d.reps)}`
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

// 세트 완료 미니 폭죽: 버튼 누른 자리에서 화면 고정으로 터지는 작은 조각 14개(방향·거리·색·크기)
const BURST = (() => {
  const colors = ['#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#a855f7', '#ef4444', '#eab308']
  return Array.from({ length: 14 }, (_, i) => {
    const a = (-Math.PI / 2) + ((i / 14) - 0.5) * Math.PI * 1.7 // 위쪽 부채꼴로 퍼짐
    const r = 34 + (i % 3) * 14
    return { dx: `${(Math.cos(a) * r).toFixed(0)}px`, dy: `${(Math.sin(a) * r).toFixed(0)}px`, c: colors[i % colors.length], s: 5 + (i % 3) * 2 }
  })
})()

export default function Workout() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [ready, setReady] = useState(false)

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
  // 그릿 상승 연출(전체 화면)을 이미 보여줬는지. 그 뒤에 완료 화면으로 진행.
  const [gritCelebrated, setGritCelebrated] = useState(false)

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
  // 헤더 ⋯ → 오늘 전체 메모 시트 열림 상태.
  const [noteSheet, setNoteSheet] = useState(false)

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
  // iOS: 같은 endsAt를 다이나믹 아일랜드·잠금화면 Live Activity로. 안드로이드/웹에선 no-op.
  useRestLiveActivity(timer.endsAt)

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
  useEffect(() => {
    if (!ready) return
    if (work.length === 0 && routineId === FREE_ROUTINE_ID) { clearActiveWorkout(); return }
    saveActiveWorkout({ routineId, routineName, work, restEndsAt: timer.endsAt, note, startedAt: startedAt ?? undefined })
  }, [ready, routineId, routineName, work, timer.endsAt, note, startedAt])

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
      setTrainer({ built, rows: sugg.rows, bodyEnabled: settings.bodyLogEnabled === true, context: { routine: { id: r.id, name: r.name }, entries: built.entries, catalog: Object.values(exMap).map(e => ({ id: e.id, name: exName(e.name), equipment: e.equipment })), localSuggestions: sugg.rows, recentSessions: [...sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map(s => ({ date: s.date, entries: s.entries.filter(e => r.exercises.some(re => re.exerciseId === e.exerciseId)).map(e => ({ exerciseId: e.exerciseId, sets: e.sets.filter(set => set.status !== 'skipped').slice(0, 20).map(set => ({ weight: set.weight, reps: set.reps, ...(set.drops ? { drops: set.drops.map(d => ({ weight: d.weight, reps: d.reps })) } : {}) })) })) })), suggestWeight: true } })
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

  // 세트 목록 이동 모션: 행 순서가 바뀔 때(탭→맨 위, 완료→맨 아래)만 한 번 부드럽게.
  // - 모양이 그대로인 행: 옛 자리→새 자리로 미끄러진다.
  // - 모양이 바뀐 행(대기 줄↔선택 카드↔완료 줄): 옛 자리에서 옛 크기로 출발해 새 자리까지 미끄러지며
  //   높이도 함께 새 크기로 보간된다(큰 카드가 갑자기 나타나거나 깜빡이지 않도록).
  //   높이가 변하는 동안 아래 행들은 레이아웃을 따라 움직이므로, 그 행들의 시작 오프셋은 높이 차만큼 보정한다.
  // 위치는 offsetTop(레이아웃 값, 진행 중 transform·스크롤 무시)으로 잰다 — getBoundingClientRect는
  // 진행 중인 이동의 중간 위치가 섞여 이중 모션을 만든다.
  const setListRef = useRef<HTMLDivElement>(null)
  const prevRows = useRef<Map<string, { top: number; height: number; kind: string }>>(new Map())
  const prevOrderKey = useRef('')
  useLayoutEffect(() => {
    const list = setListRef.current
    if (!list) return
    const rows = (Array.from(list.children) as HTMLElement[]).filter((el) => el.dataset.si != null)
    const orderKey = rows.map((el) => el.dataset.si).join(',')
    const orderChanged = prevOrderKey.current !== orderKey
    prevOrderKey.current = orderKey
    const next = new Map<string, { top: number; height: number; kind: string }>()
    const canAnimate = typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.animate === 'function'
    const DUR = 420, EASE = 'cubic-bezier(.22,1,.36,1)'
    // 1) 먼저 전부 측정(애니메이션을 시작하면 다음 행의 offsetTop이 시작 상태로 오염되므로 분리)
    const measured = rows.map((el) => {
      const key = el.dataset.si as string
      const cur = { top: el.offsetTop, height: el.offsetHeight, kind: el.dataset.kind ?? '' }
      next.set(key, cur)
      return { el, cur, prev: prevRows.current.get(key) }
    })
    // 2) 그다음 시작
    let acc = 0 // 이 행보다 위에서 아직 커지는/줄어드는 중인 높이 변화 합(애니메이션 시작 시점 레이아웃 보정)
    for (const { el, cur, prev } of measured) {
      if (!orderChanged || !prev || !canAnimate) continue
      for (const a of el.getAnimations()) a.cancel() // 겹치는 모션은 이어붙이지 않고 하나만
      const startTop = cur.top - acc
      const dy = prev.top - startTop
      if (prev.kind !== cur.kind && Math.abs(prev.height - cur.height) > 1) {
        el.style.overflow = 'hidden'
        el.style.boxSizing = 'border-box'
        const anim = el.animate(
          [{ transform: `translateY(${dy}px)`, height: `${prev.height}px` }, { transform: 'translateY(0)', height: `${cur.height}px` }],
          { duration: DUR, easing: EASE })
        anim.onfinish = anim.oncancel = () => { el.style.overflow = ''; el.style.boxSizing = '' }
        acc += cur.height - prev.height
      } else if (Math.abs(dy) > 1) {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: DUR, easing: EASE })
      }
    }
    prevRows.current = next
  })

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
      sets[si] = { ...prev, status, weight, reps }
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
    if (entries.length === 0) {
      if (!(await appConfirm(t('workout.finish.emptyTitle'), { message: t('workout.finish.emptyMsg'), confirmText: t('workout.finish.emptyCta') }))) return
      clearActiveWorkout(); navigate('/'); return
    }
    // 체크 안 한 세트가 있으면 어디에 몇 개인지 알려주고 한 번 더 확인한다.
    if (incomplete.length > 0) {
      const total = incomplete.reduce((a, b) => a + b.count, 0)
      const detail = incomplete.map((i) => t('workout.finish.detailItem', { name: i.name, count: i.count })).join(', ')
      if (!(await appConfirm(tn('workout.finish.incompleteTitle', total), { message: `${detail}\n${t('workout.finish.incompleteMsg')}`, confirmText: t('workout.finish.saveAndExit') }))) return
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
    // 그릿은 저장된 기록에서 파생 계산한다(수동 값 없음). 저장 직전/후 세션으로 상승분을 구한다.
    const now = new Date()
    const beforeSessions = await listAllSessions()
    // 세션 날짜도 같은 now로: 자정 직전에 읽기(await) 사이에서 날짜가 넘어가면
    // 오늘 총점 리플레이가 세션 날짜에 못 미쳐 gain이 잘못 잡히는 창을 없앤다.
    await addSession({ routineId: sessionRoutineId, date: now.toISOString(), entries, note: note.trim(), durationSec, origin: 'workout' })
    clearActiveWorkout()
    void runAutoBackup() // 자동 백업 (fire-and-forget — 종료 연출을 기다리게 하지 않음)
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
    // 완료 화면 전에 그릿 상승 연출 먼저(오른 게 있을 때만). 탭하거나 연출이 끝나면 완료 화면으로.
    // reduced-motion이면 오버레이를 아예 안 거치고 바로 완료 화면(빈 프레임 없이).
    const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!gritCelebrated && !reduceMotion && finished.gritGain != null && finished.gritGain > 0 && finished.gritScore != null) {
      return (
        <GritCelebration
          from={finished.gritScore - finished.gritGain}
          to={finished.gritScore}
          onDone={() => setGritCelebrated(true)}
        />
      )
    }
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
        onHistory={() => navigate('/history')}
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
              {routines.map((r) => {
                const sets = r.exercises.reduce((a, re) => a + re.targetSets, 0)
                return (
                  <button className="card between block" key={r.id} style={{ textAlign: 'left', marginBottom: 0, padding: '14px 16px' }} onClick={() => void importRoutine(r.id!, Date.now())}>
                    <span className="row" style={{ gap: 13, minWidth: 0 }}>
                      <span style={{ width: 6, height: 40, borderRadius: 99, background: 'var(--accent)', flex: '0 0 auto' }} />
                      <span style={{ minWidth: 0 }}>
                        <span className="rr-name" style={{ display: 'block' }}>{r.name}</span>
                        <span className="rr-sub" style={{ display: 'block' }}>{tn('workout.start.exerciseCount', r.exercises.length)} · {tn('unit.setsN', sets)}</span>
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
            <span className="small-muted" style={{ display: 'block', marginTop: 6, fontWeight: 500 }}>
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

  // ── 진행 화면: 합친 카드 + 운동 탭 ─────────────────────────
  const isFree = routineId === FREE_ROUTINE_ID
  const isRoutine = !isFree
  const modeLabel = isFree ? t('workout.mode.free') : t('workout.mode.routine')
  const modeColor = isFree ? '#7c3aed' : 'var(--accent-press)'
  const modeBg = isFree ? '#f3eeff' : 'var(--accent-tint)'

  // 포커스(현재 탭) 운동. 자동 점프 없이 curIdx에만 따른다.
  const focusIdx = Math.min(curIdx, work.length - 1)
  const focusEx = work[focusIdx]
  const fx = exById[focusEx.exerciseId]
  const fWeighted = fx?.equipment !== 'bodyweight'
  const fName = fx ? exName(fx.name) : `(${t('history.exercise.fallback')})`
  const fTotal = focusEx.sets.length
  const fDoneCount = focusEx.sets.filter((s) => s != null).length
  const fSubLine = (focusEx.setTargets ? t('workout.perSetTarget') : !fWeighted ? t('common.bodyweight') : isRoutine ? t('workout.targetWeight', { w: fmtWeight(focusEx.targetWeight) }) : t('workout.freeRecord'))
    + ` · ${tn('unit.setsN', fTotal)} · ${t('workout.doneOfTotal', { done: fDoneCount, total: fTotal })}`

  // 탭 순서: 고른 운동을 맨 앞, 그다음 아직 안 끝난 운동, 완료한 운동은 맨 오른쪽으로 모은다.
  const tabDone = (e: WorkEntry) => e.sets.length > 0 && e.sets.every((s) => s != null)
  const restTabs = work.map((_, i) => i).filter((i) => i !== focusIdx)
  const tabOrder = [focusIdx, ...restTabs.filter((i) => !tabDone(work[i])), ...restTabs.filter((i) => tabDone(work[i]))]
  // 선택(입력 중) 세트: 명시 선택이 있으면 그것, 없으면 첫 미완료 세트(자동).
  const autoSel = focusEx.sets.findIndex((s) => s == null)
  const effSel = (selIdx != null && focusEx.sets[selIdx] == null) ? selIdx : (autoSel >= 0 ? autoSel : null)
  // 완료한 세트는 맨 아래로 모은다(체크하면 내려감). 미완료가 위로 올라와 다음 할 세트가 잘 보인다.
  const setIdxs = focusEx.sets.map((_, i) => i)
  // 순서: 선택(입력 중) 세트 맨 위 → 나머지 미완료 → 완료. 탭하면 맨 위로 올라오고(FLIP으로 미끄러짐), 완료하면 아래로 내려간다.
  const setOrder = [
    ...setIdxs.filter((i) => i === effSel),
    ...setIdxs.filter((i) => i !== effSel && focusEx.sets[i] == null),
    ...setIdxs.filter((i) => focusEx.sets[i] != null),
  ]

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

  // 운동 탭 전환: 고른 운동을 맨 앞으로(FLIP). 선택은 비워 새 운동의 첫 미완료로 자동.
  function switchTab(i: number) {
    if (i === focusIdx) return
    setExMenu(null); setSetMenu(null)
    setSelIdx(null); setEditIdx(null)
    setCurIdx(i)
    if (tabsRef.current) tabsRef.current.scrollLeft = 0
  }

  const setMenuKey = (si: number) => `${focusIdx}:${si}`

  // 세트 한 줄: 완료(초록·✓·↩·⋯) / 선택(파란 펼침·입력·완료버튼) / 제자리 수정 / 대기(탭하여 입력).
  function renderSetRow(si: number) {
    const set = focusEx.sets[si]
    const d = draftAt(focusEx, si)
    const isSel = set == null && effSel === si
    const isEdit = set != null && editIdx === si
    const menuBtn = (
      <button className="tap44" aria-label={t('set.menuAria')} onClick={(e) => { e.stopPropagation(); setSetMenu(setMenu === setMenuKey(si) ? null : setMenuKey(si)) }} style={rowMenuBtn}>⋯</button>
    )

    // 완료 기록 제자리 수정(무게·횟수만, 점선 + 검은 버튼). 올라가지 않는다.
    if (isEdit && set != null) {
      return (
        <div key={si} data-si={si} data-kind="edit" style={{ background: '#fff', border: '1.5px dashed var(--slate-400)', borderRadius: 15, padding: '12px 13px 13px' }}>
          <div className="row" style={{ gap: 8, marginBottom: 10 }}>
            <span aria-hidden style={statDone}>✓</span>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 800, color: 'var(--slate-600)' }}>{t('set.editRecordLabel')}</span>
          </div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 11 }}>
            {fWeighted && (
              <div style={editBox}>
                <div style={capStyle}>{t('set.weightLabelUnit', { unit: unitLabel() })}</div>
                <Stepper className="big fit" value={kgToDisplay(set.weight)} step={stepInDisplay(2.5)} decimal ariaLabel={t('set.aria.editWeight')}
                  onChange={(n) => editCompletedSet(focusIdx, si, displayToKg(n), set.reps)} />
              </div>
            )}
            <div style={editBox}>
              <div style={capStyle}>{t('set.repsLabelUnit')}</div>
              <Stepper className="big fit" value={set.reps} step={1} ariaLabel={t('set.aria.editReps')}
                onChange={(n) => editCompletedSet(focusIdx, si, fWeighted ? set.weight : 0, n)} />
            </div>
          </div>
          <button onClick={() => setEditIdx(null)}
            style={{ width: '100%', height: 44, border: 'none', borderRadius: 12, background: 'var(--ink)', color: '#fff', fontSize: 15, fontWeight: 800 }}>{t('set.editDone')}</button>
        </div>
      )
    }

    // 선택(입력 중) — 파란 카드로 펼쳐 −/＋ 입력 + 완료 버튼.
    if (isSel) {
      const isDrop = !!d.drops && d.drops.length > 0
      const last = lastByExercise[focusEx.exerciseId]?.[si]
      const lastRef = last && last.status !== 'skipped'
        ? t('workout.lastRef', {
          detail: last.drops && last.drops.length > 0
            ? last.drops.map((x) => `${kgToDisplay(x.weight)}×${x.reps}`).join('→')
            : `${fWeighted ? `${fmtWeight(last.weight)}·` : ''}${tn('unit.repsN', last.reps)}`,
        })
        : t('workout.firstTry')
      return (
        <div key={si} data-si={si} data-kind="sel" style={{ background: 'var(--accent-tint)', border: '1.5px solid var(--accent-soft)', borderRadius: 15, padding: '12px 13px 13px' }}>
          <div className="between" style={{ marginBottom: 11 }}>
            <span className="row" style={{ gap: 8, minWidth: 0 }}>
              <span aria-hidden style={statSel}>▶</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent-press)', flex: '0 0 auto' }}>{t('set.thisSet')}</span>
              {isDrop && <span style={dropTag}>{t('set.dropSetTag')}</span>}
              <span className="small-muted" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>· {lastRef}</span>
            </span>
            {menuBtn}
          </div>
          {isDrop ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
              {d.drops!.map((dr, di) => (
                <div key={di} className="setrow-active" style={{ borderColor: '#e9defb' }}>
                  <span style={{ width: 40, flex: '0 0 auto', fontSize: 11, fontWeight: 700, color: '#7c3aed' }}>{di === 0 ? t('set.dropStart') : t('set.dropN', { n: di })}</span>
                  <div className="setrow-vals">
                    <span className="setval"><NumberField decimal value={kgToDisplay(dr.weight)} onChange={(n) => updateDrop(focusIdx, si, di, displayToKg(n), dr.reps)} ariaLabel={t('set.aria.dropWeight', { n: di + 1 })} /><span className="u">{unitLabel()}</span></span>
                    <span className="setval-x">×</span>
                    <span className="setval"><NumberField value={dr.reps} onChange={(n) => updateDrop(focusIdx, si, di, dr.weight, n)} ariaLabel={t('set.aria.dropReps', { n: di + 1 })} /><span className="u">{t('unit.reps')}</span></span>
                  </div>
                  {d.drops!.length > 1 && <button className="setskip" aria-label={t('set.aria.dropDelete', { n: di + 1 })} onClick={() => removeDrop(focusIdx, si, di)}>✕</button>}
                </div>
              ))}
              <button type="button" onClick={() => addDrop(focusIdx, si)} style={dropAddBtn}>{t('set.addDropStage')}</button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              {fWeighted ? (
                <div style={inputBox}>
                  <div style={capStyle}>{t('set.weightLabelUnit', { unit: unitLabel() })}</div>
                  <Stepper className="big fit" value={kgToDisplay(d.weight)} onChange={(n) => updateDraft(focusIdx, si, displayToKg(n), d.reps)} step={stepInDisplay(2.5)} decimal ariaLabel={t('set.weightWord')} />
                </div>
              ) : (
                <div style={{ ...inputBox, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={capStyle}>{t('set.weightWord')}</div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', background: 'var(--surface-50)', borderRadius: 8, padding: '6px 14px' }}>{t('common.bodyweight')}</span>
                </div>
              )}
              <div style={inputBox}>
                <div style={capStyle}>{t('set.repsLabelUnit')}</div>
                <Stepper className="big fit" value={d.reps} onChange={(n) => updateDraft(focusIdx, si, fWeighted ? d.weight : 0, n)} step={1} ariaLabel={t('set.repsWord')} />
              </div>
            </div>
          )}
          <button data-tour="set-check" aria-label={t('set.aria.completeThis')} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); completeSet(focusIdx, si, { x: r.left + r.width / 2, y: r.top + r.height / 2 }) }}
            style={{ width: '100%', minHeight: 46, padding: '6px 0', borderRadius: 12, background: 'var(--accent)', border: 'none', color: '#fff', fontSize: 16, fontWeight: 800, boxShadow: 'var(--shadow-blue)' }}>{t('set.tapToComplete')}</button>
        </div>
      )
    }

    // 완료(체크 고정) — 초록 행 + ↩ 되돌리기 + ⋯.
    if (set != null) {
      const text = setValueText(fWeighted, { weight: set.weight, reps: set.reps, drops: set.drops })
      return (
        <div key={si} data-si={si} data-kind="done" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 13, background: 'var(--green-bg)', border: '1px solid var(--green-border)' }}>
          <span aria-hidden style={statDone}>✓</span>
          {set.drops && set.drops.length > 0 && <span className="badge" style={{ background: 'var(--accent-tint)', color: 'var(--accent)', flex: '0 0 auto' }}>{t('set.dropBadge')}</span>}
          <span style={{ ...valCell, fontWeight: 800, color: 'var(--green-600)' }}>{text}</span>
          <button aria-label={t('set.undo')} onClick={() => uncompleteSet(focusIdx, si)} style={undoBtn}>↩</button>
          {menuBtn}
        </div>
      )
    }

    // 대기 — 탭하면 선택되어 맨 위로.
    const idleDrop = !!d.drops && d.drops.length > 0
    return (
      <div key={si} data-si={si} data-kind="idle" role="button" tabIndex={0}
        onClick={() => selectSet(si)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectSet(si) } }}
        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 13, background: 'var(--surface-50)', border: '1px solid var(--border)', cursor: 'pointer' }}>
        <span aria-hidden style={statIdle} />
        <span style={{ ...valCell, fontWeight: 700, color: 'var(--slate-600)' }}>
          {setValueText(fWeighted, d)}{idleDrop && <span className="badge" style={{ marginLeft: 6, background: 'var(--accent-tint)', color: 'var(--accent)' }}>{t('set.dropBadge')}</span>}
        </span>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--slate-400)', flex: '0 0 auto' }}>{t('set.tapToEnter')}</span>
        {menuBtn}
      </div>
    )
  }

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      maxWidth: 480, margin: '0 auto',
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


      {/* 고정 상단: 헤더 + 진행바 + 휴식 타이머 + 포커스 바(지금 할 한 세트). 가운데 기록·관리만 스크롤. */}
      <div style={{ flex: '0 0 auto', background: 'var(--bg)' }}>
        <div style={{ background: '#fff', borderBottom: '1px solid var(--border)', paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="topbar" style={{ margin: '0 0 6px', padding: '8px 16px 0' }}>
            <button className="backbtn" aria-label={t('common.back')} onClick={leave}>‹</button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row" style={{ gap: 6, minWidth: 0 }}>
                <h1 style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{routineName || t('workout.freeTitle')}</h1>
                <span style={{ fontSize: 9, fontWeight: 700, color: modeColor, background: modeBg, borderRadius: 6, padding: '3px 6px', flex: '0 0 auto' }}>{modeLabel}</span>
              </div>
              <div className="num-font" style={{ fontSize: 12, fontWeight: 700, color: 'var(--slate-400)', marginTop: 2 }}>● {t('workout.total')} {formatElapsed(elapsed)}</div>
            </div>
            <button className="tap44" aria-label={t('workout.noteSheet.menuAria')} onClick={() => setNoteSheet(true)} style={rowMenuBtn}>⋯</button>
            <button className="hchip" style={{ background: 'var(--ink)', color: '#fff' }} onClick={() => void finish()}>{t('workout.finishButton')}</button>
          </div>
          <div className="between" style={{ alignItems: 'baseline', padding: '0 16px 6px' }}>
            <span className="small-muted" style={{ fontWeight: 600 }}>{t('workout.overallProgress')}</span>
            <span>
              <span className="num-font" style={{ fontWeight: 800, fontSize: 15 }}>{doneSets}</span>
              <span className="faint" style={{ fontSize: 12, fontWeight: 600 }}>{' / '}{tn('workout.setsOfTotal', totalSets)}</span>
            </span>
          </div>
          <div role="progressbar" aria-label={t('workout.progressAria')}
            aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0}
            style={{ height: 7, background: 'var(--surface-50)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: totalSets > 0 ? `${(doneSets / totalSets) * 100}%` : '0%', background: 'var(--green)', transition: 'width .4s cubic-bezier(.3,.8,.3,1)' }} />
          </div>
        </div>

        {/* 운동 전환 탭: 고른 운동이 맨 앞으로 슬라이드(FLIP). 끝의 ＋는 운동 추가. */}
        <div ref={tabsRef} className="noscrollbar" style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '11px 16px', background: '#fff', borderBottom: '1px solid var(--border)' }}>
          {tabOrder.map((i) => {
            const e = work[i]
            const ex = exById[e.exerciseId]
            const dc = e.sets.filter((s) => s != null).length
            const full = e.sets.length > 0 && dc === e.sets.length
            const on = i === focusIdx
            const tabBg = on ? 'var(--accent-tint)' : full ? 'var(--green-bg)' : 'var(--surface-50)'
            const tabBorder = on ? 'var(--accent-soft)' : full ? 'var(--green-border)' : 'var(--border)'
            const nameColor = on ? 'var(--accent-press)' : full ? 'var(--green-600)' : 'var(--slate-600)'
            const subColor = on ? 'var(--accent)' : full ? 'var(--green-600)' : 'var(--slate-400)'
            return (
              <button key={i} type="button" onClick={() => switchTab(i)}
                style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 3, minWidth: 74, maxWidth: 150, background: tabBg, border: `1.5px solid ${tabBorder}`, borderRadius: 12, padding: '8px 11px', textAlign: 'left', willChange: 'transform' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: nameColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 120 }}>{ex ? exName(ex.name) : t('history.exercise.fallback')}</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: subColor }}>{full ? t('workout.doneCheck') : `${dc} / ${e.sets.length}`}</span>
              </button>
            )
          })}
          <button type="button" aria-label={t('workout.addExercise')} disabled={catalog.length === 0} onClick={openPicker}
            style={{ flex: '0 0 auto', width: 46, border: '1.5px dashed var(--faint)', background: '#fff', borderRadius: 12, color: 'var(--accent)', fontSize: 22, fontWeight: 700 }}>＋</button>
        </div>

        {timer.running && (
          <RestTimerBar secondsLeft={timer.secondsLeft} total={timer.total}
            onAddTime={() => timer.addTime(30)} onSkip={timer.skip} />
        )}
      </div>

      {/* 스크롤 가운데: 이 운동 기록 · 관리 (이 영역만 스크롤된다) */}
      <div className="noscrollbar" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px 14px' }}>
        <RestPermissionBanner />
        <p className="section-title" style={{ marginTop: 0 }}>{t('workout.tapToOpen')}</p>
        <div className="card" style={{ border: '1.5px solid var(--border)' }}>
        <div className="between" style={{ marginBottom: 4 }}>
          <button type="button" className="exname" style={{ minWidth: 0 }} onClick={() => setPickerFor(pickerFor === focusIdx ? null : focusIdx)}>
            <span className="row" style={{ gap: 6, minWidth: 0 }}>
              <span className="title-lg" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fName}</span>
              {fx && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-tint)', borderRadius: 6, padding: '3px 7px', flex: '0 0 auto' }}>{t('workout.swap')}</span>}
            </span>
            {fx && <span className="small-muted" style={{ display: 'block', marginTop: 2 }}>{fSubLine}</span>}
          </button>
          <button className="small tap44" aria-label={t('workout.exerciseMenu')} onClick={() => setExMenu(exMenu === focusIdx ? null : focusIdx)}
            style={{ padding: '4px 9px', lineHeight: 1, fontWeight: 800, color: 'var(--muted)', flex: '0 0 auto' }}>⋯</button>
        </div>

        {cardNotes[focusEx.exerciseId] && (
          <div className="row" style={{
            gap: 8, alignItems: 'center', margin: '6px 0 2px', padding: '8px 11px',
            background: 'var(--surface-50)', borderRadius: 10,
          }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, color: 'var(--slate-600)', lineHeight: 1.5 }}>
              {cardNotes[focusEx.exerciseId]}
            </span>
            <button aria-label={t('workout.dismissNote')}
              onClick={() => setCardNotes((n) => { const { [focusEx.exerciseId]: _, ...rest } = n; return rest })}
              style={{ padding: '2px 6px', minHeight: 0, border: 'none', background: 'transparent', boxShadow: 'none', color: 'var(--muted)', fontWeight: 800, fontSize: 13, flex: '0 0 auto' }}>
              ✕
            </button>
          </div>
        )}

        <ExerciseMemo value={focusEx.note ?? ''} onChange={(v) => setEntryNote(focusIdx, v)} />

        <div ref={setListRef} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {setOrder.map((si) => renderSetRow(si))}
        </div>
        <button type="button" onClick={() => addSet(focusIdx)} style={{
          width: '100%', marginTop: 10, minHeight: 0, padding: 11, borderRadius: 12, boxShadow: 'none',
          border: '1px dashed var(--border)', background: 'transparent',
          color: 'var(--slate-400)', fontSize: 13, fontWeight: 700,
        }}>{t('workout.addSet')}</button>
        </div>
      </div>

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
