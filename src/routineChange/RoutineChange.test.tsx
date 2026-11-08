import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, saveRoutine, listExercises } from '../repo'
import RoutineChange from './RoutineChange'
import type { Choice, NextStep, Turn } from './plan'

const m = vi.hoisted(() => ({ plan: vi.fn(), ask: vi.fn(), prepare: vi.fn(), execute: vi.fn(), cancel: vi.fn(), confirm: vi.fn(), extend: vi.fn() }))
vi.mock('../home/useAIReady', () => ({ useAIReady: () => true, useAIStatus: () => 'ready' }))
vi.mock('../agent/facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-04', facts: [], catalog: [], routines: [], sessions: [], consultation: [] }) }))
vi.mock('../agent/service', () => ({ AgentService: class { planRoutines = m.plan; nextRoutineQuestion = m.ask; extend = m.extend; dispose() {} } }))
vi.mock('../agent/actions', () => ({ prepareAgentAction: m.prepare, executeAgentAction: m.execute, cancelAgentAction: m.cancel }))
vi.mock('../lib/dialog', () => ({ appConfirm: m.confirm }))

// 전체 스위트 부하에서 IndexedDB 준비가 기본 1초를 넘길 때가 있어 이 파일만 대기를 늘린다
configure({ asyncUtilTimeout: 5000 })

let a: number, b: number, e1: number, e2: number, e3: number
beforeEach(async () => {
  cleanup(); localStorage.clear(); await db.delete(); await db.open(); await ensureSettings(); await ensureDefaultExercises()
  const ex = await listExercises(); [e1, e2, e3] = [ex[0].id!, ex[1].id!, ex[2].id!]
  const re = (exerciseId: number) => ({ exerciseId, targetWeight: 50, targetReps: 8, targetSets: 3, restSeconds: 90 })
  a = await saveRoutine({ name: 'Upper A', order: 0, exercises: [re(e1), re(e2)] })
  b = await saveRoutine({ name: 'Lower B', order: 1, exercises: [re(e3)] })
  Object.values(m).forEach((f) => f.mockReset())
  m.ask.mockImplementation(async (_: unknown, turns: Turn[]) => interview(turns))
  m.prepare.mockImplementation(async (action: unknown) => ({ id: JSON.stringify(action) }))
  m.execute.mockResolvedValue(1)
  m.confirm.mockResolvedValue(true)
})
afterEach(cleanup)
// 적용 후엔 루틴 목록으로 변화 요약(state.rcApplied)을 들고 돌아간다
function Landing() { return <p>landed:{JSON.stringify((useLocation().state as { rcApplied?: unknown } | null)?.rcApplied ?? null)}</p> }
const mount = () => render(<MemoryRouter initialEntries={['/ai-routines']}><Routes><Route path="/ai-routines" element={<RoutineChange />} /><Route path="/routines" element={<Landing />} /></Routes></MemoryRouter>)
const question = (text: string, choices: Choice[], multi = false): NextStep => ({ kind: 'question', question: { text, multi, choices } })
const said = (t: Turn) => (t.skipped ? 'skip' : t.picked.map((i) => t.q.choices[i].label).join('+') || t.note)
/** GPT 흉내: 첫 질문은 바꿀 루틴(여러 개 고르기), 그다음은 앞 답을 보고 이어지는 질문 — 4개 답하면 "충분해요" */
function interview(turns: Turn[]): NextStep {
  if (!turns.length) return question('Q1 which routines', [{ label: 'All routines' }, { label: 'Upper A', routineId: a }, { label: 'Lower B', routineId: b }, { label: 'New routine', newRoutine: true }], true)
  if (turns.length < 4) return question(`Q${turns.length + 1} after ${said(turns[turns.length - 1])}`, [{ label: `opt${turns.length + 1}a`, sub: 'first' }, { label: `opt${turns.length + 1}b`, sub: 'second' }])
  return { kind: 'ready' }
}
const NEXT = /^(다음|Next|제안 받기|Get suggestions)$/
/** 인터뷰를 끝까지: 첫 질문은 "All routines", 그 뒤는 첫 버튼 */
async function answer(open = mount) {
  open()
  await screen.findByText('Q1 which routines')
  fireEvent.click(screen.getByRole('button', { name: 'All routines' }))
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  for (let i = 2; i <= 4; i++) {
    await screen.findByText(new RegExp(`^Q${i} after`))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^opt${i}a`) }))
    fireEvent.click(screen.getByRole('button', { name: NEXT }))
  }
}

it('GPT asks one question at a time, each built on the previous answer, then suggests from the interview', async () => {
  m.plan.mockResolvedValue([{ operation: 'keep', routineId: a, reason: 'fine' }])
  mount()
  expect(await screen.findByText('Q1 which routines')).toBeInTheDocument()
  expect(m.ask.mock.calls[0][1]).toEqual([]) // 첫 질문도 GPT가 고른다
  // GPT가 선언한 버튼을 앱이 그린다 — 여러 개 고르기
  fireEvent.click(screen.getByRole('button', { name: 'Upper A' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lower B' }))
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  // 다음 질문은 앞 답을 받아서 나온다
  expect(await screen.findByText('Q2 after Upper A+Lower B')).toBeInTheDocument()
  expect(m.ask.mock.calls[1][1]).toMatchObject([{ picked: [1, 2], skipped: false }])
  fireEvent.click(screen.getByRole('button', { name: /^opt2b/ }))
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  expect(await screen.findByText('Q3 after opt2b')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^(건너뛰기|Skip)$/ }))
  expect(await screen.findByText('Q4 after skip')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^(직접 쓰기|Write my own)$/ }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'knee hurts' } })
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  // 4개 답한 뒤 GPT가 충분하다고 하면 곧바로 제안을 받는다
  await waitFor(() => expect(m.plan).toHaveBeenCalledTimes(1))
  expect(m.ask).toHaveBeenCalledTimes(5)
  expect((m.plan.mock.calls[0][1] as Turn[]).map(said)).toEqual(['Upper A+Lower B', 'opt2b', 'skip', 'knee hurts'])
  expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
})

it('never asks more than five questions: the fifth answer gets suggestions', async () => {
  m.ask.mockImplementation(async (_: unknown, turns: Turn[]) => question(`Question ${turns.length + 1}`, [{ label: `opt${turns.length + 1}a`, sub: 's' }, { label: `opt${turns.length + 1}b`, sub: 's' }]))
  m.plan.mockResolvedValue([{ operation: 'keep', routineId: a, reason: 'fine' }])
  mount()
  for (let i = 1; i <= 5; i++) {
    await screen.findByText(`Question ${i}`)
    expect(screen.getByText(new RegExp(`^(질문 |Question )${i} / 5$`))).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^opt${i}a`) }))
    if (i === 5) expect(screen.getByRole('button', { name: /제안 받기|Get suggestions/ })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: NEXT }))
  }
  await waitFor(() => expect(m.plan).toHaveBeenCalledTimes(1))
  expect(m.ask).toHaveBeenCalledTimes(5)
  expect(m.plan.mock.calls[0][1]).toHaveLength(5)
})

// 회귀(통합 QA 2026-11-04): 질문 단계가 브라우저 기록에 쌓여야 폰 뒤로가기가 흐름을 통째로 빠져나가지 않는다
it('back keeps the answer; the same answer reuses the next question, a changed one asks GPT again', async () => {
  function Back() { const go = useNavigate(); return <button onClick={() => go(-1)}>test-back</button> }
  render(<MemoryRouter initialEntries={['/ai-routines']}><Routes><Route path="/ai-routines" element={<><RoutineChange /><Back /></>} /><Route path="/routines" element={<Landing />} /></Routes></MemoryRouter>)
  await screen.findByText('Q1 which routines')
  fireEvent.click(screen.getByRole('button', { name: 'Upper A' }))
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  expect(await screen.findByText('Q2 after Upper A')).toBeInTheDocument()
  // 고른 답은 위 칩 줄에 모이고, 칩을 누르면 그 질문으로 돌아간다
  fireEvent.click(screen.getByRole('button', { name: /^Q1 Upper A/ }))
  expect(await screen.findByText('Q1 which routines')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Upper A' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  expect(await screen.findByText('Q2 after Upper A')).toBeInTheDocument()
  expect(m.ask).toHaveBeenCalledTimes(2) // 같은 답이면 받아 둔 질문을 그대로
  fireEvent.click(screen.getByRole('button', { name: 'test-back' })) // 폰 뒤로가기도 이전 질문으로
  await screen.findByText('Q1 which routines')
  fireEvent.click(screen.getByRole('button', { name: 'Upper A' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lower B' }))
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  expect(await screen.findByText('Q2 after Lower B')).toBeInTheDocument() // 답이 바뀌면 다음 질문도 바뀐다
  expect(m.ask).toHaveBeenCalledTimes(3)
  expect(screen.queryByText(/^landed:/)).not.toBeInTheDocument()
})

it('a failed question shows a retry and keeps the earlier answers', async () => {
  let failed = false
  m.ask.mockImplementation(async (_: unknown, turns: Turn[]) => { if (turns.length === 1 && !failed) { failed = true; throw new Error('TIMEOUT') } return interview(turns) })
  mount()
  await screen.findByText('Q1 which routines')
  fireEvent.click(screen.getByRole('button', { name: 'Upper A' }))
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  fireEvent.click(await screen.findByRole('button', { name: /다시 시도|Try again/ }))
  expect(await screen.findByText('Q2 after Upper A')).toBeInTheDocument()
  expect(m.ask.mock.calls[2][1]).toMatchObject([{ picked: [1] }])
})

it('asks questions, then shows per-routine proposals; detail lets the user undo one change', async () => {
  const re = (exerciseId: number, w = 50) => ({ exerciseId, targetWeight: w, targetReps: 8, targetSets: 3, restSeconds: 90 })
  m.plan.mockImplementation(async () => [
    { operation: 'update', routineId: a, name: 'Upper A', exercises: [re(e1, 52.5), re(e3)], reason: 'reason-a' },
    { operation: 'keep', routineId: b, reason: 'reason-b' },
  ])
  await answer()
  await waitFor(() => expect(m.plan).toHaveBeenCalled())
  expect((m.plan.mock.calls[0][1] as Turn[]).map(said)).toEqual(['All routines', 'opt2a', 'opt3a', 'opt4a'])
  expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
  expect(screen.queryByText('reason-a')).not.toBeInTheDocument() // 이유는 상세에만
  fireEvent.click(screen.getByText('Upper A'))
  expect(await screen.findByText('reason-a')).toBeInTheDocument()
  // 비교 기준(저장된 루틴)을 다 불러온 뒤에 센다 — 부하가 큰 전체 실행에서 늦게 올 때가 있다
  await waitFor(() => expect(screen.getAllByRole('button', { name: /이 변경 빼기|Undo this change/ })).toHaveLength(3)) // 변화·빠짐·들어옴
  const undo = screen.getAllByRole('button', { name: /이 변경 빼기|Undo this change/ })
  fireEvent.click(undo[2]) // 들어온 운동(e3) 빼기
  fireEvent.click(screen.getAllByRole('button', { name: /이 변경 빼기|Undo this change/ })[1]) // 빠진 운동(e2) 되살리기
  fireEvent.click(screen.getByRole('button', { name: /이대로 둘게요|Looks good/ }))
  fireEvent.click(await screen.findByRole('button', { name: /체크한 1개 적용|Apply 1 checked/ }))
  await waitFor(() => expect(m.execute).toHaveBeenCalledTimes(1))
  const action = m.prepare.mock.calls[0][0] as { exercises: { exerciseId: number }[] }
  expect(action.exercises.map((x) => x.exerciseId)).toEqual([e1, e2]) // e3는 뺐고 e2는 되살아남
  const landed = JSON.parse((await screen.findByText(/^landed:/)).textContent!.slice(7))
  expect(landed).toMatchObject({ n: 1, updated: [a], deleted: [] })
  expect(landed.prev.map((r: { name: string }) => r.name)).toEqual(['Upper A', 'Lower B'])
})

it('applies against the routine the AI saw: a routine changed since then is not overwritten (스펙 8장)', async () => {
  const re = (exerciseId: number, w = 50) => ({ exerciseId, targetWeight: w, targetReps: 8, targetSets: 3, restSeconds: 90 })
  m.plan.mockImplementation(async () => [{ operation: 'update', routineId: a, name: 'Upper A', exercises: [re(e1, 52.5), re(e2)], reason: 'r' }])
  m.prepare.mockRejectedValueOnce(new Error('ROUTINE_CHANGED'))
  await answer()
  fireEvent.click(await screen.findByRole('button', { name: /체크한 1개 적용|Apply 1 checked/ }))
  expect(await screen.findByText(/제안을 받은 뒤 루틴이 바뀌었어요|The routine changed after/)).toBeInTheDocument()
  expect(m.execute).not.toHaveBeenCalled()
  expect((m.prepare.mock.calls[0][1] as { baseline?: { id: number; name: string } }).baseline).toMatchObject({ id: a, name: 'Upper A' })
})

it('detail: the user can swap an exercise and add one before applying', async () => {
  const re = (exerciseId: number, w = 50) => ({ exerciseId, targetWeight: w, targetReps: 8, targetSets: 3, restSeconds: 90 })
  m.plan.mockImplementation(async () => [{ operation: 'update', routineId: a, name: 'Upper A', exercises: [re(e1, 52.5), re(e2)], reason: 'reason-a' }, { operation: 'keep', routineId: b, reason: 'r' }])
  await answer()
  fireEvent.click(await screen.findByText('Upper A'))
  const all = await listExercises(), pickName = (id: number) => all.find((x) => x.id === id)!.name
  const free = all.filter((x) => ![e1, e2, e3].includes(x.id!))
  const item = (nm: string) => screen.getAllByRole('button').find((b) => b.classList.contains('picker-item') && b.textContent!.includes(nm))!
  // 바꿔 넣기: e2 자리에 다른 운동
  fireEvent.click(screen.getByRole('button', { name: /운동 바꿔 넣기|Swap an exercise/ }))
  fireEvent.click(within(screen.getByRole('dialog', { name: /어떤 운동을 바꿀까요|Which exercise/ })).getAllByRole('button')[1])
  fireEvent.change(screen.getByRole('textbox'), { target: { value: free[0].name } })
  fireEvent.click(item(free[0].name))
  // 추가
  fireEvent.click(screen.getByRole('button', { name: /^.?\s*(운동 추가|Add exercise)$/ }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: free[1].name } })
  fireEvent.click(item(free[1].name))
  expect(screen.getAllByText(new RegExp(pickName(free[0].id!))).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: /이대로 둘게요|Looks good/ }))
  fireEvent.click(await screen.findByRole('button', { name: /체크한 1개 적용|Apply 1 checked/ }))
  await waitFor(() => expect(m.execute).toHaveBeenCalledTimes(1))
  const action = m.prepare.mock.calls[0][0] as { exercises: { exerciseId: number; targetSets: number }[] }
  expect(action.exercises.map((x) => x.exerciseId)).toEqual([e1, free[0].id, free[1].id]) // e2 자리에 바꿔 넣고, 끝에 추가
  expect(action.exercises[1].targetSets).toBe(3) // 바꿔 넣어도 세트 수는 그대로
})

it('a record-based fallback change says so instead of AI, and never shows "nothing to change"', async () => {
  const re = (exerciseId: number, sets = 3) => ({ exerciseId, targetWeight: 50, targetReps: 8, targetSets: sets, restSeconds: 90 })
  m.plan.mockResolvedValue([{ operation: 'update', routineId: a, name: 'Upper A', exercises: [re(e1, 4), re(e2)], reason: 'local-reason', local: true }])
  await answer()
  expect(await screen.findByText(/무게·횟수 조정 1|1 adjust|adjust/i)).toBeInTheDocument()
  expect(screen.queryByText(/바꿀 게 없어요|Nothing to change/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByText('Upper A'))
  expect(await screen.findByText('local-reason')).toBeInTheDocument()
  expect(screen.getByText(/AI 대신 기록으로 고른 변경이에요|Picked from your logs instead of AI/)).toBeInTheDocument()
  expect(screen.queryByText('AI')).not.toBeInTheDocument()
})

it('asks for confirmation before archiving and stops when cancelled', async () => {
  m.plan.mockResolvedValue([{ operation: 'delete', routineId: b, reason: 'split it' }])
  m.confirm.mockResolvedValue(false)
  await answer()
  expect(await screen.findByText('Lower B')).toBeInTheDocument() // 루틴 목록이 들어온 뒤에 누른다
  fireEvent.click(await screen.findByRole('button', { name: /체크한 1개 적용|Apply 1 checked/ }))
  await waitFor(() => expect(m.confirm).toHaveBeenCalled())
  expect(String(m.confirm.mock.calls[0][0])).toContain('Lower B')
  expect(m.prepare).not.toHaveBeenCalled()
})

// 회귀(리뷰 2026-11-05): 생각 중에 뒤로 갔다가 같은 답으로 다시 "제안 받기" — 받던 요청을 기다리고 또 보내지 않는다(네이티브는 한 번에 하나)
it('going back while thinking and asking again with the same answers waits for the running request', async () => {
  let reply!: (v: unknown) => void
  m.plan.mockImplementation(() => new Promise((r) => { reply = r }))
  function Back() { const go = useNavigate(); return <button onClick={() => go(-1)}>test-back</button> }
  await answer(() => render(<MemoryRouter initialEntries={['/ai-routines']}><Routes><Route path="/ai-routines" element={<><RoutineChange /><Back /></>} /></Routes></MemoryRouter>))
  await waitFor(() => expect(m.plan).toHaveBeenCalledTimes(1))
  await screen.findByText(/살펴보는 중|Looking at your routines|Reviewing/)
  fireEvent.click(screen.getByRole('button', { name: 'test-back' }))
  await screen.findByText(/^Q4 after/)
  fireEvent.click(screen.getByRole('button', { name: NEXT }))
  await screen.findByText(/살펴보는 중|Looking at your routines|Reviewing/)
  reply([{ operation: 'keep', routineId: a, reason: 'fine' }])
  expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
  expect(m.plan).toHaveBeenCalledTimes(1)
})

// 회귀(리뷰 2026-11-05): 늦게 온 "충분하다"가 다른 답으로 받는 중인 제안을 제 것처럼 쓰면 안 된다
it('a late "ready" never reuses a plan that is running for different answers', async () => {
  const asks: ((v: NextStep) => void)[] = [], plans: { last: string; resolve: (v: unknown) => void }[] = []
  m.ask.mockImplementation(async (_: unknown, turns: Turn[]) => (turns.length < 4 ? interview(turns) : new Promise<NextStep>((r) => { asks.push(r) })))
  m.plan.mockImplementation((_: unknown, turns: Turn[]) => new Promise((r) => { plans.push({ last: said(turns[3]), resolve: r }) }))
  function Back() { const go = useNavigate(); return <button onClick={() => go(-1)}>test-back</button> }
  render(<MemoryRouter initialEntries={['/ai-routines']}><Routes><Route path="/ai-routines" element={<><RoutineChange /><Back /></>} /></Routes></MemoryRouter>)
  const back = () => fireEvent.click(screen.getByRole('button', { name: 'test-back' }))
  const pick = async (name: RegExp) => { fireEvent.click(await screen.findByRole('button', { name })); fireEvent.click(screen.getByRole('button', { name: NEXT })) }
  const q4 = async (opt: string) => { await screen.findByText(/^Q4 after/); await pick(new RegExp(`^${opt}`)) }
  await pick(/^All routines$/)
  for (const i of [2, 3]) { await screen.findByText(new RegExp(`^Q${i} after`)); await pick(new RegExp(`^opt${i}a`)) }
  await q4('opt4a'); await waitFor(() => expect(asks).toHaveLength(1)); asks[0]({ kind: 'ready' }) // X: 충분 → 제안 X
  await waitFor(() => expect(plans).toHaveLength(1))
  back(); await q4('opt4b'); await waitFor(() => expect(asks).toHaveLength(2)); back() // Y를 묻는 사이 Q4로
  asks[1]({ kind: 'ready' }); plans[0].resolve([{ operation: 'keep', routineId: a, reason: 'for X' }]) // Y도 충분, 제안 X는 도착
  await q4('opt4a'); await waitFor(() => expect(asks).toHaveLength(3)) // X를 다시 묻는 중에
  back(); await q4('opt4b'); await waitFor(() => expect(plans).toHaveLength(2)) // Y로 바꿔 제안 Y를 받기 시작
  back(); await q4('opt4a') // 다시 X — 묻던 X를 기다린다
  asks[2]({ kind: 'ready' }) // 늦게 온 "충분하다"(X): 받는 중인 제안 Y를 쓰지 않고 X로 새로 받는다
  await waitFor(() => expect(plans).toHaveLength(3))
  expect(plans[2].last).toBe('opt4a')
})

it('shows a retry screen when AI fails and keeps the answers', async () => {
  m.plan.mockRejectedValueOnce(new Error('TIMEOUT')).mockResolvedValueOnce([{ operation: 'keep', routineId: a, reason: 'fine' }])
  await answer()
  fireEvent.click(await screen.findByRole('button', { name: /다시 시도|Try again/ }))
  await waitFor(() => expect(m.plan).toHaveBeenCalledTimes(2))
  expect(m.plan.mock.calls[1][1]).toEqual(m.plan.mock.calls[0][1]) // 같은 답으로 다시 요청
})

it('detail back returns to the proposal list', async () => {
  const re = (exerciseId: number, w = 50) => ({ exerciseId, targetWeight: w, targetReps: 8, targetSets: 3, restSeconds: 90 })
  m.plan.mockResolvedValue([{ operation: 'update', routineId: a, name: 'Upper A', exercises: [re(e1, 45), re(e2)], reason: 'lighter' }])
  await answer()
  fireEvent.click(await screen.findByText('Upper A'))
  expect(await screen.findByText('lighter')).toBeInTheDocument()
  expect(await screen.findByText('↓')).toBeInTheDocument() // 무게가 내려가면 ↓(전엔 늘 ↑)
  fireEvent.click(screen.getByRole('button', { name: /뒤로|Back/ }))
  expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
})

// ── 대기 무대(캔버스 AICoach.dc.html isWait · Motion.dc.html): 질문마다·제안마다 실제 AI 호출을 기다린다 ──
const WAIT_NEXT = /^(다음 질문 고르는 중|Picking the next question)$/
const SLOW = /평소보다 오래 걸려요|Taking longer than usual/
/** 시계만 가짜로(대기 경과 초) — 화면 갱신 타이머·waitFor는 진짜 시간으로 돈다 */
const later = (ms: number) => vi.setSystemTime(Date.now() + ms)
// 로딩 장면 종류는 그림의 data-kind로만 구분한다(화면엔 "벤치프레스 · 14/15" 같은 이름·번호를 띄우지 않는다)
const loaderText = () => document.querySelector('.rd-loader')?.getAttribute('data-kind')

it('waiting for the next question: real elapsed seconds, slow notice at 20 s (keep waiting / cancel), cancel then retry', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const pending: { turns: Turn[]; reply: (v: NextStep) => void }[] = []
    m.ask.mockImplementation(async (_: unknown, turns: Turn[]) => (turns.length ? new Promise<NextStep>((r) => { pending.push({ turns, reply: r }) }) : interview(turns)))
    mount()
    await screen.findByText('Q1 which routines')
    fireEvent.click(screen.getByRole('button', { name: 'Upper A' }))
    fireEvent.click(screen.getByRole('button', { name: NEXT }))
    expect(await screen.findByText(WAIT_NEXT)).toBeInTheDocument()
    expect(screen.getByText(/^(응답 기다리는 중|Waiting for reply)$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Q1 Upper A/ })).toBeInTheDocument() // 고른 답은 칩 줄로
    expect(screen.queryByRole('button', { name: NEXT })).not.toBeInTheDocument()
    expect(screen.getByText(/^(0초|0s)$/)).toBeInTheDocument()
    const firstLoader = loaderText()
    expect(firstLoader).toBeTruthy()
    // 애니메이션 아래 로딩 이름·번호(예: 벤치프레스 · 14/15)는 없다
    expect(document.querySelector('.rdo-ldname')).toBeNull()
    expect(screen.queryByText(/\d+\s*\/\s*15/)).not.toBeInTheDocument()
    later(3000)
    expect(await screen.findByText(/^(3초|3s)$/)).toBeInTheDocument()
    expect(screen.queryByText(SLOW)).not.toBeInTheDocument()
    later(17000) // 20초
    expect(await screen.findByText(SLOW)).toBeInTheDocument()
    expect(screen.getByText(/^(오래 걸리는 중|Taking longer)$/)).toBeInTheDocument()
    // 계속 기다리기: 안내는 닫히고 초는 이어서 센다(이 요청 동안은 다시 띄우지 않는다)
    fireEvent.click(screen.getByRole('button', { name: /^(계속 기다리기|Keep waiting)$/ }))
    expect(m.extend).toHaveBeenCalledWith(60000) // 거짓 버튼이 아니다: 받는 중인 요청의 예산을 실제로 늘린다
    expect(screen.queryByText(SLOW)).not.toBeInTheDocument()
    later(5000)
    expect(await screen.findByText(/^(25초|25s)$/)).toBeInTheDocument()
    expect(screen.queryByText(SLOW)).not.toBeInTheDocument()
    // 취소: 실패 카드(다시 시도 · AI 없이 직접 고치기), 고른 답은 그대로
    fireEvent.click(screen.getByRole('button', { name: /^(취소|Cancel)$/ }))
    expect(await screen.findByText(/기다리기를 멈췄어요|Stopped waiting/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /AI 없이 직접 고치기|Edit without AI/ })).toHaveAttribute('href', '/routines')
    expect(screen.getByRole('button', { name: /^Q1 Upper A/ })).toBeInTheDocument()
    pending[0].reply(interview(pending[0].turns)) // 취소한 요청이 늦게 와도 화면을 바꾸지 않는다
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByText('Q2 after Upper A')).not.toBeInTheDocument()
    // 다시 시도: 같은 답으로 새로 묻고, 시계와 로딩 장면은 새로(직전과 다른 장면)
    fireEvent.click(screen.getByRole('button', { name: /다시 시도|Try again/ }))
    await waitFor(() => expect(m.ask).toHaveBeenCalledTimes(3))
    expect(m.ask.mock.calls[2][1]).toMatchObject([{ picked: [1] }])
    expect(await screen.findByText(WAIT_NEXT)).toBeInTheDocument()
    expect(screen.getByText(/^(0초|0s)$/)).toBeInTheDocument()
    expect(loaderText()).toBeTruthy()
    expect(loaderText()).not.toBe(firstLoader)
    pending[1].reply(interview(pending[1].turns))
    expect(await screen.findByText('Q2 after Upper A')).toBeInTheDocument()
  } finally { vi.useRealTimers() }
})

it('waiting for suggestions: the plan wait has its own stage; slow → cancel → retry with the same answers', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    let n = 0
    m.plan.mockImplementation(() => (++n === 1 ? new Promise(() => {}) : Promise.resolve([{ operation: 'keep', routineId: a, reason: 'fine' }])))
    await answer()
    expect(await screen.findByText(/^(답을 모아 루틴 만드는 중|Building routines from your answers)$/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Q\d/ })).toHaveLength(4) // 답 네 개가 칩 줄에
    later(21000)
    expect(await screen.findByText(SLOW)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^(취소|Cancel)$/ }))
    expect(await screen.findByText(/기다리기를 멈췄어요|Stopped waiting/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /다시 시도|Try again/ }))
    expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
    expect(m.plan).toHaveBeenCalledTimes(2)
    expect(m.plan.mock.calls[1][1]).toEqual(m.plan.mock.calls[0][1])
  } finally { vi.useRealTimers() }
})

it('a timeout says so on the failure card', async () => {
  m.plan.mockRejectedValueOnce(new Error('TIMEOUT'))
  await answer()
  expect(await screen.findByText(/너무 늦어 기다리기를 멈췄어요|took too long/)).toBeInTheDocument()
  expect(screen.getByText(/^(응답 실패|No reply)$/)).toBeInTheDocument()
})
