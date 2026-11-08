import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, listAllSessions, listExercises, addExercise } from '../repo'
import type { Equipment, Exercise, Muscle, Routine, RoutineExercise, Session } from '../types'
import { incrementFor } from '../types'
import ExercisePicker from '../components/ExercisePicker'
import { clearAIError, recordAIError } from '../ai/lastError'
import { equipLabel } from '../i18n/labels'
import { t, type MsgKey } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight } from '../lib/weight'
import { appConfirm } from '../lib/dialog'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { collectAgentContext } from '../agent/facts'
import { prepareAgentAction, executeAgentAction, cancelAgentAction } from '../agent/actions'
import { useAIStatus } from '../home/useAIReady'
import { StatusChip, type ChipKind } from '../components/rd/ui'
import { pickLoader } from '../components/rd/loaderPick'
import { AIWaitStage, SLOW_AT } from './AIWait'
import { AlertIcon, BackIcon, CheckIcon, ChevIcon, CloseIcon } from './rdoParts'
import { MAX_NOTE_CHARS, MAX_QUESTIONS, addExerciseTo, swapExerciseIn, diffRoutine, revertRow, scopeOf, toAction, turnsKey, type Proposal, type Question, type RoutineFx, type Turn } from './plan'
import './routine-change.css'
import '../styles/rd-routines.css'
import '../home/home-widgets.css'

/** 바뀐 운동 표시: 무게(없으면 총 반복)가 오르면 ↑, 내리면 ↓, 같으면 ~ */
function changeSym(b: RoutineExercise, a: RoutineExercise): string {
  const d = a.targetWeight !== b.targetWeight ? a.targetWeight - b.targetWeight : a.targetReps * a.targetSets - b.targetReps * b.targetSets
  return d > 0 ? '↑' : d < 0 ? '↓' : '~'
}

type Step = 'q' | 'thinking' | 'failed' | 'list' | 'detail'
/** 받아 둔 질문과 답 + 그 질문을 받을 때의 앞 문답 지문(앞 답을 고치면 그 뒤 질문은 새로 받는다) */
type Asked = Turn & { basis: string }
/** 버튼 모양은 앱이 고른다: 설명 없는 짧은 버튼들은 칩, 아니면 한 줄씩(GPT는 버튼 내용만 선언) */
const compactChoices = (q: Question) => q.choices.every((c) => !c.sub && c.label.length <= 12)
/** 실패 이유: 60초 제한(AgentService의 TIMEOUT) · 사용자가 취소 · 그 밖 */
type Why = 'timeout' | 'cancelled' | 'other'
const whyOf = (e: unknown): Why => (e instanceof Error && e.message === 'TIMEOUT' ? 'timeout' : 'other')
/** 답이 있는 문답(고른 버튼·직접 입력·건너뛰기) */
const hasAnswer = (x: Turn) => x.skipped || x.picked.length > 0 || !!x.note.trim()
const d = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties

/**
 * AI 루틴 코치(캔버스 AICoach.dc.html) — 실제 흐름은 루틴 변경(목업 05). 사용자가 눌러야 시작한다 — AI가 먼저 점검을 들이밀지 않는다.
 * 질문은 고정 목록이 아니다: GPT가 내 루틴·기록과 앞 답을 보고 다음 질문을 하나씩 고른다(4~5개).
 * 질문의 버튼은 GPT가 선언만 하고(문구·선택지·여러 개 고르기) 그리는 건 앱이다 — 직접 쓰기·건너뛰기는 늘 앱이 붙인다.
 * 질문을 받는 동안과 제안을 받는 동안은 캔버스 대기 무대(실제 경과 초·로딩 장면·5초마다 팁·20초 느림 안내·취소, 60초 실패는 AgentService 그대로).
 * 고른 답은 위쪽 칩 줄로 합쳐지고, 칩을 누르면 그 질문으로 돌아간다.
 * 인터뷰 → 루틴별 제안 → 상세 전후 비교(변경 하나씩 빼기) → 삭제 확인 → 적용.
 * 적용은 Hermes trusted 실행기(미리보기·만료·계정/동의 재확인·삭제=보관 — 운동 기록은 지우지 않는다).
 */
export default function RoutineChange({ provider = nativeProvider }: { provider?: Provider }) {
  const status = useAIStatus(provider)
  const navigate = useNavigate()
  const location = useLocation()
  const routines = useLiveQuery(listRoutines, [], [] as Routine[])
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const exercises = useLiveQuery(listExercises, [], [])
  // 단계는 브라우저 기록(location.state)에 둔다 — 폰 뒤로가기가 흐름을 통째로 빠져나가지 않고 이전 질문으로 간다.
  const nav = (location.state as { rcStep?: Step; rcQ?: number } | null) ?? {}
  const navStep = nav.rcStep ?? 'q'
  // 인터뷰: GPT가 앞 답을 보고 낸 질문들과 사용자의 답
  const [turns, setTurns] = useState<Asked[]>([])
  const [askFailed, setAskFailed] = useState<string | null>(null) // 질문을 못 받은 앞 문답 지문
  const [readyAt, setReadyAt] = useState<string | null>(null) // GPT가 "이제 제안할 수 있다"고 한 앞 문답 지문
  const asking = useRef<{ key: string; service: AgentService } | null>(null)
  const waitingFor = useRef<string | null>(null) // 지금 화면이 기다리는 질문 — 뒤로 간 사이 온 결과는 화면을 빼앗지 않는다
  const planning = useRef<{ key: string; service: AgentService } | null>(null) // 받는 중인 제안 요청과 그 답들의 지문
  const [planned, setPlanned] = useState<Turn[]>([]) // 제안을 요청한 문답(생각 중 요약·다시 시도)
  const [freeOpen, setFreeOpen] = useState<Record<string, boolean>>({})
  const [proposals, setProposals] = useState<Proposal[]>([])
  const baselines = useRef<Record<number, Routine>>({}) // 제안을 요청할 때 본 루틴(적용 전 비교 기준)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [open, setOpen] = useState<number | null>(null)
  // 상세에서 사용자가 직접 고치기(목업 05): 'add' = 운동 추가, 숫자 = 바꿀 운동 id, 'which' = 바꿀 운동 고르는 중
  const [edit, setEdit] = useState<'add' | 'which' | number | null>(null)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  // 대기 무대: 요청마다 시작 시각과 로딩 장면(직전과 다른 것) · 지금 시각 · "계속 기다리기"를 누른 대기 · 실패 이유 · 방금 합쳐진 답 칩
  const [clocks, setClocks] = useState<Record<string, { at: number; loader: number }>>({})
  const lastLoader = useRef(-1)
  const [now, setNow] = useState(() => Date.now())
  const [kept, setKept] = useState<string | null>(null)
  const [askWhy, setAskWhy] = useState<Why>('other')
  const [planWhy, setPlanWhy] = useState<Why>('other')
  const [merged, setMerged] = useState<number | null>(null)

  const name = (id: number) => exName(exercises.find((e) => e.id === id)?.name ?? t('history.exercise.fallback'))
  const routineName = (id?: number) => routines.find((r) => r.id === id)?.name ?? ''
  const [outcome, setOutcome] = useState<'list' | 'failed' | null>(null)
  const [logWeeks, setLogWeeks] = useState(0) // 생각 중 화면 요약: 기록이 몇 주치인지(요청할 때 계산)
  // 기록에 남은 단계가 지금 화면 상태와 맞지 않으면(새로고침·결과 없음) 인터뷰로
  const step: Step = (navStep === 'list' || navStep === 'detail') && !proposals.length ? 'q'
    : navStep === 'detail' && open === null ? 'list'
    : navStep === 'thinking' && !working && !outcome ? (proposals.length ? 'list' : 'q')
    : navStep === 'failed' && !outcome ? 'q' : navStep
  // 지금 질문 번호 — 아직 받지 않은 질문 너머로는 갈 수 없다. 앞 답이 바뀐 뒤의 옛 질문은 보이지 않는다.
  const qi = Math.min(nav.rcQ ?? 0, turns.length)
  const basis = turnsKey(turns.slice(0, qi))
  const cur = turns[qi]?.basis === basis ? turns[qi] : undefined
  /** 앞으로 가는 단계 이동은 기록에 쌓고(뒤로가기 = 이전 단계), 결과 화면 전환(생각 중→목록/실패)은 바꿔 끼운다 */
  const setStep = (next: Step, replace = false, q?: number) => navigate(location.pathname, { state: { rcStep: next, ...(q === undefined ? {} : { rcQ: q }) }, replace })
  /** 요청 하나의 대기 시계를 연다: 실제 시작 시각 + 직전과 다른 로딩 장면 */
  const startClock = (id: string) => {
    const loader = pickLoader(lastLoader.current), at = Date.now()
    lastLoader.current = loader
    setNow(at); setClocks((c) => ({ ...c, [id]: { at, loader } }))
  }
  // AI 결과는 "생각 중" 화면에 있을 때만 그 자리를 결과 화면으로 바꿔 끼운다.
  // 생각 중에 뒤로 가서 답을 고치고 있으면 화면을 빼앗지 않는다(다시 "제안 받기"로 이어짐).
  useLayoutEffect(() => {
    if (outcome && navStep === 'thinking') navigate(location.pathname, { state: { rcStep: outcome }, replace: true })
  }, [outcome, navStep, navigate, location.pathname])
  // ask가 plan을 부르므로 plan을 먼저 선언한다 — 뒤에 선언된 함수를 부르면 React Compiler 린트가 이 컴포넌트를 통째로 건너뛴다
  async function plan(used: Turn[], replace = false) {
    // 같은 답으로 받는 중이면 그 요청을 기다린다 — 생각 중에 뒤로 갔다 다시 눌러도 요청을 또 보내지 않는다(네이티브는 한 번에 하나)
    const key = turnsKey(used)
    if (planning.current?.key === key) { setStep('thinking', replace); return }
    planning.current?.service.dispose() // 답을 고쳐 다시 받으면 앞 요청은 버린다
    const service = new AgentService(provider)
    planning.current = { key, service }
    startClock(`plan:${key}`)
    setPlanned(used)
    // 기록 기간(첫 기록 ~ 마지막 기록)을 주 단위로
    const times = sessions.map((s) => Date.parse(s.date)).filter(Number.isFinite)
    setLogWeeks(times.length ? Math.max(1, Math.ceil((Math.max(...times) - Math.min(...times) + 86400000) / (7 * 86400000))) : 0)
    setWorking(true); setOutcome(null); setStep('thinking', replace) // 다시 시도는 실패 화면 자리에서, "충분하다"는 질문 기다리던 자리에서
    try {
      // 기준 스냅샷: AI가 본 그 시점의 루틴. 적용 직전 DB와 비교해 그 사이 사용자가 고쳤으면 덮어쓰지 않는다(스펙 8장)
      const base = await listRoutines()
      const out = await service.planRoutines(await collectAgentContext(), used)
      if (planning.current?.service !== service) return
      baselines.current = Object.fromEntries(base.map((r) => [r.id!, r]))
      setProposals(out)
      setChecked(new Set(out.map((p, i) => (p.operation === 'keep' ? -1 : i)).filter((i) => i >= 0)))
      setOutcome('list'); clearAIError()
    } catch (e) {
      if (planning.current?.service !== service) return
      recordAIError('routines', e); setPlanWhy(whyOf(e)); setOutcome('failed')
    } finally {
      if (planning.current?.service === service) { planning.current = null; setWorking(false) }
      service.dispose()
    }
  }

  /** GPT에 다음 질문 하나를 받는다(앞 요청은 버린다 — 답을 고쳐 다시 묻는 경우). "충분하다"면 기다리던 화면에서 바로 제안으로. */
  async function ask(prior: Asked[], key: string) {
    asking.current?.service.dispose()
    const service = new AgentService(provider)
    asking.current = { key, service }
    startClock(`ask:${key}`)
    try {
      const next = await service.nextRoutineQuestion(await collectAgentContext(), prior)
      if (asking.current?.service !== service) return
      if (next.kind === 'ready') {
        setReadyAt(key)
        if (waitingFor.current === key) void plan(prior, true)
      } else {
        const turn: Asked = { q: next.question, basis: key, picked: [], note: '', skipped: false }
        setTurns((list) => (turnsKey(list.slice(0, prior.length)) === key ? [...list.slice(0, prior.length), turn] : list))
      }
      clearAIError()
    } catch (e) {
      if (asking.current?.service !== service) return
      recordAIError('routines', e); setAskWhy(whyOf(e)); setAskFailed(key)
    } finally {
      if (asking.current?.service === service) asking.current = null
      service.dispose()
    }
  }

  // 화면에 띄울 질문이 아직 없으면(첫 질문 포함) GPT에 받는다. 실패했거나 GPT가 "충분하다"고 했거나 이미 받는 중이면 기다린다.
  const waiting = status === 'ready' && step === 'q' && !cur
  useEffect(() => {
    waitingFor.current = waiting ? basis : null
    if (!waiting || askFailed === basis || readyAt === basis || asking.current?.key === basis) return
    void ask(turns.slice(0, qi), basis)
  })
  useEffect(() => () => {
    asking.current?.service.dispose(); asking.current = null
    planning.current?.service.dispose(); planning.current = null
  }, [])

  // 지금 보이는 대기(다음 질문 / 제안) — 그 요청의 실제 경과 초를 센다(가짜 진행률 없음)
  const waitId = status !== 'ready' ? null
    : step === 'thinking' ? `plan:${turnsKey(planned)}`
    : waiting && askFailed !== basis && readyAt !== basis ? `ask:${basis}` : null
  useEffect(() => {
    if (!waitId) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [waitId])
  const clock = waitId ? clocks[waitId] : undefined
  const elapsed = clock ? Math.max(0, Math.floor((now - clock.at) / 1000)) : 0
  const slow = !!waitId && elapsed >= SLOW_AT && kept !== waitId
  const chip: ChipKind = status === 'checking' ? 'busy' : status === 'fail' ? 'fail' : status !== 'ready' ? 'off'
    : waitId ? (slow ? 'slow' : 'wait')
    : step === 'failed' || (step === 'q' && !cur && askFailed === basis) ? 'fail' : 'ok'
  const chipLabel: MsgKey = chip === 'busy' ? 'rdo.chip.checking' : `rdo.chip.${chip}`

  const header = (
    <div className="rdo-chead">
      <button type="button" className="rdo-icon m-press" aria-label={t('rc.close')} onClick={() => navigate('/routines')}><CloseIcon /></button>
      <h1 className="ell">{t('rdo.coach.title')}</h1>
      <StatusChip kind={chip} label={t(chipLabel)} />
    </div>
  )

  if (status !== 'ready') return (
    <div className="rc rdo-coach">{header}
      {status === 'checking' ? [0, 1].map((i) => <div key={i} className="hw-skel" style={{ height: 66, marginBottom: 10 }} />)
        : status === 'unsupported' ? <>
          <p className="rdo-csub">{t('rc.unsupported')}</p>
          <div className="rdo-stack"><Link className="rdo-btn line lg nw" to="/routines">{t('tabbar.routines')}</Link></div>
        </> : <>
          <p className="rdo-csub">{t('rc.needAI')}</p>
          {/* 설정의 AI 항목으로 바로 내려가게 */}
          <div className="rdo-stack"><Link className="rdo-btn blue lg nw" to="/settings" state={{ focus: 'ai' }}>{t('rc.connect')}</Link><Link className="rdo-btn line lg nw" to="/routines">{t('tabbar.routines')}</Link></div>
        </>}
    </div>
  )

  async function apply() {
    if (working) return
    const chosen = proposals.map((p, i) => ({ p, i })).filter(({ p, i }) => checked.has(i) && p.operation !== 'keep')
    if (!chosen.length) return
    for (const { p } of chosen.filter(({ p }) => p.operation === 'delete')) {
      const count = sessions.filter((s) => s.routineId === p.routineId).length
      if (!(await appConfirm(t('rc.del.title', { name: routineName(p.routineId) }), { message: t('rc.del.msg', { n: count }), confirmText: t('rc.del.cta'), danger: true }))) return
    }
    setWorking(true); setError('')
    // 적용 직후 루틴 목록에서 보여줄 변화(목업 08 ④): 지운 루틴은 잠깐 남았다 사라지고, 바뀐·새 루틴엔 칩
    const prev = routines.map((r) => ({ id: r.id!, name: r.name, n: r.exercises.length }))
    let done = 0
    try {
      for (const { p } of chosen) {
        const baseline = p.routineId !== undefined ? baselines.current[p.routineId] : undefined
        const preview = await prepareAgentAction(toAction(p)!, baseline ? { baseline } : {})
        try { await executeAgentAction(preview.id); done++ } catch (e) { cancelAgentAction(preview.id); throw e }
      }
      const applied: RoutineFx = { n: done, prev, updated: chosen.flatMap(({ p }) => (p.operation === 'update' && p.routineId !== undefined ? [p.routineId] : [])), deleted: chosen.flatMap(({ p }) => (p.operation === 'delete' && p.routineId !== undefined ? [p.routineId] : [])) }
      navigate('/routines', { state: { rcApplied: applied } })
    } catch (e) { setError(t(e instanceof Error && e.message === 'ROUTINE_CHANGED' ? 'rc.changedSince' : 'rc.applyFailed')) }
    finally { setWorking(false) }
  }

  /** 기다리기 멈춤(캔버스 "취소"): 그 요청을 버리고 실패 카드(다시 시도 · AI 없이 직접 고치기)로. 고른 답은 그대로. */
  function cancelWait() {
    if (step === 'thinking') {
      const p = planning.current
      planning.current = null; p?.service.dispose()
      setWorking(false); setPlanWhy('cancelled'); setOutcome('failed')
    } else {
      const a = asking.current
      asking.current = null; a?.service.dispose()
      setAskWhy('cancelled'); setAskFailed(basis)
    }
  }
  // 계속 기다리기 = 받는 중인 요청의 예산을 실제로 60초 늘린다(거짓 버튼 금지, 스펙 5.3)
  const keepWaiting = () => { (step === 'thinking' ? planning.current : asking.current)?.service.extend(60000); setKept(waitId) }
  const waitStage = (label: string) => (
    <AIWaitStage label={label} elapsed={elapsed} loader={Math.max(0, clock?.loader ?? 0)} slow={slow}
      onKeep={keepWaiting} onCancel={cancelWait} />
  )
  // 다시 시도: 질문 실패는 같은 앞 답으로 다시 묻고(effect가 받는다), 제안 실패는 같은 답으로 다시 받는다
  const failCard = (of: 'ask' | 'plan', why: Why, title: MsgKey, msg: MsgKey) => (
    <div className="rdo-failwrap" role="alert">
      <div className="rdo-fail m-land">
        <span className="rdo-fail-t"><AlertIcon /><span>{t(why === 'cancelled' ? 'rdo.fail.cancelledTitle' : why === 'timeout' ? 'rdo.fail.title' : title)}</span></span>
        <span className="rdo-fail-m">{t(why === 'cancelled' ? 'rdo.fail.cancelled' : why === 'timeout' ? 'rdo.fail.timeout' : msg)}</span>
      </div>
      <button type="button" className="rdo-btn blue lg nw m-press" onClick={() => { if (of === 'ask') setAskFailed(null); else void plan(planned, true) }}>{t('rc.retry')}</button>
      <Link className="rdo-btn line lg nw m-press" to="/routines">{t('rdo.manual')}</Link>
    </div>
  )

  // ── 막대(질문당 하나) + 고른 답 칩 줄: 칩을 누르면 그 질문으로 돌아간다 ──
  // 지금 이어지는 문답: 앞 답이 바뀌면 그 뒤 질문은 끊긴다(다시 받는다)
  let chain = 0
  while (chain < turns.length && turns[chain].basis === turnsKey(turns.slice(0, chain))) chain++
  const inQ = step === 'q'
  // 질문 화면: 이어지는 문답 중 답이 있는 것(지금 고치는 질문은 그 뒤 질문이 남아 있을 때만). 그 밖: 제안을 요청한 문답.
  const answers: { j: number; turn: Turn }[] = inQ
    ? turns.slice(0, chain).flatMap((turn, j) => (hasAnswer(turn) && (j !== qi || j + 1 < chain) ? [{ j, turn }] : []))
    : planned.map((turn, j) => ({ j, turn }))
  const valueOf = (x: Turn) => (x.skipped ? t('rdo.v.skipped')
    : [...x.picked.flatMap((i) => (x.q.choices[i] ? [x.q.choices[i].label] : [])), ...(x.note.trim() ? [x.note.trim()] : [])].join(' · '))
  const revisit = (j: number) => { setMerged(null); setStep('q', false, j) }
  const progress = (
    <div className="rdo-prog">
      <div className="rdo-bars" aria-hidden>{Array.from({ length: MAX_QUESTIONS }, (_, j) => (
        <span key={j} className={answers.some((x) => x.j === j) ? 'done' : inQ && j === qi ? 'cur' : ''} />
      ))}</div>
      <div className="rdo-answers">
        {answers.length === 0 ? <span className="ell rdo-answers-empty">{t('rdo.answers.empty')}</span>
          : answers.map(({ j, turn }) => {
            const k = t('rdo.k.q', { n: j + 1 }), v = valueOf(turn)
            return (
              <button type="button" key={`${j}|${v}`} className={`rdo-ans nw m-press${merged === j ? ' rdo-merge' : ''}`} aria-label={t('rdo.answers.aria', { k, v })}
                disabled={working && !inQ && step !== 'thinking'} onClick={() => revisit(j)}>
                <span className="k">{k}</span><span className="v">{v}</span>
              </button>
            )
          })}
      </div>
    </div>
  )

  let body: React.ReactNode = null
  let foot: React.ReactNode = null
  if (inQ && !cur) {
    // GPT가 앞 답을 보고 다음 질문을 고르는 중(대기 무대) · 못 받음(실패 카드) · "충분하다"고 한 자리
    body = askFailed === basis ? failCard('ask', askWhy, 'rc.askFailed', 'rc.askFailedSub')
      : readyAt === basis ? (
        // GPT가 이 답들로 충분하다고 한 자리(다른 화면에 있다가 돌아온 경우) — 기다리지 않고 제안으로
        <div className="rdo-qwrap">
          <h2 className="rdo-q">{t('rc.readyTitle')}</h2>
          <button type="button" className="rdo-btn blue lg nw m-land m-press" style={d(60)} onClick={() => void plan(turns.slice(0, qi), true)}>{t('rc.getPlan')}</button>
        </div>
      )
      : waitStage(t(qi === 0 ? 'rc.askingFirst' : 'rdo.wait.next'))
  } else if (inQ && cur) {
    const q = cur.q, compact = compactChoices(q), freeKey = `${qi}|${basis}`
    const on = (i: number) => cur.picked.includes(i)
    const answer = (patch: Partial<Asked>) => setTurns((list) => list.map((x, j) => (j === qi ? { ...x, ...patch, skipped: false } : x)))
    // 한 개 고르기: 줄 버튼은 라디오처럼, 칩은 다시 누르면 해제 / 여러 개 고르기: 누를 때마다 넣고 빼기
    const toggle = (i: number) => answer({ picked: q.multi ? (on(i) ? cur.picked.filter((v) => v !== i) : [...cur.picked, i]) : on(i) && compact ? [] : [i] })
    /** 답하고 다음으로(skip = 건너뛰기). 같은 답이면 받아 둔 다음 질문을 그대로 쓰고, 바뀌었으면 뒤 질문을 버리고 GPT에 새로 묻는다. */
    const go = (skip: boolean) => {
      const prior = turns.slice(0, qi + 1).map((x, j) => (j === qi && skip ? { ...x, skipped: true, picked: [], note: '' } : x))
      const key = turnsKey(prior), reuse = turns[qi + 1]?.basis === key
      setTurns(reuse ? [...prior, ...turns.slice(qi + 1)] : prior)
      setMerged(qi) // 고른 답이 위 칩 줄로 합쳐진다
      if (qi + 1 >= MAX_QUESTIONS || (!reuse && readyAt === key)) { void plan(prior); return }
      setAskFailed(null)
      setStep('q', false, qi + 1)
    }
    const freeShown = !!freeOpen[freeKey] || !!cur.note
    const answered = cur.picked.length > 0 || !!cur.note.trim()
    const n = q.choices.length
    // 질문 조립: 문장 → 선택지가 0.06초 간격으로 자리 잡고, 뜨는 순간부터 누를 수 있다
    body = (
      <div key={freeKey} className="rdo-qwrap">
        <span className="nw num rdo-qnum">{t('rdo.qNum', { n: qi + 1, total: MAX_QUESTIONS })}</span>
        <h2 className="rdo-q">{q.text}</h2>
        {(q.sub || q.multi) && <p className="rdo-q rdo-qsub" style={{ animationDelay: '40ms' }}>{[q.sub, q.multi ? t('rc.multi') : ''].filter(Boolean).join(' · ')}</p>}
        {compact ? (
          <div className="rc-chips">{q.choices.map((c, i) => (
            <button type="button" key={i} className={`chip nw m-land m-press${on(i) ? ' on' : ''}`} style={d(60 + i * 60)} aria-pressed={on(i)} onClick={() => toggle(i)}>{c.label}</button>
          ))}</div>
        ) : (
          <div className="rdo-choices">{q.choices.map((c, i) => (
            <button type="button" key={i} className={`rdo-choice m-land m-press${on(i) ? ' on' : ''}`} style={d(60 + i * 60)} aria-pressed={on(i)} onClick={() => toggle(i)}>
              <span className="rdo-choice-t"><span className="ell rdo-choice-l">{c.label}</span>{c.sub && <span className="ell rdo-choice-s">{c.sub}</span>}</span>
              <span className={`rdo-mark${q.multi ? ' sq' : ''}${on(i) ? ' on' : ''}`} aria-hidden>{on(i) && <CheckIcon />}</span>
            </button>
          ))}</div>
        )}
        <button type="button" className="rdo-freebtn nw m-land m-press" style={d(60 + n * 60)} aria-expanded={freeShown}
          onClick={() => setFreeOpen((v) => ({ ...v, [freeKey]: !freeShown }))}>{t('rdo.free')}</button>
        {freeShown && (
          <div className="rdo-free m-in-up">
            <label htmlFor="rdo-free-input">{t('rdo.free.label')}</label>
            <div className="rdo-free-row">
              <input id="rdo-free-input" placeholder={t('rdo.free.ph')} value={cur.note} maxLength={MAX_NOTE_CHARS} onChange={(e) => answer({ note: e.target.value })} />
              <button type="button" className="rdo-btn blue nw m-press" disabled={!cur.note.trim()} onClick={() => go(false)}>{t('rdo.free.send')}</button>
            </div>
            <p className="rdo-hint">{t('rdo.free.hint')}</p>
          </div>
        )}
        <div className="rdo-qact m-land" style={d(120 + n * 60)}>
          <button type="button" className="rdo-btn blue lg nw m-press" disabled={!answered} onClick={() => go(false)}>{qi + 1 >= MAX_QUESTIONS ? t('rc.getPlan') : t('rc.next')}</button>
          <button type="button" className="rdo-btn ghost nw" onClick={() => go(true)}>{t('rc.skip')}</button>
        </div>
      </div>
    )
  } else if (step === 'thinking') {
    // 답을 모아 루틴 만드는 중 — 몇 개를 보는지 + 근거 요약(목업 05)은 무대 아래 한 줄로
    const scope = scopeOf(planned), n = scope.newOnly ? 0 : scope.routineIds?.length ?? routines.length
    body = <>
      {waitStage(t('rdo.wait.plan'))}
      <p className="rdo-hint rdo-wait-meta">{n ? t('rc.thinkingN', { n }) : t('rc.thinking')} · {t('rc.thinkingMeta', { w: logWeeks, a: planned.filter((x) => !x.skipped).length })}</p>
    </>
  } else if (step === 'failed') {
    body = failCard('plan', planWhy, 'rc.failed', 'rc.failedSub')
  }

  // 유지 제안은 서비스가 걸러 낸다(사용자는 바꾸려고 들어왔다 — "바꿀 게 없어요"는 보이지 않는다)
  const summary = (p: Proposal) => {
    if (p.operation === 'keep') return ''
    if (p.operation === 'delete') return t('rc.sum.delete')
    if (p.operation === 'create') return t('rc.sum.create', { n: p.exercises?.length ?? 0, sets: (p.exercises ?? []).reduce((x, e) => x + e.targetSets, 0) })
    // 목업 05: "운동 1개 교체 · 무게 조정 2"처럼 무엇이 바뀌는지
    const before = routines.find((r) => r.id === p.routineId)
    const rows = diffRoutine(before?.exercises, p.exercises)
    const ins = rows.filter((r) => r.kind === 'in').length, outs = rows.filter((r) => r.kind === 'out').length, chg = rows.filter((r) => r.kind === 'chg').length
    const swap = Math.min(ins, outs)
    const parts = [swap && t('rc.sum.swap', { n: swap }), ins - swap && t('rc.sum.add', { n: ins - swap }), outs - swap && t('rc.sum.remove', { n: outs - swap }), chg && t('rc.sum.adjust', { n: chg }), !!before && !!p.name && p.name !== before.name && t('rc.sum.rename')].filter(Boolean)
    return parts.join(' · ')
  }
  const pill = (op: Proposal['operation']) => <span className={`rc-pill nw ${op}`}>{t(`rc.op.${op}` as 'rc.op.keep')}</span>

  if (step === 'detail' && open !== null) {
    const p = proposals[open], before = routines.find((r) => r.id === p.routineId)
    const rows = p.operation === 'delete' ? diffRoutine(before?.exercises, []) : diffRoutine(before?.exercises, p.exercises)
    // 맨몸 운동(0kg)은 무게 대신 "맨몸"(목업 05)
    const load = (e: RoutineExercise) => (e.targetWeight === 0 && exercises.find((x) => x.id === e.exerciseId)?.equipment === 'bodyweight' ? equipLabel('bodyweight') : fmtWeight(e.targetWeight))
    const fmt = (e?: RoutineExercise) => (e ? `${e.targetSets} × ${e.targetReps} · ${load(e)}` : '')
    const update = (exercisesNext: RoutineExercise[]) => setProposals((list) => list.map((x, i) => (i === open ? { ...x, exercises: exercisesNext } : x)))
    const editable = p.operation === 'update' || p.operation === 'create'
    const after = p.exercises ?? []
    const put = (ex: Exercise) => { update(edit === 'add' ? addExerciseTo(after, ex, sessions) : swapExerciseIn(after, edit as number, ex, sessions)); setEdit(null) }
    const createAndPut = async (draft: { name: string; muscle: Muscle; equipment: Equipment }) => {
      const ex: Exercise = { name: draft.name, muscle: draft.muscle, equipment: draft.equipment, incrementKg: incrementFor(draft.muscle, false, draft.equipment) }
      ex.id = await addExercise(ex)
      put(ex)
    }
    // 새 루틴은 운동이 하나는 남아야 한다(빈 루틴은 적용 검증에서 막힘)
    const canUndo = (kind: string) => kind !== 'same' && (p.operation === 'update' || (p.operation === 'create' && after.length > 1))
    return (
      <div className="rc rdo-coach">
        <div className="rdo-chead">
          <button type="button" className="rdo-icon m-press" aria-label={t('common.back')} onClick={() => navigate(-1)}><BackIcon /></button>
          <h1 className="ell">{p.name ?? routineName(p.routineId)}</h1>
          {pill(p.operation)}
        </div>
        {p.operation !== 'keep' && <div className="rc-diff m-land">{rows.map((r) => (
          <div key={`${r.kind}${r.exerciseId}`} className={`rc-dr ${r.kind}${r.perSet ? ' perset' : ''}`}>
            <span className="sym">{r.kind === 'chg' ? changeSym(r.before!, r.after!) : ({ same: '·', out: '−', in: '+' } as const)[r.kind]}</span>
            <span className="nm">{name(r.exerciseId)}{r.perSet && <span className="rc-perset">{t('rc.detail.perSet')}</span>}</span>
            <span className="val">{r.kind === 'chg' ? (() => { const rest = r.before!.restSeconds !== r.after!.restSeconds; const v = (e: RoutineExercise) => fmt(e) + (rest ? ` · ${t('rc.detail.rest', { n: e.restSeconds })}` : ''); return <><s>{v(r.before!)}</s> {v(r.after!)}</> })() : fmt(r.after ?? r.before)}</span>
            {canUndo(r.kind) && <button type="button" className="rc-x" aria-label={`${t('rc.detail.undo')} · ${name(r.exerciseId)}`} onClick={() => update(revertRow(p.exercises ?? [], r))}>✕</button>}
          </div>
        ))}</div>}
        {editable && <div className="rc-edit">
          <button type="button" className="small m-press" onClick={() => setEdit('which')}><span aria-hidden="true">⇄</span> {t('rc.detail.swap')}</button>
          <button type="button" className="small m-press" onClick={() => setEdit('add')}><span aria-hidden="true">＋</span> {t('rc.detail.add')}</button>
        </div>}
        <section className="hw-ai m-land" style={d(60)}><div className="h">{!p.local && <span className="ai-tag">AI</span>}{t(p.local ? 'rc.fb.why' : 'rc.detail.why')}</div><p>{p.reason}</p></section>
        <div className="rdo-foot one"><button type="button" className="rdo-btn navy lg nw m-press" onClick={() => navigate(-1)}>{t('rc.detail.done')}</button></div>
        {edit === 'which' && (
          <div className="sheet-backdrop" onClick={() => setEdit(null)}>
            <div className="sheet" role="dialog" aria-modal="true" aria-label={t('rc.swap.which')} onClick={(e) => e.stopPropagation()}>
              <div className="sheet-handle" />
              <div className="title-lg" style={{ marginBottom: 10 }}>{t('rc.swap.which')}</div>
              {after.map((e) => (
                <button type="button" key={e.exerciseId} className="rc-pick" style={{ width: '100%', marginBottom: 8 }} onClick={() => setEdit(e.exerciseId)}>
                  <b style={{ flex: 1 }}>{name(e.exerciseId)}</b><span className="rc-chev" aria-hidden="true">›</span>
                </button>
              ))}
              <button className="ghost block" style={{ color: 'var(--muted)', fontWeight: 700 }} onClick={() => setEdit(null)}>{t('fh.cancel')}</button>
            </div>
          </div>
        )}
        {(edit === 'add' || typeof edit === 'number') && (
          <ExercisePicker title={edit === 'add' ? t('rc.detail.add') : t('rc.swap.title', { name: name(edit) })} catalog={exercises}
            excludeIds={new Set(after.map((e) => e.exerciseId))} onPick={put} onClose={() => setEdit(null)} onCreate={(d) => void createAndPut(d)} />
        )}
      </div>
    )
  }

  if (step === 'list') {
    // 제안 목록(캔버스 isPlan): 카드가 차례로 내려앉고, 아래엔 고쳐줘 · 적용
    const count = [...checked].filter((i) => proposals[i]?.operation !== 'keep').length
    const openIt = (i: number) => { setMerged(null); setOpen(i); setStep('detail') }
    body = (
      <div className="rdo-plan">
        <h2 className="rdo-q">{t('rc.list')}</h2>
        <p className="rdo-q rdo-qsub" style={{ animationDelay: '40ms' }}>{t('rc.listSub')}</p>
        {error && <p className="ss-error" role="alert">{error}</p>}
        {proposals.map((p, i) => {
          const keep = p.operation === 'keep', on = checked.has(i)
          const items = p.operation === 'update' || p.operation === 'create' ? p.exercises ?? [] : []
          return (
            <div key={i} className={`rdo-pcard m-land${on ? ' sel' : ''}${keep ? ' keep' : ''}`} style={d(60 + i * 60)} role="button" tabIndex={0} onClick={() => { if (!keep) openIt(i) }}
              onKeyDown={(e) => { if (!keep && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openIt(i) } }}>
              <div className="top">
                {keep ? <span className="ss-ck" style={{ visibility: 'hidden' }} /> : <button type="button" role="checkbox" aria-checked={on} aria-label={p.name ?? routineName(p.routineId)} className="ss-ckbtn" onClick={(e) => { e.stopPropagation(); setChecked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n }) }}><span className={`ss-ck${on ? ' on blue' : ''}`}>{on ? '✓' : ''}</span></button>}
                <b className="ell nm">{p.name ?? routineName(p.routineId)}</b>
                {p.operation === 'create' && !p.local && <span className="ai-tag">AI</span>}
                {pill(p.operation)}
                {!keep && <span className="rc-chev" aria-hidden="true"><ChevIcon size={14} /></span>}
              </div>
              <span className="ell sub">{summary(p)}</span>
              {items.length > 0 && <div className="items">{items.map((e) => <span key={e.exerciseId} className="nw">{name(e.exerciseId)} <span className="num">{e.targetSets}×{e.targetReps}</span></span>)}</div>}
            </div>
          )
        })}
      </div>
    )
    foot = (
      <div className="rdo-foot">
        <button type="button" className="rdo-btn line lg nw m-press" disabled={working} onClick={() => revisit(0)}>{t('rdo.revise')}</button>
        <button type="button" className="rdo-btn blue lg nw m-press" disabled={count === 0 || working} onClick={() => void apply()}>{t('rc.applyN', { n: count })}</button>
      </div>
    )
  }

  return (
    <div className="rc rdo-coach">
      {header}
      {progress}
      <div className="rdo-body">{body}</div>
      {foot}
    </div>
  )
}
