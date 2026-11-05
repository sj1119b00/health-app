import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, listAllSessions, listExercises, addExercise } from '../repo'
import type { Equipment, Exercise, Muscle, Routine, RoutineExercise, Session } from '../types'
import { incrementFor } from '../types'
import ExercisePicker from '../components/ExercisePicker'
import { clearAIError, recordAIError } from '../ai/lastError'
import { equipLabel } from '../i18n/labels'
import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight } from '../lib/weight'
import { appConfirm } from '../lib/dialog'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { collectAgentContext } from '../agent/facts'
import { prepareAgentAction, executeAgentAction, cancelAgentAction } from '../agent/actions'
import { useAIStatus } from '../home/useAIReady'
import { MAX_NOTE_CHARS, MAX_QUESTIONS, addExerciseTo, swapExerciseIn, diffRoutine, revertRow, scopeOf, toAction, turnsKey, type Proposal, type Question, type RoutineFx, type Turn } from './plan'
import './routine-change.css'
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

/** 하단 고정 버튼(주 버튼 + 보조 버튼) */
function Foot({ primary, disabled = false, onPrimary, ghost, onGhost }: { primary: string; disabled?: boolean; onPrimary: () => void; ghost?: string; onGhost?: () => void }) {
  return <div className="rc-foot"><button className="primary block" disabled={disabled} onClick={onPrimary}>{primary}</button>{ghost && <button className="ghost block" style={{ color: 'var(--muted)', fontWeight: 700 }} onClick={onGhost}>{ghost}</button>}</div>
}

/**
 * 루틴 변경(목업 05). 사용자가 눌러야 시작한다 — AI가 먼저 점검을 들이밀지 않는다.
 * 질문은 고정 목록이 아니다: GPT가 내 루틴·기록과 앞 답을 보고 다음 질문을 하나씩 고른다(4~5개).
 * 질문의 버튼은 GPT가 선언만 하고(문구·선택지·여러 개 고르기) 그리는 건 앱이다 — 직접 입력·건너뛰기는 늘 앱이 붙인다.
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
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [open, setOpen] = useState<number | null>(null)
  // 상세에서 사용자가 직접 고치기(목업 05): 'add' = 운동 추가, 숫자 = 바꿀 운동 id, 'which' = 바꿀 운동 고르는 중
  const [edit, setEdit] = useState<'add' | 'which' | number | null>(null)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)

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
    setPlanned(used)
    // 기록 기간(첫 기록 ~ 마지막 기록)을 주 단위로
    const times = sessions.map((s) => Date.parse(s.date)).filter(Number.isFinite)
    setLogWeeks(times.length ? Math.max(1, Math.ceil((Math.max(...times) - Math.min(...times) + 86400000) / (7 * 86400000))) : 0)
    setWorking(true); setOutcome(null); setStep('thinking', replace) // 다시 시도는 실패 화면 자리에서, "충분하다"는 질문 기다리던 자리에서
    try {
      const out = await service.planRoutines(await collectAgentContext(), used)
      if (planning.current?.service !== service) return
      setProposals(out)
      setChecked(new Set(out.map((p, i) => (p.operation === 'keep' ? -1 : i)).filter((i) => i >= 0)))
      setOutcome('list'); clearAIError()
    } catch (e) {
      if (planning.current?.service !== service) return
      recordAIError('routines', e); setOutcome('failed')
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
      recordAIError('routines', e); setAskFailed(key)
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

  if (status !== 'ready') return (
    <div className="rc">
      <div className="topbar"><button className="backbtn" aria-label={t('common.back')} onClick={() => navigate('/routines')}>‹</button><h1 style={{ margin: 0 }}>{t('rc.title')}</h1></div>
      {status === 'checking' ? [0, 1].map((i) => <div key={i} className="hw-skel" style={{ height: 66, marginBottom: 10 }} />)
        : status === 'unsupported' ? <><p className="muted">{t('rc.unsupported')}</p><Link className="primary-link" to="/routines">{t('tabbar.routines')}</Link></>
        : <>
          <p className="muted">{t('rc.needAI')}</p>
          {/* 설정의 AI 항목으로 바로 내려가게 */}
          <div style={{ display: 'grid', gap: 8 }}><Link className="primary-link" to="/settings" state={{ focus: 'ai' }}>{t('rc.connect')}</Link><Link to="/routines">{t('tabbar.routines')}</Link></div>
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
        const preview = await prepareAgentAction(toAction(p)!)
        try { await executeAgentAction(preview.id); done++ } catch (e) { cancelAgentAction(preview.id); throw e }
      }
      const applied: RoutineFx = { n: done, prev, updated: chosen.flatMap(({ p }) => (p.operation === 'update' && p.routineId !== undefined ? [p.routineId] : [])), deleted: chosen.flatMap(({ p }) => (p.operation === 'delete' && p.routineId !== undefined ? [p.routineId] : [])) }
      navigate('/routines', { state: { rcApplied: applied } })
    } catch { setError(t('rc.applyFailed')) }
    finally { setWorking(false) }
  }

  // ── 질문 화면 공용 ──
  const head = (closeIcon: boolean, n?: number) => (
    <div className="rc-qhead">
      <button className="backbtn" aria-label={t(closeIcon ? 'rc.close' : 'common.back')} onClick={closeIcon ? () => navigate('/routines') : () => navigate(-1)}>{closeIcon ? '✕' : '‹'}</button>
      {n !== undefined && <div className="rc-prog"><div className="bar"><span style={{ width: `${(n / MAX_QUESTIONS) * 100}%` }} /></div><span className="n">{t('rc.progress', { n, total: MAX_QUESTIONS })}</span></div>}
    </div>
  )

  if (step === 'q') {
    // GPT가 앞 답을 보고 다음 질문을 고르는 중(또는 못 받음) — 질문 자리에 스켈레톤
    if (!cur) return (
      <div className="rc">{head(qi === 0, qi + 1)}
        {askFailed === basis ? <>
          <div className="rc-empty"><h2 className="rc-title">{t('rc.askFailed')}</h2><p className="rc-sub">{t('rc.askFailedSub')}</p></div>
          <Foot primary={t('rc.retry')} onPrimary={() => setAskFailed(null)} ghost={t('rc.later')} onGhost={() => navigate('/routines')} />
        </> : readyAt === basis ? <>
          {/* GPT가 이 답들로 충분하다고 한 자리(다른 화면에 있다가 돌아온 경우) — 기다리지 않고 제안으로 */}
          <div className="rc-empty"><h2 className="rc-title">{t('rc.readyTitle')}</h2></div>
          <Foot primary={t('rc.getPlan')} onPrimary={() => void plan(turns.slice(0, qi), true)} />
        </> : <>
          <div className="ss-status thinking" role="status"><span className="ss-dots"><i /><i /><i /></span>{t(qi === 0 ? 'rc.askingFirst' : 'rc.asking')}</div>
          <div className="hw-skel" style={{ height: 28, width: '72%', margin: '6px 0 22px' }} />
          {[0, 1, 2].map((i) => <div key={i} className="hw-skel" style={{ height: 60, marginBottom: 10 }} />)}
          <p className="small-muted" style={{ textAlign: 'center', marginTop: 4, textWrap: 'balance', wordBreak: 'keep-all' }}>{t('rc.askingSub')}</p>
        </>}
      </div>
    )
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
      if (qi + 1 >= MAX_QUESTIONS || (!reuse && readyAt === key)) { void plan(prior); return }
      setAskFailed(null)
      setStep('q', false, qi + 1)
    }
    const free = freeOpen[freeKey] || cur.note
      ? <div className="rc-free"><input aria-label={t('rc.free')} placeholder={t('rc.freePh')} value={cur.note} maxLength={MAX_NOTE_CHARS} onChange={(e) => answer({ note: e.target.value })} /><p className="hint">{t('rc.freeHint')}</p></div>
      : <button type="button" className="rc-opt free" onClick={() => setFreeOpen((v) => ({ ...v, [freeKey]: true }))}><span className="rad" /><span className="ot"><b>{t('rc.free')}</b><span>{t('rc.freePh')}</span></span></button>
    const answered = cur.picked.length > 0 || !!cur.note.trim()
    return (
      <div className="rc">{head(qi === 0, qi + 1)}
        <h2 className="rc-title">{q.text}</h2>
        <p className="rc-sub">{[q.sub, q.multi ? t('rc.multi') : ''].filter(Boolean).join(' · ')}</p>
        {compact ? <>
          <div className="rc-chips">{q.choices.map((c, i) => <button type="button" key={i} className={`chip${on(i) ? ' on' : ''}`} aria-pressed={on(i)} onClick={() => toggle(i)}>{c.label}</button>)}</div>
          <div className="rc-opts" style={{ marginTop: 14 }}>{free}</div>
        </> : <div className="rc-opts">
          {q.choices.map((c, i) => (
            <button type="button" key={i} className={`rc-opt${on(i) ? ' on' : ''}`} aria-pressed={on(i)} onClick={() => toggle(i)}>
              {q.multi ? <span className={`ss-ck${on(i) ? ' on blue' : ''}`} aria-hidden="true">{on(i) ? '✓' : ''}</span> : <span className="rad" />}
              <span className="ot"><b>{c.label}</b>{c.sub && <span>{c.sub}</span>}</span>
            </button>
          ))}
          {free}
        </div>}
        <Foot primary={qi + 1 >= MAX_QUESTIONS ? t('rc.getPlan') : t('rc.next')} disabled={!answered} onPrimary={() => go(false)} ghost={t('rc.skip')} onGhost={() => go(true)} />
      </div>
    )
  }
  if (step === 'thinking') {
    const scope = scopeOf(planned), n = scope.newOnly ? 0 : scope.routineIds?.length ?? routines.length
    return (
      <div className="rc">{head(true)}
        {/* 목업 05 "AI 생각 중": 몇 개를 보는지 + 근거 요약, 스켈레톤 행, 안내 */}
        <h2 className="rc-title">{n ? t('rc.thinkingN', { n }) : t('rc.thinking')}</h2>
        <div className="ss-status thinking" role="status"><span className="ss-dots"><i /><i /><i /></span>{t('rc.thinkingMeta', { w: logWeeks, a: planned.filter((x) => !x.skipped).length })}</div>
        {[0, 1, 2].map((i) => <div key={i} className="hw-skel" style={{ height: 66, marginBottom: 10 }} />)}
        <p className="small-muted" style={{ textAlign: 'center', marginTop: 4 }}>{t('rc.thinkingSub')}</p>
      </div>
    )
  }
  if (step === 'failed') return (
    <div className="rc">{head(true)}
      <div className="rc-empty"><h2 className="rc-title">{t('rc.failed')}</h2><p className="rc-sub">{t('rc.failedSub')}</p></div>
      <Foot primary={t('rc.retry')} onPrimary={() => void plan(planned, true)} ghost={t('rc.later')} onGhost={() => navigate('/routines')} />
    </div>
  )

  const summary = (p: Proposal) => {
    if (p.operation === 'keep') return t('rc.sum.keep')
    if (p.operation === 'delete') return t('rc.sum.delete')
    if (p.operation === 'create') return t('rc.sum.create', { n: p.exercises?.length ?? 0, sets: (p.exercises ?? []).reduce((x, e) => x + e.targetSets, 0) })
    // 목업 05: "운동 1개 교체 · 무게 조정 2"처럼 무엇이 바뀌는지
    const rows = diffRoutine(routines.find((r) => r.id === p.routineId)?.exercises, p.exercises)
    const ins = rows.filter((r) => r.kind === 'in').length, outs = rows.filter((r) => r.kind === 'out').length, chg = rows.filter((r) => r.kind === 'chg').length
    const swap = Math.min(ins, outs)
    const parts = [swap && t('rc.sum.swap', { n: swap }), ins - swap && t('rc.sum.add', { n: ins - swap }), outs - swap && t('rc.sum.remove', { n: outs - swap }), chg && t('rc.sum.adjust', { n: chg })].filter(Boolean)
    return parts.length ? parts.join(' · ') : t('rc.sum.keep')
  }
  const pill = (op: Proposal['operation']) => <span className={`rc-pill ${op}`}>{t(`rc.op.${op}` as 'rc.op.keep')}</span>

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
      <div className="rc">
        <div className="rc-qhead"><button className="backbtn" aria-label={t('common.back')} onClick={() => navigate(-1)}>‹</button><b className="rc-dtitle">{p.name ?? routineName(p.routineId)}</b>{pill(p.operation)}</div>
        {p.operation !== 'keep' && <div className="rc-diff">{rows.map((r) => (
          <div key={`${r.kind}${r.exerciseId}`} className={`rc-dr ${r.kind}`}>
            <span className="sym">{r.kind === 'chg' ? changeSym(r.before!, r.after!) : ({ same: '·', out: '−', in: '+' } as const)[r.kind]}</span>
            <span className="nm">{name(r.exerciseId)}</span>
            <span className="val">{r.kind === 'chg' ? (() => { const rest = r.before!.restSeconds !== r.after!.restSeconds; const v = (e: RoutineExercise) => fmt(e) + (rest ? ` · ${t('rc.detail.rest', { n: e.restSeconds })}` : ''); return <><s>{v(r.before!)}</s> {v(r.after!)}</> })() : fmt(r.after ?? r.before)}</span>
            {canUndo(r.kind) && <button type="button" className="rc-x" aria-label={`${t('rc.detail.undo')} · ${name(r.exerciseId)}`} onClick={() => update(revertRow(p.exercises ?? [], r))}>✕</button>}
          </div>
        ))}</div>}
        {editable && <div className="rc-edit">
          <button type="button" className="small" onClick={() => setEdit('which')}><span aria-hidden="true">⇄</span> {t('rc.detail.swap')}</button>
          <button type="button" className="small" onClick={() => setEdit('add')}><span aria-hidden="true">＋</span> {t('rc.detail.add')}</button>
        </div>}
        <section className="hw-ai"><div className="h"><span className="ai-tag">AI</span>{t('rc.detail.why')}</div><p>{p.reason}</p></section>
        <Foot primary={t('rc.detail.done')} onPrimary={() => navigate(-1)} />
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

  // 제안 목록
  const count = [...checked].filter((i) => proposals[i]?.operation !== 'keep').length
  return (
    <div className="rc">{head(true)}
      <h2 className="rc-title">{t('rc.list')}</h2><p className="rc-sub">{t('rc.listSub')}</p>
      {error && <p className="ss-error" role="alert">{error}</p>}
      <div className="rc-props">{proposals.map((p, i) => {
        const keep = p.operation === 'keep', on = checked.has(i)
        return (
          <div key={i} className={`rc-prow${on ? ' sel' : ''}${keep ? ' keep' : ''}`} role="button" tabIndex={0} onClick={() => { if (!keep) { setOpen(i); setStep('detail') } }}
            onKeyDown={(e) => { if (!keep && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(i); setStep('detail') } }}>
            <div className="top">
              {keep ? <span className="ss-ck" style={{ visibility: 'hidden' }} /> : <button type="button" role="checkbox" aria-checked={on} aria-label={p.name ?? routineName(p.routineId)} className="ss-ckbtn" onClick={(e) => { e.stopPropagation(); setChecked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n }) }}><span className={`ss-ck${on ? ' on blue' : ''}`}>{on ? '✓' : ''}</span></button>}
              <span className="nm">{p.name ?? routineName(p.routineId)}</span>
              {p.operation === 'create' && <span className="ai-tag">AI</span>}
              {pill(p.operation)}
              {!keep && <span className="rc-chev" aria-hidden="true">›</span>}
            </div>
            <div className="sub">{summary(p)}</div>
          </div>
        )
      })}</div>
      <Foot primary={t('rc.applyN', { n: count })} disabled={count === 0 || working} onPrimary={() => void apply()} ghost={t('rc.keepAll')} onGhost={() => navigate('/routines')} />
    </div>
  )
}
