import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, saveRoutine, listExercises } from '../repo'
import RoutineChange from './RoutineChange'

const m = vi.hoisted(() => ({ plan: vi.fn(), prepare: vi.fn(), execute: vi.fn(), cancel: vi.fn(), confirm: vi.fn() }))
vi.mock('../home/useAIReady', () => ({ useAIReady: () => true }))
vi.mock('../agent/facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-04', facts: [], catalog: [], routines: [], sessions: [], consultation: [] }) }))
vi.mock('../agent/service', () => ({ AgentService: class { planRoutines = m.plan; cancel() {} dispose() {} } }))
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
  m.prepare.mockImplementation(async (action: unknown) => ({ id: JSON.stringify(action) }))
  m.execute.mockResolvedValue(1)
  m.confirm.mockResolvedValue(true)
})
afterEach(cleanup)
// 적용 후엔 루틴 목록으로 변화 요약(state.rcApplied)을 들고 돌아간다
function Landing() { return <p>landed:{JSON.stringify((useLocation().state as { rcApplied?: unknown } | null)?.rcApplied ?? null)}</p> }
const mount = () => render(<MemoryRouter initialEntries={['/ai-routines']}><Routes><Route path="/ai-routines" element={<RoutineChange />} /><Route path="/routines" element={<Landing />} /></Routes></MemoryRouter>)
async function answer() {
  mount()
  expect(await screen.findByText(/어떤 루틴을 바꿀까요|Which routines/)).toBeInTheDocument()
  // 고르면 바로 다음 질문(고른 답은 위 칩 줄로)
  fireEvent.click(screen.getByRole('button', { name: /전부 다|All of them/ }))
  fireEvent.click(screen.getByRole('button', { name: /전체를 조금씩|A little everywhere/ }))
  fireEvent.click(screen.getByRole('button', { name: /^(4)$/ }))
  fireEvent.click(screen.getByRole('button', { name: /제안 받기|Get suggestions|다음|Next/ }))
  // 기록이 적은 사용자(이 테스트 DB)는 목표·시간 질문이 하나 더 있다
  const more = screen.queryByText(/주로 어떤 걸 원해요|What are you after/)
  if (more) fireEvent.click(screen.getByRole('button', { name: /제안 받기|Get suggestions/ }))
}

it('asks questions, then shows per-routine proposals; detail lets the user undo one change', async () => {
  const re = (exerciseId: number, w = 50) => ({ exerciseId, targetWeight: w, targetReps: 8, targetSets: 3, restSeconds: 90 })
  m.plan.mockImplementation(async () => [
    { operation: 'update', routineId: a, name: 'Upper A', exercises: [re(e1, 52.5), re(e3)], reason: 'reason-a' },
    { operation: 'keep', routineId: b, reason: 'reason-b' },
  ])
  await answer()
  await waitFor(() => expect(m.plan).toHaveBeenCalled())
  expect(m.plan.mock.calls[0][1]).toMatchObject({ target: 'all', degree: 'light', perWeek: '4' })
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

it('shows a retry screen when AI fails and keeps the answers', async () => {
  m.plan.mockRejectedValueOnce(new Error('TIMEOUT')).mockResolvedValueOnce([{ operation: 'keep', routineId: a, reason: 'fine' }])
  await answer()
  fireEvent.click(await screen.findByRole('button', { name: /다시 시도|Try again/ }))
  await waitFor(() => expect(m.plan).toHaveBeenCalledTimes(2))
  expect(m.plan.mock.calls[1][1]).toMatchObject({ degree: 'light', perWeek: '4' })
})

// 대기 무대(캔버스 AICoach.dc.html·Motion.dc.html): 실제 경과 초, 5초마다 팁, 20초 느림 안내, 취소, 60초 실패 → 다시 시도
describe('waiting for the AI', () => {
  beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
  afterEach(() => { vi.useRealTimers() })
  const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

  it('shows real elapsed seconds and rotating tips, then at 20 s offers keep waiting / cancel', async () => {
    m.plan.mockImplementation(() => new Promise(() => {}))
    await answer()
    expect(await screen.findByText(/답을 모아 루틴 만드는 중|Building routines/)).toBeInTheDocument()
    expect(screen.getByText(/^(응답 기다리는 중|Waiting for reply)$/)).toBeInTheDocument()
    expect(screen.getByText(/마지막 두 회가 버거우면|last two reps/)).toBeInTheDocument() // 0~4초 팁
    tick(7000)
    expect(screen.getByText(/^([78])(초|s)$/)).toBeInTheDocument()
    expect(screen.getByText(/무게보다 동작이 먼저|Form comes before/)).toBeInTheDocument() // 5초마다 다음 팁
    expect(screen.queryByText(/평소보다 오래 걸려요|Taking longer than usual/)).not.toBeInTheDocument()
    tick(13000)
    expect(screen.getByText(/평소보다 오래 걸려요|Taking longer than usual/)).toBeInTheDocument()
    expect(screen.getByText(/^(오래 걸리는 중|Taking longer)$/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /계속 기다리기|Keep waiting/ }))
    expect(screen.queryByText(/평소보다 오래 걸려요|Taking longer than usual/)).not.toBeInTheDocument()
    expect(screen.getByText(/답을 모아 루틴 만드는 중|Building routines/)).toBeInTheDocument() // 계속 기다린다
  })

  it('cancel stops waiting, keeps answers, offers retry and the manual path; each wait picks a new loader', async () => {
    let release = (_v: unknown) => {}
    m.plan.mockImplementationOnce(() => new Promise(() => {})).mockImplementationOnce(() => new Promise((r) => { release = r }))
    await answer()
    await screen.findByText(/답을 모아 루틴 만드는 중|Building routines/)
    const first = document.querySelector('.rd-loader')!.getAttribute('data-kind')
    fireEvent.click(screen.getByRole('button', { name: /^(취소|Cancel)$/ }))
    expect(await screen.findByText(/기다리기를 멈췄어요|Stopped waiting/)).toBeInTheDocument()
    expect(screen.getByText(/^(응답 실패|No reply)$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /AI 없이 직접 고치기|Edit without AI/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /정도 전체를 조금씩|How much A little everywhere/ })).toBeInTheDocument() // 고른 답은 칩으로 남는다
    fireEvent.click(screen.getByRole('button', { name: /다시 시도|Try again/ }))
    await screen.findByText(/답을 모아 루틴 만드는 중|Building routines/)
    expect(document.querySelector('.rd-loader')!.getAttribute('data-kind')).not.toBe(first) // 직전과 다른 장면
    act(() => release([{ operation: 'keep', routineId: a, reason: 'fine' }]))
    expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
    expect(m.plan.mock.calls[1][1]).toMatchObject({ target: 'all', degree: 'light', perWeek: '4' })
  })

  it('the 60 s service timeout becomes a failure with retry', async () => {
    m.plan.mockImplementationOnce(() => new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 60000)))
      .mockResolvedValueOnce([{ operation: 'keep', routineId: a, reason: 'fine' }])
    await answer()
    await screen.findByText(/답을 모아 루틴 만드는 중|Building routines/)
    tick(60000)
    expect(await screen.findByText(/60초 안에 답하지 않았어요|within 60 seconds/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /다시 시도|Try again/ }))
    expect(await screen.findByText(/이렇게 바꿔 볼까요|How about/)).toBeInTheDocument()
  })

  it('tapping an answer chip goes back to that question', async () => {
    m.plan.mockImplementation(() => new Promise(() => {}))
    await answer()
    await screen.findByText(/답을 모아 루틴 만드는 중|Building routines/)
    fireEvent.click(screen.getByRole('button', { name: /범위 전부 다|Scope All of them/ }))
    expect(await screen.findByText(/어떤 루틴을 바꿀까요|Which routines/)).toBeInTheDocument()
    expect(screen.queryByText(/답을 모아 루틴 만드는 중|Building routines/)).not.toBeInTheDocument()
  })
})
