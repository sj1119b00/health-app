import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import { initialCoach, saveCoach } from '../ai/storage'
import AIChat from './AIChat'
import AppDialog from '../components/AppDialog'
import { clearDialogs } from '../lib/dialog'
import { markChatNoticeSeen } from './flags'
import { resetLiveChat } from './live'
import { FIX_EXERCISES, FIX_ROUTINES, FIX_SESSIONS } from './fixtures'
import { requestChatGPT, cancelChatGPT } from '../lib/chatgptNative'

/* i18n-ok 파일 전체: 모델 답 픽스처 */
const nat = vi.hoisted(() => ({ pending: [] as { resolve: (s: string) => void; reject: (e: Error) => void }[], offline: false, status: 'ready' }))
vi.mock('../lib/chatgptNative', () => ({
  getChatGPTConnection: vi.fn(async () => { if (nat.offline) throw new Error('offline'); return { supported: true, connected: true, planEnabled: true, account: 'me@x.com', registrationId: 'r1' } }),
  connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(), resetChatGPT: vi.fn(),
  listChatGPTModels: vi.fn(async () => [{ slug: 'model', displayName: 'Model' }]),
  requestChatGPT: vi.fn(() => new Promise<string>((resolve, reject) => { nat.pending.push({ resolve, reject }) })),
  cancelChatGPT: vi.fn(async () => { nat.pending.at(-1)?.reject(new Error('ChatGPT request canceled.')); return true }),
}))
vi.mock('../home/useAIReady', () => ({ useAIStatus: () => nat.status, useAIReady: () => nat.status === 'ready' }))
configure({ asyncUtilTimeout: 5000 })

const L = (o: unknown) => JSON.stringify(o)
const ANSWER = [
  L({ t: 'meta', topic: 'fitness', title: '벤치가 안 느는 이유', summary: '벤치 {{f:ex:1:plateau}} 정체', memory: [{ kind: 'goal', text: '벤치 정체를 풀고 싶어 함' }] }), // i18n-ok
  L({ t: 'text', text: '벤치프레스가 **{{f:ex:1:plateau}} {{f:ex:1:last}}**에서 멈춰 있어요.' }), // i18n-ok
  L({ t: 'table', rows: ['freq', 'part:chest:sets', 'ex:1:top'], takeaway: '가슴 세트가 줄었어요' }), // i18n-ok
  L({ t: 'routineDiff', op: 'update', routineId: 1, name: '상체 A', reason: '가슴 세트를 늘려요', declineNote: '벤치만 한 칸 올려 봐도 좋아요', exercises: [ // i18n-ok
    { exerciseId: 1, targetWeight: 62.5, targetReps: 5, targetSets: 5, restSeconds: 120 },
    { exerciseId: 3, targetWeight: 20, targetReps: 10, targetSets: 3, restSeconds: 90 },
    { exerciseId: 5, targetWeight: 50, targetReps: 8, targetSets: 4, restSeconds: 90 },
  ] }),
  L({ t: 'chips', items: ['하체도 봐줘'] }), // i18n-ok
].join('\n')

beforeEach(async () => {
  cleanup(); resetLiveChat(); localStorage.clear(); nat.pending.length = 0; nat.offline = false; nat.status = 'ready'
  vi.mocked(requestChatGPT).mockClear(); vi.mocked(cancelChatGPT).mockClear()
  await db.delete(); await db.open()
  await db.exercises.bulkAdd(FIX_EXERCISES); await db.sessions.bulkAdd(FIX_SESSIONS); await db.routines.bulkAdd(FIX_ROUTINES)
  saveCoach({ ...initialCoach(), consent: true, model: 'model' })
  markChatNoticeSeen()
})
afterEach(() => { cleanup(); clearDialogs() })

function askDuration(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /헬스 질문/ }), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: /^(보내기|Send)$/ }))
}

it.each(['confirm', 'cancel', 'stale', 'ambiguous'] as const)('handles a workout duration request: %s', async (choice) => {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  yesterday.setHours(12, 0, 0, 0)
  const record = { ...FIX_SESSIONS[0], id: 100, date: yesterday.toISOString(), durationSec: 85200 }
  await db.sessions.add(record)
  if (choice === 'ambiguous') await db.sessions.add({ ...record, id: 101 })
  render(<MemoryRouter initialEntries={['/ai-chat']}><AIChat /><AppDialog /></MemoryRouter>)
  askDuration('그 어제 운동한게 아직도 안꺼져있어서 1420분으로 되어있는데 이거그냥 60분으로 바꿔줘')
  if (choice === 'ambiguous') {
    expect(await screen.findByText(/기록이 여러 개예요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '운동 시간 수정' })).toBeNull()
    expect(await db.sessions.get(100)).toEqual(record)
    expect(await db.sessions.get(101)).toEqual({ ...record, id: 101 })
    return
  }
  const confirm = await screen.findByRole('button', { name: '운동 시간 수정' })
  expect(screen.getByText(/1420분 → 60분/)).toBeInTheDocument()
  expect(await db.sessions.get(100)).toEqual(record)
  if (choice === 'stale') await db.sessions.update(100, { durationSec: 9000 })
  fireEvent.click(choice === 'cancel' ? screen.getByRole('button', { name: '취소' }) : confirm)
  if (choice === 'stale') expect(await screen.findByText(/확인하는 사이 기록이 바뀌었어요/)).toBeInTheDocument()
  if (choice === 'confirm') expect(await screen.findByText('운동 시간을 바꿨어요')).toBeInTheDocument()
  if (choice === 'cancel') await waitFor(() => expect(confirm).not.toBeInTheDocument())
  const expected = choice === 'confirm' ? 3600 : choice === 'stale' ? 9000 : 85200
  expect(await db.sessions.get(100)).toEqual({ ...record, durationSec: expected })
  expect(requestChatGPT).not.toHaveBeenCalled()
})
const mount = () => render(<MemoryRouter initialEntries={['/', '/ai-chat']} initialIndex={1}><Routes><Route path="/" element={<p>home-screen</p>} /><Route path="/ai-chat" element={<AIChat />} /><Route path="/workout" element={<p>workout-screen</p>} /></Routes></MemoryRouter>)
async function ask(text = '요즘 운동이 안 느는 것 같아') { // i18n-ok
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(text) }))
  await waitFor(() => expect(nat.pending).toHaveLength(1))
}
async function answer(raw = ANSWER) {
  nat.pending[0].resolve(raw)
  fireEvent.click(await screen.findByRole('button', { name: /^(모두 보기|Show all)$/ }))
}

describe('AI 상담 화면', () => {
  it('a new chat shows what will really be read and two questions from the records', async () => {
    mount()
    expect(await screen.findByText(/운동 기록 8회|8 workouts/)).toBeInTheDocument()
    expect(screen.getByText(/루틴 2개|2 routines/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /요즘 운동이 안 느는 것 같아/ })).toBeInTheDocument() // i18n-ok: 정체 신호
    expect(document.querySelectorAll('.rdc-sg:not(.mk)')).toHaveLength(2)
  })
  it('a new chat always shows what AI can build: a tracker and routines', async () => {
    mount()
    expect(await screen.findByRole('button', { name: /루틴 바꾸기|Change my routine/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /새 루틴 만들기|Build a new routine/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^(직접 입력|Something else)$/ }))
    expect((document.getElementById('rdc-in') as HTMLInputElement).value).toMatch(/기록 메뉴 만들어줘: |Make me a log for /)
    fireEvent.click(screen.getByRole('button', { name: /^(단백질|Protein)$/ }))
    await waitFor(() => expect(nat.pending).toHaveLength(1))
    expect(screen.getByText(/단백질 기록 메뉴 만들어줘|Make me a Protein log/)).toBeInTheDocument()
  })
  it('waiting shows only real steps, then the answer assembles with app numbers', async () => {
    mount()
    await ask()
    expect(screen.getByText(/기록을 읽는 중|Reading your records/)).toBeInTheDocument()
    expect(screen.getByText(/^(기록 정리|Records organized)$/)).toBeInTheDocument()
    expect(screen.getByText(/질문과 기록을 보냈어요|Sent your question/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^(멈추기|Stop)$/ })).toBeInTheDocument()
    await answer()
    expect(await screen.findByText(/에서 멈춰 있어요/)).toBeInTheDocument()
    expect(screen.getByText('3주째')).toBeInTheDocument() // 사실 토큰 → 앱 값
    expect(screen.getByText(/읽고 답했어요|Read and answered/)).toBeInTheDocument()
    expect(screen.getByText(/바뀌는 곳|changes/)).toBeInTheDocument()
    expect(screen.queryByText(/기록을 읽는 중/)).not.toBeInTheDocument()
  })
  it('accepting changes the routine through the trusted executor, and undo works without ChatGPT', async () => {
    mount()
    await ask(); await answer()
    fireEvent.click(await screen.findByRole('button', { name: /^(이대로 바꾸기|Apply)$/ }))
    expect(await screen.findByText(/상체 A에 적용했어요/)).toBeInTheDocument() // i18n-ok
    expect((await db.routines.get(1))!.exercises.map((e) => e.exerciseId)).toEqual([1, 3, 5])
    nat.offline = true
    fireEvent.click(screen.getByRole('button', { name: /^(되돌리기|Undo)$/ }))
    expect(await screen.findByText(/되돌렸어요|Undone/)).toBeInTheDocument()
    expect(await db.routines.get(1)).toEqual(FIX_ROUTINES[0])
  })
  it('a routine edited after the answer is not overwritten', async () => {
    mount()
    await ask(); await answer()
    await db.routines.update(1, { name: '상체 A (내가 고침)' }) // i18n-ok
    fireEvent.click(await screen.findByRole('button', { name: /^(이대로 바꾸기|Apply)$/ }))
    expect(await screen.findByText(/제안을 받은 뒤 루틴이 바뀌었어요|changed after this suggestion/)).toBeInTheDocument()
    expect((await db.routines.get(1))!.exercises).toHaveLength(3)
    expect((await db.routines.get(1))!.exercises[1].exerciseId).toBe(4)
  })
  it('keeping it folds the proposal and shows the prepared note, with a way back', async () => {
    mount()
    await ask(); await answer()
    fireEvent.click(await screen.findByRole('button', { name: /^(그대로 둘게요|Keep as is)$/ }))
    expect(await screen.findByText(/루틴은 그대로 둘게요/)).toBeInTheDocument()
    expect(screen.getByText(/벤치만 한 칸 올려 봐도 좋아요/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /제안 다시 보기|Show the suggestion again/ }))
    expect(await screen.findByRole('button', { name: /^(이대로 바꾸기|Apply)$/ })).toBeInTheDocument()
  })
  it('stop cancels natively and puts the question back in the box', async () => {
    mount()
    await ask()
    fireEvent.click(screen.getByRole('button', { name: /^(멈추기|Stop)$/ }))
    await waitFor(() => expect(cancelChatGPT).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(/멈췄어요|Stopped/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /헬스 질문|Fitness question/ })).toHaveValue('요즘 운동이 안 느는 것 같아') // i18n-ok
  })
  it('back keeps the conversation: reopening shows it again and a pending reply still arrives', async () => {
    const first = mount()
    await ask()
    fireEvent.click(screen.getByRole('button', { name: /^(뒤로|Back)$/ }))
    expect(await screen.findByText('home-screen')).toBeInTheDocument()
    expect(cancelChatGPT).not.toHaveBeenCalled() // 떠나도 요청은 그대로
    first.unmount()
    nat.pending[0].resolve(ANSWER) // 채팅 화면이 닫혀 있는 사이 답이 온다
    mount()
    expect(await screen.findByText(/에서 멈춰 있어요/)).toBeInTheDocument()
    expect(screen.getByText('요즘 운동이 안 느는 것 같아')).toBeInTheDocument() // i18n-ok: 같은 대화
  }, 20000)
  it('End finishes locally and shows the end sheet; the next open is a new chat', async () => {
    const view = mount()
    await ask(); await answer()
    await screen.findByText(/에서 멈춰 있어요/)
    const calls = vi.mocked(requestChatGPT).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /^(끝내기|End)$/ }))
    expect(await screen.findByText(/상담을 끝냈어요|Chat ended/)).toBeInTheDocument()
    expect(screen.getByText('벤치 정체를 풀고 싶어 함')).toBeInTheDocument() // i18n-ok: 새로 기억한 것
    await waitFor(async () => expect((await db.aiChats.toArray())[0]?.status).toBe('complete'))
    expect(vi.mocked(requestChatGPT).mock.calls.length).toBe(calls) // 끝낼 때 모델을 부르지 않는다
    view.unmount()
    mount()
    expect(await screen.findByRole('button', { name: /요즘 운동이 안 느는 것 같아/ })).toBeInTheDocument() // i18n-ok: 빈 새 대화
    expect(screen.queryByRole('button', { name: /^(끝내기|End)$/ })).toBeNull()
  }, 20000)
  it('the memory panel deletes without a confirm and offers undo', async () => {
    await db.aiMemory.add({ uid: 'm1', kind: 'dislike', text: '버피', createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z', sourceChatUid: 'old' }) // i18n-ok
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /^(기억 1|Memory 1)$/ }))
    fireEvent.click(await screen.findByRole('button', { name: /버피 지우기|Delete .*버피/ }))
    expect(await screen.findByText(/기억에서 지웠어요|Removed from memory/)).toBeInTheDocument()
    await waitFor(async () => expect(await db.aiMemory.count()).toBe(0))
    fireEvent.click(screen.getByRole('button', { name: /^(되돌리기|Undo)$/ }))
    await waitFor(async () => expect(await db.aiMemory.count()).toBe(1))
  })
  it('off-topic questions get the fixed app reply and fitness chips', async () => {
    mount()
    fireEvent.change(await screen.findByRole('textbox', { name: /헬스 질문|Fitness question/ }), { target: { value: '오늘 저녁 뭐 먹지?' } }) // i18n-ok
    fireEvent.click(screen.getByRole('button', { name: /^(보내기|Send)$/ }))
    await waitFor(() => expect(nat.pending).toHaveLength(1))
    nat.pending[0].resolve([L({ t: 'meta', topic: 'offTopic', title: '헬스 밖 질문', summary: '헬스 밖 질문 안내', memory: [] }), L({ t: 'offTopic', chips: ['단백질 얼마나 먹어야 해?'] })].join('\n')) // i18n-ok
    expect(await screen.findByText(/헬스 전용 상담이에요|Fitness-only chat/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '단백질 얼마나 먹어야 해?' })).toBeInTheDocument() // i18n-ok
  })
  it('without AI it asks to connect instead of an empty chat', async () => {
    nat.status = 'needLink'
    mount()
    expect(await screen.findByText(/AI 연결이 필요해요|AI needs to be connected/)).toBeInTheDocument()
  })
  it('an already-consented user sees the "what AI chat sends" notice once', async () => {
    localStorage.removeItem('gritset.ai.chatNotice.v1')
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /알겠어요, 시작|Got it, start/ }))
    await waitFor(() => expect(screen.queryByText(/AI 상담에서 보내는 것|What AI chat sends/)).not.toBeInTheDocument())
    expect(localStorage.getItem('gritset.ai.chatNotice.v1')).toBe('1')
  })
  it('renders English copy for English users', async () => {
    localStorage.setItem('health:lang', 'en')
    mount()
    expect(await screen.findByText('AI chat')).toBeInTheDocument()
    expect(await screen.findByText(/8 workouts/)).toBeInTheDocument()
  })
})
