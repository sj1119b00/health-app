import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import { initialCoach, saveCoach } from '../ai/storage'
import AppDialog from '../components/AppDialog'
import AIChat from './AIChat'
import { markChatNoticeSeen } from './flags'
import { resetLiveChat } from './live'
import { FIX_EXERCISES, FIX_ROUTINES, FIX_SESSIONS } from './fixtures'
import { collectFactPack } from './factPack'
import { addEntry, createTracker, getTracker, listEntries, listTrackers } from '../tracker/store'
import type { TrackerSpec } from '../tracker/types'

/* i18n-ok 파일 전체: 모델 답·기록장 픽스처 */
const nat = vi.hoisted(() => ({ pending: [] as { resolve: (s: string) => void; reject: (e: Error) => void }[] }))
vi.mock('../lib/chatgptNative', () => ({
  getChatGPTConnection: vi.fn(async () => ({ supported: true, connected: true, planEnabled: true, account: 'me@x.com', registrationId: 'r1' })),
  connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(), resetChatGPT: vi.fn(),
  listChatGPTModels: vi.fn(async () => [{ slug: 'model', displayName: 'Model' }]),
  requestChatGPT: vi.fn(() => new Promise<string>((resolve, reject) => { nat.pending.push({ resolve, reject }) })),
  cancelChatGPT: vi.fn(async () => true),
}))
vi.mock('../home/useAIReady', () => ({ useAIStatus: () => 'ready', useAIReady: () => true }))
configure({ asyncUtilTimeout: 5000 })

const L = (o: unknown) => JSON.stringify(o)
const PROPOSAL = [
  L({ t: 'meta', topic: 'fitness', title: '단백질 기록장', summary: '단백질 기록장 제안' }),
  L({ t: 'text', text: '끼니마다 단백질을 적는 기록장이에요.' }),
  L({ t: 'trackerProposal', name: '단백질 기록', icon: 'protein', kind: 'nutrition', entryMode: 'multi', fields: [
    { name: '단백질', type: 'number', unit: 'g', required: true }, { name: '먹은 것', type: 'text' }, { name: '끼니', type: 'choice', options: ['아침', '점심', '저녁', '간식'] },
  ], goal: { field: 0, per: 'day', calc: 'calc:protein.daily' } }),
].join('\n')
const SPEC: TrackerSpec = {
  name: '단백질 기록', icon: 'protein', kind: 'nutrition', entryMode: 'multi',
  fields: [
    { key: 'f1', name: '단백질', type: 'number', unit: 'g', required: true, summary: 'sum' },
    { key: 'f2', name: '먹은 것', type: 'text', required: false },
    { key: 'f3', name: '끼니', type: 'choice', options: ['아침', '점심', '저녁', '간식'], required: false },
  ],
  goal: { key: 'f1', per: 'day', lo: 115, hi: 160, source: 'calc', calcId: 'calc:protein.daily' },
}

beforeEach(async () => {
  resetLiveChat()
  cleanup(); localStorage.clear(); nat.pending.length = 0
  await db.delete(); await db.open()
  await db.exercises.bulkAdd(FIX_EXERCISES); await db.sessions.bulkAdd(FIX_SESSIONS); await db.routines.bulkAdd(FIX_ROUTINES)
  await db.bodyMetrics.add({ date: new Date().toISOString(), weightKg: 72 })
  saveCoach({ ...initialCoach(), consent: true, model: 'model' })
  markChatNoticeSeen()
})
afterEach(cleanup)
const mount = () => render(<MemoryRouter initialEntries={['/', '/ai-chat']} initialIndex={1}><Routes><Route path="/" element={<p>home-screen</p>} /><Route path="/ai-chat" element={<AIChat />} /></Routes><AppDialog /></MemoryRouter>)
async function say(text: string, raw: string) {
  fireEvent.change(await screen.findByRole('textbox', { name: '헬스 질문' }), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: '보내기' }))
  await waitFor(() => expect(nat.pending).toHaveLength(1))
  nat.pending.shift()!.resolve(raw)
  await screen.findByText(/^읽고 답했어요/)
  const all = screen.queryByRole('button', { name: '모두 보기' }) // 블록이 하나뿐이면 기다릴 것 없이 바로 다 보인다
  if (all) fireEvent.click(all)
}

describe('채팅 기록장 블록', () => {
  it('create makes a tracker and offers log now', async () => {
    mount()
    await say('단백질 기록 메뉴 만들어줘', PROPOSAL)
    expect(await screen.findByText('하루 목표 115~160g')).toBeInTheDocument() // 체중 72kg × 1.6~2.2g — 앱 계산
    expect(screen.getByText(/앱이 계산/)).toBeInTheDocument()
    expect(await listTrackers()).toHaveLength(0) // 누르기 전에는 아무것도 안 생긴다
    fireEvent.click(screen.getByRole('button', { name: '이대로 만들기' }))
    expect(await screen.findByText('기록장을 만들었어요 · 단백질 기록')).toBeInTheDocument()
    const [tr] = await listTrackers()
    expect(tr.fields.map((f) => f.name)).toEqual(['단백질', '먹은 것', '끼니'])
    expect(tr.goal).toMatchObject({ lo: 115, hi: 160, source: 'calc' })
    fireEvent.click(screen.getByRole('button', { name: '지금 적기' }))
    const sheet = await screen.findByRole('dialog', { name: '단백질 기록 · 지금 적기' })
    expect(within(sheet).queryByRole('button', { name: '기록장 열기' })).toBeNull() // 채팅을 떠나지 않는다
    fireEvent.change(within(sheet).getByLabelText(/^단백질/), { target: { value: '30' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '기록하기' }))
    await waitFor(async () => expect(await listEntries(tr.uid)).toHaveLength(1))
  })

  it('fix fills the input with "고쳐줘: "', async () => {
    mount()
    await say('단백질 기록 메뉴 만들어줘', PROPOSAL)
    fireEvent.click(await screen.findByRole('button', { name: '고쳐줘' }))
    expect(screen.getByRole('textbox', { name: '헬스 질문' })).toHaveValue('고쳐줘: ')
    expect(nat.pending).toHaveLength(0) // 채우기만 — 보내지는 않는다
  })

  it('undo create deletes an empty tracker', async () => {
    mount()
    await say('단백질 기록 메뉴 만들어줘', PROPOSAL)
    fireEvent.click(await screen.findByRole('button', { name: '이대로 만들기' }))
    await screen.findByText('기록장을 만들었어요 · 단백질 기록')
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(await screen.findByText('만든 기록장을 없앴어요.')).toBeInTheDocument()
    expect(await db.trackers.count()).toBe(0)
  })

  it('undo after logging keeps the entries and archives instead', async () => {
    mount()
    await say('단백질 기록 메뉴 만들어줘', PROPOSAL)
    fireEvent.click(await screen.findByRole('button', { name: '이대로 만들기' }))
    await screen.findByText('기록장을 만들었어요 · 단백질 기록')
    const [tr] = await listTrackers()
    await addEntry(tr.uid, { f1: 20 })
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(await screen.findByText('이미 적은 기록이 있어 지우지 않고 보관했어요.')).toBeInTheDocument()
    expect((await getTracker(tr.uid))?.archived).toBe(true)
    expect(await listEntries(tr.uid)).toHaveLength(1)
  })

  it('change compares fields and hides a removed field', async () => {
    const tr = await createTracker(SPEC)
    await addEntry(tr.uid, { f1: 30, f3: '점심' })
    mount()
    const CHANGE = [
      L({ t: 'meta', topic: 'fitness', title: '단백질 기록 바꾸기', summary: '보충제 칸 추가' }),
      L({ t: 'text', text: '보충제 칸을 넣고 목표를 바꿔요.' }), // 답은 결론 글부터(스펙 6.1)
      L({ t: 'trackerChange', trackerUid: tr.uid, addFields: [{ name: '보충제', type: 'check' }], removeFields: ['f3'], goal: { field: 'f1', per: 'day', value: 150 } }),
    ].join('\n')
    await say('보충제 먹었는지도 체크하고 목표는 150g으로 해줘. 끼니는 이제 안 적을래', CHANGE)
    const card = (await screen.findByText('단백질 기록 바꾸기')).closest('.rdc-card') as HTMLElement
    expect(within(card).getByText('보충제')).toBeInTheDocument()
    expect(within(card).getByText('숨김')).toBeInTheDocument()
    expect(within(card).getByText('이전에 적은 값은 지우지 않고 남겨요')).toBeInTheDocument()
    expect(within(card).getByText('115~160g')).toBeInTheDocument()
    expect(within(card).getByText('150g')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '이대로 바꾸기' }))
    expect(await screen.findByText('바꿨어요 · 단백질 기록')).toBeInTheDocument()
    const after = (await getTracker(tr.uid))!
    expect(after.fields.find((f) => f.key === 'f3')?.hidden).toBe(true)
    expect(after.fields.find((f) => f.name === '보충제')?.type).toBe('check')
    expect(after.goal).toMatchObject({ lo: 150, source: 'user' })
    expect((await listEntries(tr.uid))[0].values.f3).toBe('점심') // 숨긴 칸의 기록은 그대로
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(await screen.findByText('바꾸기 전으로 되돌렸어요.')).toBeInTheDocument()
    expect((await getTracker(tr.uid))!.fields).toHaveLength(3)
  })

  it('change is not applied when the tracker changed after the suggestion', async () => {
    const tr = await createTracker(SPEC)
    mount()
    const CHANGE = [L({ t: 'meta', topic: 'fitness', title: '바꾸기', summary: '이름' }), L({ t: 'text', text: '이름을 바꿔요.' }), L({ t: 'trackerChange', trackerUid: tr.uid, name: '단백질' })].join('\n')
    await say('이름을 단백질로 바꿔줘', CHANGE)
    await screen.findByText('단백질 기록 바꾸기')
    await db.trackers.where('uid').equals(tr.uid).modify({ name: '내가 고친 이름' })
    fireEvent.click(screen.getByRole('button', { name: '이대로 바꾸기' }))
    expect(await screen.findByText('제안을 받은 뒤 기록장이 바뀌었어요. 덮어쓰지 않았어요.')).toBeInTheDocument()
    expect((await getTracker(tr.uid))!.name).toBe('내가 고친 이름')
  })

  it('delete asks to confirm, then removes the tracker and its entries', async () => {
    const tr = await createTracker(SPEC)
    await addEntry(tr.uid, { f1: 30 })
    mount()
    const DEL = [L({ t: 'meta', topic: 'fitness', title: '기록장 삭제', summary: '단백질 기록 삭제' }), L({ t: 'text', text: '단백질 기록을 지울게요.' }), L({ t: 'trackerDelete', trackerUid: tr.uid })].join('\n')
    await say('단백질 기록 메뉴 지워줘', DEL)
    fireEvent.click(await screen.findByRole('button', { name: '삭제하기' }))
    expect(await screen.findByText('적은 기록 1개도 함께 지워져요. 되돌릴 수 없어요.')).toBeInTheDocument()
    expect(await getTracker(tr.uid)).toBeDefined() // 확인 전에는 그대로
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }))
    expect(await screen.findByText('삭제했어요 · 단백질 기록')).toBeInTheDocument()
    expect(await getTracker(tr.uid)).toBeUndefined()
    expect(await listEntries(tr.uid)).toHaveLength(0)
  })

  it("next chat's fact pack carries tracker facts", async () => {
    const tr = await createTracker(SPEC)
    await addEntry(tr.uid, { f1: 30, f2: '그릭요거트' }); await addEntry(tr.uid, { f1: 54 })
    const pack = await collectFactPack()
    expect(pack.counts.trackers).toBe(1)
    expect(pack.facts[`tr:${tr.uid}:f1:today`].value).toBe(84)
    expect(pack.series[`tr:${tr.uid}:f1:daily7`].points.at(-1)?.v).toBe(84)
    const data = JSON.stringify(pack.data)
    expect(data).toContain('단백질 기록')
    expect(data).toContain('그릭요거트') // 글 칸은 사용자 데이터 칸에(지시 아님)
  })
})
