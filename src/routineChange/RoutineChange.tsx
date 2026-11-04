import { useLayoutEffect, useMemo, useState } from 'react'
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
import { usualDaysPerWeek } from '../home/homeData'
import { addExerciseTo, swapExerciseIn, diffRoutine, revertRow, toAction, type Answers, type Proposal, type RoutineFx, type Target } from './plan'
import './routine-change.css'
import '../home/home-widgets.css'

/** 바뀐 운동 표시: 무게(없으면 총 반복)가 오르면 ↑, 내리면 ↓, 같으면 ~ */
function changeSym(b: RoutineExercise, a: RoutineExercise): string {
  const d = a.targetWeight !== b.targetWeight ? a.targetWeight - b.targetWeight : a.targetReps * a.targetSets - b.targetReps * b.targetSets
  return d > 0 ? '↑' : d < 0 ? '↓' : '~'
}

type Step = 'q1' | 'q2' | 'q3' | 'qNew' | 'thinking' | 'failed' | 'list' | 'detail'

/**
 * 루틴 변경(목업 05). 사용자가 눌러야 시작한다 — AI가 먼저 점검을 들이밀지 않는다.
 * 질문(선택지 + 직접 입력) → 루틴별 제안 → 상세 전후 비교(변경 하나씩 빼기) → 삭제 확인 → 적용.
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
  const navStep = (location.state as { rcStep?: Step } | null)?.rcStep ?? 'q1'
  const [a, setA] = useState<Answers>({ target: 'all', picked: [], notes: [] })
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
  const newbie = sessions.length < 4
  const perWeek = useMemo(() => usualDaysPerWeek(sessions, new Date()), [sessions])
  // 생각 중 화면 요약: 기록이 몇 주치인지, 답한 질문 수
  const answered = [a.target, a.degree, a.perWeek, a.focus?.length ? 'f' : undefined, a.goal, a.minutes, ...a.notes.filter(Boolean)].filter(Boolean).length
  const steps: Step[] = ['q1', ...(a.target === 'new' ? [] : ['q2' as Step]), 'q3', ...(newbie ? ['qNew' as Step] : [])]
  const [outcome, setOutcome] = useState<'list' | 'failed' | null>(null)
  const [logWeeks, setLogWeeks] = useState(0) // 생각 중 화면 요약: 기록이 몇 주치인지(요청할 때 계산)
  // 기록에 남은 단계가 지금 화면 상태와 맞지 않으면(새로고침·결과 없음) 처음 질문으로
  const step: Step = (navStep === 'list' || navStep === 'detail') && !proposals.length ? 'q1'
    : navStep === 'detail' && open === null ? 'list'
    : navStep === 'thinking' && !working && !outcome ? (proposals.length ? 'list' : 'q1') : navStep
  /** 앞으로 가는 단계 이동은 기록에 쌓고(뒤로가기 = 이전 단계), 결과 화면 전환(생각 중→목록/실패)은 바꿔 끼운다 */
  const setStep = (next: Step, replace = false) => navigate(location.pathname, { state: { rcStep: next }, replace })
  // AI 결과는 "생각 중" 화면에 있을 때만 그 자리를 결과 화면으로 바꿔 끼운다.
  // 생각 중에 뒤로 가서 질문을 고치고 있으면 화면을 빼앗지 않는다(다시 "제안 받기"로 이어짐).
  useLayoutEffect(() => {
    if (outcome && navStep === 'thinking') navigate(location.pathname, { state: { rcStep: outcome }, replace: true })
  }, [outcome, navStep, navigate, location.pathname])
  const qIndex = steps.indexOf(step)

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

  const set = (patch: Partial<Answers>) => setA((v) => ({ ...v, ...patch }))
  const note = (i: number, text: string) => setA((v) => { const notes = [...v.notes]; notes[i] = text; return { ...v, notes } })
  const next = () => { const i = steps.indexOf(step); if (i < steps.length - 1) setStep(steps[i + 1]); else void plan() }
  const back = () => { const i = steps.indexOf(step); if (i > 0) navigate(-1); else navigate('/routines') }

  async function plan(retry = false) {
    if (working) return
    // 기록 기간(첫 기록 ~ 마지막 기록)을 주 단위로
    const times = sessions.map((s) => Date.parse(s.date)).filter(Number.isFinite)
    setLogWeeks(times.length ? Math.max(1, Math.ceil((Math.max(...times) - Math.min(...times) + 86400000) / (7 * 86400000))) : 0)
    setWorking(true); setOutcome(null); setStep('thinking', retry) // 다시 시도는 실패 화면 자리에서
    const service = new AgentService(provider)
    try {
      const ctx = await collectAgentContext()
      const out = await service.planRoutines(ctx, { ...a, notes: a.notes.filter(Boolean) })
      setProposals(out)
      setChecked(new Set(out.map((p, i) => (p.operation === 'keep' ? -1 : i)).filter((i) => i >= 0)))
      setOutcome('list'); clearAIError()
    } catch (e) { recordAIError('routines', e); setOutcome('failed') }
    finally { setWorking(false); service.dispose() }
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

  // ── 질문 화면 공용 ──
  const head = (closeIcon = false) => (
    <div className="rc-qhead">
      <button className="backbtn" aria-label={t(closeIcon ? 'rc.close' : 'common.back')} onClick={closeIcon ? () => navigate('/routines') : back}>{closeIcon ? '✕' : '‹'}</button>
      {qIndex >= 0 && <div className="rc-prog"><div className="bar"><span style={{ width: `${((qIndex + 1) / steps.length) * 100}%` }} /></div><span className="n">{t('rc.progress', { n: qIndex + 1, total: steps.length })}</span></div>}
    </div>
  )
  const opt = (label: string, sub: string, on: boolean, onClick: () => void) => (
    <button type="button" className={`rc-opt${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}><span className="rad" /><span className="ot"><b>{label}</b>{sub && <span>{sub}</span>}</span></button>
  )
  const free = (key: string, i: number) => freeOpen[key]
    ? <div className="rc-free"><input aria-label={t('rc.free')} placeholder={t('rc.freePh')} value={a.notes[i] ?? ''} maxLength={200} onChange={(e) => note(i, e.target.value)} /><p className="hint">{t('rc.freeHint')}</p></div>
    : <button type="button" className="rc-opt free" onClick={() => setFreeOpen((v) => ({ ...v, [key]: true }))}><span className="rad" /><span className="ot"><b>{t('rc.free')}</b><span>{t('rc.freePh')}</span></span></button>
  const chips = (list: [string, string][], value: string | string[] | undefined, onPick: (v: string) => void) => (
    <div className="rc-chips">{list.map(([v, label]) => { const on = Array.isArray(value) ? value.includes(v) : value === v; return <button type="button" key={v} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPick(v)}>{label}</button> })}</div>
  )
  const foot = (primary: string, disabled: boolean, onPrimary: () => void, ghost?: string, onGhost?: () => void) => (
    <div className="rc-foot"><button className="primary block" disabled={disabled} onClick={onPrimary}>{primary}</button>{ghost && <button className="ghost block" style={{ color: 'var(--muted)', fontWeight: 700 }} onClick={onGhost}>{ghost}</button>}</div>
  )
  const isLast = qIndex === steps.length - 1

  if (step === 'q1') return (
    <div className="rc">{head(true)}
      <h2 className="rc-title">{t('rc.q1')}</h2><p className="rc-sub">{t('rc.q1.sub')}</p>
      <div className="rc-opts">
        {opt(t('rc.opt.all'), t('rc.opt.allSub', { n: routines.length }), a.target === 'all', () => set({ target: 'all' }))}
        {opt(t('rc.opt.pick'), a.target === 'pick' && a.picked.length ? t('rc.opt.pickedN', { n: a.picked.length }) : t('rc.opt.pickSub'), a.target === 'pick', () => set({ target: 'pick' }))}
        {a.target === 'pick' && <div className="rc-picks">{routines.map((r) => { const on = a.picked.includes(r.id!); return <button type="button" key={r.id} className={`rc-pick${on ? ' on' : ''}`} aria-pressed={on} onClick={() => set({ picked: on ? a.picked.filter((x) => x !== r.id) : [...a.picked, r.id!] })}><span className={`ss-ck${on ? ' on blue' : ''}`}>{on ? '✓' : ''}</span><b>{r.name}</b></button> })}</div>}
        {opt(t('rc.opt.new'), t('rc.opt.newSub'), a.target === 'new', () => set({ target: 'new' as Target }))}
        {free('q1', 0)}
      </div>
      {foot(t('rc.next'), a.target === 'pick' && a.picked.length === 0, next)}
    </div>
  )
  if (step === 'q2') return (
    <div className="rc">{head()}
      <h2 className="rc-title">{t('rc.q2')}</h2><p className="rc-sub">{t('rc.q2.sub')}</p>
      <div className="rc-opts">
        {opt(t('rc.opt.light'), t('rc.opt.lightSub'), a.degree === 'light', () => set({ degree: 'light' }))}
        {opt(t('rc.opt.small'), t('rc.opt.smallSub'), a.degree === 'small', () => set({ degree: 'small' }))}
        {free('q2', 1)}
      </div>
      {foot(t('rc.next'), !a.degree && !a.notes[1], next)}
    </div>
  )
  if (step === 'q3') return (
    <div className="rc">{head()}
      <h2 className="rc-title">{t('rc.q3')}</h2><p className="rc-sub">{perWeek > 0 ? t('rc.q3.sub', { n: perWeek }) : t('rc.q3.sub0')}</p>
      {chips([['2', t('rc.timesN', { n: 2 })], ['3', t('rc.timesN', { n: 3 })], ['4', t('rc.timesN', { n: 4 })], ['5+', t('rc.timesMore')]], a.perWeek, (v) => set({ perWeek: a.perWeek === v ? undefined : v }))}
      <h3 className="rc-h3">{t('rc.q3b')}</h3>
      {chips([['core', t('rc.focus.core')], ['legs', t('rc.focus.legs')], ['shoulder', t('rc.focus.shoulder')], ['arms', t('rc.focus.arms')], ['none', t('rc.focus.none')]], a.focus, (v) => set({ focus: (a.focus ?? []).includes(v) ? (a.focus ?? []).filter((x) => x !== v) : [...(a.focus ?? []), v] }))}
      {free('q3', 2)}
      {foot(isLast ? t('rc.getPlan') : t('rc.next'), false, next, t('rc.skip'), next)}
    </div>
  )
  if (step === 'qNew') return (
    <div className="rc">{head()}
      <h2 className="rc-title">{t('rc.qGoal')}</h2><p className="rc-sub">{t('rc.q3.sub0')}</p>
      {chips([['strength', t('rc.goal.strength')], ['size', t('rc.goal.size')], ['fit', t('rc.goal.fit')]], a.goal, (v) => set({ goal: v }))}
      <h3 className="rc-h3">{t('rc.qMin')}</h3>
      {chips([['30', '30'], ['45', '45'], ['60', '60'], ['90', '90']], a.minutes, (v) => set({ minutes: v }))}
      {foot(t('rc.getPlan'), false, next, t('rc.skip'), next)}
    </div>
  )
  if (step === 'thinking') return (
    <div className="rc">{head(true)}
      {/* 목업 05 "AI 생각 중": 몇 개를 보는지 + 근거 요약, 스켈레톤 행, 안내 */}
      <h2 className="rc-title">{a.target === 'new' ? t('rc.thinking') : t('rc.thinkingN', { n: a.target === 'pick' ? a.picked.length : routines.length })}</h2>
      <div className="ss-status thinking" role="status"><span className="ss-dots"><i /><i /><i /></span>{t('rc.thinkingMeta', { w: logWeeks, a: answered })}</div>
      {[0, 1, 2].map((i) => <div key={i} className="hw-skel" style={{ height: 66, marginBottom: 10 }} />)}
      <p className="small-muted" style={{ textAlign: 'center', marginTop: 4 }}>{t('rc.thinkingSub')}</p>
    </div>
  )
  if (step === 'failed') return (
    <div className="rc">{head(true)}
      <div className="rc-empty"><h2 className="rc-title">{t('rc.failed')}</h2><p className="rc-sub">{t('rc.failedSub')}</p></div>
      {foot(t('rc.retry'), false, () => void plan(true), t('rc.later'), () => navigate('/routines'))}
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
        {foot(t('rc.detail.done'), false, () => navigate(-1))}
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
      {foot(t('rc.applyN', { n: count }), count === 0 || working, () => void apply(), t('rc.keepAll'), () => navigate('/routines'))}
    </div>
  )
}
