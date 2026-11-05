import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
import { useAIReady } from '../home/useAIReady'
import { weeks } from '../home/homeData'
import { StatusChip, type ChipKind } from '../components/rd/ui'
import { pickLoader } from '../components/rd/loaderPick'
import { AIWaitStage, SLOW_AT } from './AIWait'
import { AlertIcon, ChevIcon, CloseIcon } from './rdoParts'
import { addExerciseTo, swapExerciseIn, diffRoutine, revertRow, toAction, type Answers, type Proposal, type RoutineFx, type Target } from './plan'
import './routine-change.css'
import '../styles/rd-routines.css'
import '../home/home-widgets.css'

type QStep = 'q1' | 'q2' | 'q3' | 'qNew'
type Step = QStep | 'thinking' | 'failed' | 'list' | 'detail'
const KEY: Record<QStep, MsgKey> = { q1: 'rdo.k.scope', q2: 'rdo.k.degree', q3: 'rdo.k.week', qNew: 'rdo.k.goal' }
const NOTE: Record<QStep, number> = { q1: 0, q2: 1, q3: 2, qNew: 3 }
const d = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties
/** 질문 선택지 한 줄 — 0.06초 간격으로 내려앉고, 뜨는 순간부터 누를 수 있다 */
function Choice({ label, sub, on, i, onClick }: { label: string; sub: string; on: boolean; i: number; onClick: () => void }) {
  return (
    <button type="button" className={`rdo-choice m-land m-press${on ? ' on' : ''}`} style={d(60 + i * 60)} aria-pressed={on} onClick={onClick}>
      <span className="rdo-choice-t"><span className="ell rdo-choice-l">{label}</span>{sub && <span className="ell rdo-choice-s">{sub}</span>}</span>
      <ChevIcon />
    </button>
  )
}

/**
 * AI 루틴 코치(캔버스 AICoach.dc.html) — 실제 흐름은 루틴 변경(목업 05). 사용자가 눌러야 시작한다.
 * 앱에 고정된 질문(2~4개)은 기다림 없이 바로 이어지고(가짜 대기 없음), AI 호출은 마지막 답 뒤 한 번 —
 * 그 동안만 대기 무대(실제 경과 초·20초 느림 안내·취소, 60초 제한은 AgentService 그대로)를 보여 준다.
 * 고른 답은 위쪽 칩 줄로 합쳐지고, 칩을 누르면 그 질문으로 돌아간다.
 * 제안 → 상세 전후 비교(변경 하나씩 빼기) → 삭제 확인 → 적용(Hermes trusted 실행기 — 삭제=보관, 운동 기록은 지우지 않는다).
 */
export default function RoutineChange({ provider = nativeProvider }: { provider?: Provider }) {
  const ready = useAIReady(provider)
  const navigate = useNavigate()
  const routines = useLiveQuery(listRoutines, [], [] as Routine[])
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const exercises = useLiveQuery(listExercises, [], [])
  const [step, setStep] = useState<Step>('q1')
  const [a, setA] = useState<Answers>({ target: 'all', picked: [], notes: [] })
  const [freeOpen, setFreeOpen] = useState<Partial<Record<QStep, boolean>>>({})
  // 직접 쓴 답으로 넘어간 질문(칩에 그 글을 보여 준다)
  const [freeSent, setFreeSent] = useState<Partial<Record<QStep, boolean>>>({})
  // 답한 질문(칩 줄) · 방금 합쳐진 칩
  const [answered, setAnswered] = useState<QStep[]>([])
  const [merged, setMerged] = useState<QStep | null>(null)
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [open, setOpen] = useState<number | null>(null)
  // 상세에서 사용자가 직접 고치기(목업 05): 'add' = 운동 추가, 숫자 = 바꿀 운동 id, 'which' = 바꿀 운동 고르는 중
  const [edit, setEdit] = useState<'add' | 'which' | number | null>(null)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [fail, setFail] = useState<'timeout' | 'cancelled' | 'other'>('other')
  // 대기: 시작 시각·지금(실제 경과 초)·"계속 기다리기"·이번 로딩 장면
  const [wait, setWait] = useState({ start: 0, now: 0, keep: false, loader: -1 })
  const svc = useRef<AgentService | null>(null)
  const run = useRef(0) // 취소·되돌아가기로 버려진 요청의 결과는 무시한다

  useEffect(() => () => { run.current++; svc.current?.dispose() }, [])
  useEffect(() => {
    if (step !== 'thinking') return
    const id = setInterval(() => setWait((w) => ({ ...w, now: Date.now() })), 250)
    return () => clearInterval(id)
  }, [step])

  const name = (id: number) => exName(exercises.find((e) => e.id === id)?.name ?? t('history.exercise.fallback'))
  const routineName = (id?: number) => routines.find((r) => r.id === id)?.name ?? ''
  const newbie = sessions.length < 4
  const perWeek = useMemo(() => Math.round(weeks(sessions, new Date(), 8).reduce((x, w) => x + w.days, 0) / 8), [sessions])
  const stepsFor = (x: Answers): QStep[] => ['q1', ...(x.target === 'new' ? [] : ['q2' as QStep]), 'q3', ...(newbie ? ['qNew' as QStep] : [])]
  const steps = stepsFor(a)
  const qIndex = steps.indexOf(step as QStep)
  const elapsed = Math.max(0, Math.floor((wait.now - wait.start) / 1000))
  const slow = step === 'thinking' && elapsed >= SLOW_AT && !wait.keep
  const chip: ChipKind = !ready ? 'off' : step === 'thinking' ? (slow ? 'slow' : 'wait') : step === 'failed' ? 'fail' : 'ok'

  const header = (
    <div className="rdo-chead">
      <button type="button" className="rdo-icon m-press" aria-label={t('rc.close')} onClick={() => navigate('/routines')}><CloseIcon /></button>
      <h1 className="ell">{t('rdo.coach.title')}</h1>
      <StatusChip kind={chip} label={t(`rdo.chip.${chip}` as MsgKey)} />
    </div>
  )

  if (!ready) return (
    <div className="rc rdo-coach">{header}
      <p className="rdo-csub">{t('rc.needAI')}</p>
      <div className="rdo-stack"><Link className="rdo-btn blue lg nw" to="/settings">{t('rc.connect')}</Link><Link className="rdo-btn line lg nw" to="/routines">{t('tabbar.routines')}</Link></div>
    </div>
  )

  const set = (patch: Partial<Answers>) => setA((v) => ({ ...v, ...patch }))
  const note = (i: number, text: string) => setA((v) => { const notes = [...v.notes]; notes[i] = text; return { ...v, notes } })

  /** 지금 질문에 답하고 다음으로(마지막이면 AI에 요청). 고른 답은 위 칩 줄로 합쳐진다. */
  function answer(patch: Partial<Answers> = {}, viaFree = false) {
    const cur = step as QStep
    const next = { ...a, ...patch }
    const list = stepsFor(next), i = list.indexOf(cur)
    setA(next); setAnswered(list.slice(0, i + 1)); setMerged(cur)
    setFreeSent((v) => ({ ...v, [cur]: viaFree })); setFreeOpen((v) => ({ ...v, [cur]: false }))
    if (i < list.length - 1) setStep(list[i + 1]); else void plan(next)
  }
  /** 칩을 누르면 그 질문으로 돌아간다(기다리는 중이면 요청을 버린다). */
  function revisit(s: QStep) {
    if (step === 'thinking') { run.current++; svc.current?.cancel(); setWorking(false) }
    setMerged(null); setStep(s)
  }
  function cancelWait() {
    run.current++; svc.current?.cancel(); setWorking(false)
    setFail('cancelled'); setStep('failed')
  }

  async function plan(x: Answers = a) {
    if (working) return
    const id = ++run.current
    const start = Date.now()
    setWorking(true); setStep('thinking'); setError('')
    setWait((w) => ({ start, now: start, keep: false, loader: pickLoader(w.loader) })) // 기다릴 때마다 직전과 다른 장면
    const service = new AgentService(provider)
    svc.current = service
    try {
      const ctx = await collectAgentContext()
      if (id !== run.current) return
      const out = await service.planRoutines(ctx, { ...x, notes: x.notes.filter(Boolean) })
      if (id !== run.current) return
      setProposals(out)
      setChecked(new Set(out.map((p, i) => (p.operation === 'keep' ? -1 : i)).filter((i) => i >= 0)))
      setStep('list'); clearAIError()
    } catch (e) {
      if (id !== run.current) return
      recordAIError('routines', e)
      setFail(e instanceof Error && e.message === 'TIMEOUT' ? 'timeout' : 'other'); setStep('failed')
    } finally {
      if (id === run.current) setWorking(false)
      service.dispose()
      if (svc.current === service) svc.current = null
    }
  }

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
        const preview = await prepareAgentAction(toAction(p)!)
        try { await executeAgentAction(preview.id); done++ } catch (e) { cancelAgentAction(preview.id); throw e }
      }
      const applied: RoutineFx = { n: done, prev, updated: chosen.flatMap(({ p }) => (p.operation === 'update' && p.routineId !== undefined ? [p.routineId] : [])), deleted: chosen.flatMap(({ p }) => (p.operation === 'delete' && p.routineId !== undefined ? [p.routineId] : [])) }
      navigate('/routines', { state: { rcApplied: applied } })
    } catch { setError(t('rc.applyFailed')) }
    finally { setWorking(false) }
  }

  // ── 칩 줄에 보일 답 ──
  const valueOf = (s: QStep): string => {
    const n = (a.notes[NOTE[s]] ?? '').trim()
    if (freeSent[s] && n) return n
    if (s === 'q1') return a.target === 'pick' ? `${t('rc.opt.pick')} · ${a.picked.length}` : t(a.target === 'new' ? 'rc.opt.new' : 'rc.opt.all')
    const parts = s === 'q2' ? (a.degree ? [t(a.degree === 'light' ? 'rc.opt.light' : 'rc.opt.small')] : [])
      : s === 'q3' ? [...(a.perWeek ? [t('rdo.v.perWeek', { n: a.perWeek })] : []), ...(a.focus ?? []).map((f) => t(`rc.focus.${f}` as MsgKey))]
        : [...(a.goal ? [t(`rc.goal.${a.goal}` as MsgKey)] : []), ...(a.minutes ? [t('rdo.v.min', { n: a.minutes })] : [])]
    return parts.join(' · ') || n || t('rdo.v.skipped')
  }
  const shown = answered.filter((s) => steps.includes(s))
  const progress = (
    <div className="rdo-prog">
      <div className="rdo-bars" aria-hidden>{steps.map((s) => <span key={s} className={answered.includes(s) ? 'done' : s === step ? 'cur' : ''} />)}</div>
      <div className="rdo-answers">
        {shown.length === 0 ? <span className="ell rdo-answers-empty">{t('rdo.answers.empty')}</span>
          : shown.map((s) => {
            const k = t(KEY[s]), v = valueOf(s)
            return (
              <button type="button" key={s} className={`rdo-ans nw m-press${merged === s ? ' rdo-merge' : ''}`} aria-label={t('rdo.answers.aria', { k, v })}
                disabled={working && step !== 'thinking'} onClick={() => revisit(s)}>
                <span className="k">{k}</span><span className="v">{v}</span>
              </button>
            )
          })}
      </div>
    </div>
  )

  // ── 질문 조립: 문장 → 선택지가 0.06초 간격으로 자리 잡고, 뜨는 순간부터 누를 수 있다 ──
  const qHead = (title: string, sub: string) => (
    <>
      <span className="nw num rdo-qnum">{t('rdo.qNum', { n: qIndex + 1, total: steps.length })}</span>
      <h2 className="rdo-q">{title}</h2>
      <p className="rdo-q rdo-qsub" style={{ animationDelay: '40ms' }}>{sub}</p>
    </>
  )
  const freeBlock = (cur: QStep, delay: number, canSend = true) => {
    const i = NOTE[cur], text = a.notes[i] ?? ''
    return (
      <>
        <button type="button" className="rdo-freebtn nw m-land m-press" style={d(delay)} aria-expanded={!!freeOpen[cur]} onClick={() => setFreeOpen((v) => ({ ...v, [cur]: !v[cur] }))}>{t('rdo.free')}</button>
        {freeOpen[cur] && (
          <div className="rdo-free m-in-up">
            <label htmlFor={`rdo-free-${cur}`}>{t('rdo.free.label')}</label>
            <div className="rdo-free-row">
              <input id={`rdo-free-${cur}`} placeholder={t('rdo.free.ph')} value={text} maxLength={200} onChange={(e) => note(i, e.target.value)} />
              <button type="button" className="rdo-btn blue nw m-press" disabled={!text.trim() || !canSend} onClick={() => answer({}, true)}>{t('rdo.free.send')}</button>
            </div>
            <p className="rdo-hint">{t('rc.freeHint')}</p>
          </div>
        )}
      </>
    )
  }
  const chips = (list: [string, string][], value: string | string[] | undefined, onPick: (v: string) => void, delay: number) => (
    <div className="rc-chips m-land" style={d(delay)}>{list.map(([v, label]) => { const on = Array.isArray(value) ? value.includes(v) : value === v; return <button type="button" key={v} className={`chip nw${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPick(v)}>{label}</button> })}</div>
  )
  const isLast = qIndex === steps.length - 1
  const qActions = (delay: number) => (
    <div className="rdo-qact m-land" style={d(delay)}>
      <button type="button" className="rdo-btn blue lg nw m-press" onClick={() => answer()}>{isLast ? t('rc.getPlan') : t('rc.next')}</button>
      <button type="button" className="rdo-btn ghost nw" onClick={() => answer()}>{t('rc.skip')}</button>
    </div>
  )
  const was = (s: QStep) => answered.includes(s)

  let body: React.ReactNode = null
  let foot: React.ReactNode = null
  if (step === 'q1') body = (
    <div key="q1" className="rdo-qwrap">
      {qHead(t('rc.q1'), t('rc.q1.sub'))}
      <div className="rdo-choices">
        <Choice label={t('rc.opt.all')} sub={t('rc.opt.allSub', { n: routines.length })} on={was('q1') && a.target === 'all'} i={0} onClick={() => answer({ target: 'all' })} />
        <Choice label={t('rc.opt.pick')} sub={t('rc.opt.pickSub')} on={a.target === 'pick'} i={1} onClick={() => set({ target: 'pick' })} />
        {a.target === 'pick' && (
          <div className="rc-picks">
            {routines.map((r) => { const on = a.picked.includes(r.id!); return <button type="button" key={r.id} className={`rc-pick${on ? ' on' : ''}`} aria-pressed={on} onClick={() => set({ picked: on ? a.picked.filter((x) => x !== r.id) : [...a.picked, r.id!] })}><span className={`ss-ck${on ? ' on blue' : ''}`}>{on ? '✓' : ''}</span><b className="ell">{r.name}</b></button> })}
            <button type="button" className="rdo-btn blue nw m-press" disabled={a.picked.length === 0} onClick={() => answer()}>{t('rc.next')}</button>
          </div>
        )}
        <Choice label={t('rc.opt.new')} sub={t('rc.opt.newSub')} on={was('q1') && a.target === 'new'} i={2} onClick={() => answer({ target: 'new' as Target })} />
      </div>
      {freeBlock('q1', 240, !(a.target === 'pick' && a.picked.length === 0))}
    </div>
  )
  else if (step === 'q2') body = (
    <div key="q2" className="rdo-qwrap">
      {qHead(t('rc.q2'), t('rc.q2.sub'))}
      <div className="rdo-choices">
        <Choice label={t('rc.opt.light')} sub={t('rc.opt.lightSub')} on={was('q2') && a.degree === 'light'} i={0} onClick={() => answer({ degree: 'light' })} />
        <Choice label={t('rc.opt.small')} sub={t('rc.opt.smallSub')} on={was('q2') && a.degree === 'small'} i={1} onClick={() => answer({ degree: 'small' })} />
      </div>
      {freeBlock('q2', 180)}
    </div>
  )
  else if (step === 'q3') body = (
    <div key="q3" className="rdo-qwrap">
      {qHead(t('rc.q3'), perWeek > 0 ? t('rc.q3.sub', { n: perWeek }) : t('rc.q3.sub0'))}
      {chips([['2', '2'], ['3', '3'], ['4', '4'], ['5+', '5+']], a.perWeek, (v) => set({ perWeek: a.perWeek === v ? undefined : v }), 60)}
      <h3 className="rc-h3 m-land" style={d(120)}>{t('rc.q3b')}</h3>
      {chips([['core', t('rc.focus.core')], ['legs', t('rc.focus.legs')], ['shoulder', t('rc.focus.shoulder')], ['arms', t('rc.focus.arms')], ['none', t('rc.focus.none')]], a.focus, (v) => set({ focus: (a.focus ?? []).includes(v) ? (a.focus ?? []).filter((x) => x !== v) : [...(a.focus ?? []), v] }), 180)}
      {freeBlock('q3', 240)}
      {qActions(300)}
    </div>
  )
  else if (step === 'qNew') body = (
    <div key="qNew" className="rdo-qwrap">
      {qHead(t('rc.qGoal'), t('rc.q3.sub0'))}
      {chips([['strength', t('rc.goal.strength')], ['size', t('rc.goal.size')], ['fit', t('rc.goal.fit')]], a.goal, (v) => set({ goal: v }), 60)}
      <h3 className="rc-h3 m-land" style={d(120)}>{t('rc.qMin')}</h3>
      {chips([['30', '30'], ['45', '45'], ['60', '60'], ['90', '90']], a.minutes, (v) => set({ minutes: v }), 180)}
      {qActions(240)}
    </div>
  )
  else if (step === 'thinking') body = (
    <AIWaitStage label={t('rdo.wait.plan')} elapsed={elapsed} loader={Math.max(0, wait.loader)} slow={slow}
      onKeep={() => setWait((w) => ({ ...w, keep: true }))} onCancel={cancelWait} />
  )
  else if (step === 'failed') body = (
    <div className="rdo-failwrap" role="alert">
      <div className="rdo-fail">
        <span className="rdo-fail-t"><AlertIcon /><span>{fail === 'cancelled' ? t('rdo.fail.cancelledTitle') : fail === 'timeout' ? t('rdo.fail.title') : t('rc.failed')}</span></span>
        <span className="rdo-fail-m">{fail === 'cancelled' ? t('rdo.fail.cancelled') : fail === 'timeout' ? t('rdo.fail.timeout') : t('rc.failedSub')}</span>
      </div>
      <button type="button" className="rdo-btn blue lg nw m-press" onClick={() => void plan()}>{t('rc.retry')}</button>
      <button type="button" className="rdo-btn line lg nw m-press" onClick={() => navigate('/routines')}>{t('rdo.manual')}</button>
    </div>
  )

  const summary = (p: Proposal) => {
    if (p.operation === 'keep') return t('rc.sum.keep')
    if (p.operation === 'delete') return t('rc.sum.delete')
    const before = routines.find((r) => r.id === p.routineId)?.exercises
    const n = diffRoutine(before, p.exercises).filter((r) => r.kind !== 'same').length
    return t('rc.sum.changes', { n })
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
        <div className="rc-qhead"><button className="backbtn" aria-label={t('common.back')} onClick={() => setStep('list')}>‹</button><b className="rc-dtitle">{p.name ?? routineName(p.routineId)}</b>{pill(p.operation)}</div>
        {p.operation !== 'keep' && <div className="rc-diff m-rise">{rows.map((r) => (
          <div key={`${r.kind}${r.exerciseId}`} className={`rc-dr ${r.kind}`}>
            <span className="sym">{({ same: '·', chg: '↑', out: '−', in: '+' } as const)[r.kind]}</span>
            <span className="nm">{name(r.exerciseId)}</span>
            <span className="val">{r.kind === 'chg' ? <><s>{fmt(r.before)}</s> {fmt(r.after)}</> : fmt(r.after ?? r.before)}</span>
            {canUndo(r.kind) && <button type="button" className="rc-x" aria-label={`${t('rc.detail.undo')} · ${name(r.exerciseId)}`} onClick={() => update(revertRow(p.exercises ?? [], r))}>✕</button>}
          </div>
        ))}</div>}
        {editable && <div className="rc-edit">
          <button type="button" className="small m-press" onClick={() => setEdit('which')}><span aria-hidden="true">⇄</span> {t('rc.detail.swap')}</button>
          <button type="button" className="small m-press" onClick={() => setEdit('add')}><span aria-hidden="true">＋</span> {t('rc.detail.add')}</button>
        </div>}
        <section className="hw-ai m-rise" style={d(60)}><div className="h"><span className="ai-tag">AI</span>{t('rc.detail.why')}</div><p>{p.reason}</p></section>
        <div className="rc-foot"><button className="dark block m-press" onClick={() => setStep('list')}>{t('rc.detail.done')}</button></div>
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
    body = (
      <div className="rdo-plan">
        <h2 className="rdo-q">{t('rc.list')}</h2>
        <p className="rdo-q rdo-qsub" style={{ animationDelay: '40ms' }}>{t('rc.listSub')}</p>
        {error && <p className="ss-error" role="alert">{error}</p>}
        {proposals.map((p, i) => {
          const keep = p.operation === 'keep', on = checked.has(i)
          const items = p.operation === 'update' || p.operation === 'create' ? p.exercises ?? [] : []
          const openIt = () => { if (!keep) { setOpen(i); setStep('detail') } }
          return (
            <div key={i} className={`rdo-pcard m-land${on ? ' sel' : ''}${keep ? ' keep' : ''}`} style={d(60 + i * 60)} role="button" tabIndex={0} onClick={openIt}
              onKeyDown={(e) => { if (!keep && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openIt() } }}>
              <div className="top">
                {keep ? <span className="ss-ck" style={{ visibility: 'hidden' }} /> : <button type="button" role="checkbox" aria-checked={on} aria-label={p.name ?? routineName(p.routineId)} className="ss-ckbtn" onClick={(e) => { e.stopPropagation(); setChecked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n }) }}><span className={`ss-ck${on ? ' on blue' : ''}`}>{on ? '✓' : ''}</span></button>}
                <b className="ell nm">{p.name ?? routineName(p.routineId)}</b>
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
        <button type="button" className="rdo-btn line lg nw m-press" disabled={working} onClick={() => { setMerged(null); setStep(steps[0]) }}>{t('rdo.revise')}</button>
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
