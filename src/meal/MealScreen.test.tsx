import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import { clearDialogs } from '../lib/dialog'
import AppDialog from '../components/AppDialog'
import { ToastHost } from '../components/rd/Toast'
import { initialCoach, saveCoach } from '../ai/storage'
import type { Provider } from '../ai/controller'
import MealScreen from './MealScreen'
import { HomeMealRow } from './HomeMealRow'
import { addMeal, listMeals } from './store'
import type { MealItem } from './types'

configure({ asyncUtilTimeout: 4000 })
const RICE: MealItem = { name: '흰쌀밥', amount: '1공기, 약 200g', kcal: { lo: 280, hi: 340 }, carbs: { lo: 63, hi: 72 }, protein: { lo: 6, hi: 7 }, fat: { lo: 1, hi: 1 } }
const REPLY = JSON.stringify({ items: [{ name: '흰쌀밥', amount: '1공기, 약 200g', kcal: [280, 340], carbs: [63, 72], protein: [6, 7], fat: [1, 1] }] })
const ON = { supported: true, connected: true, planEnabled: true, account: 'me' }
const OFF = { supported: true, connected: false, planEnabled: false }
function makeProvider(over: Partial<Provider> = {}): Provider {
  return {
    getChatGPTConnection: vi.fn(async () => ON), connectChatGPT: vi.fn(async () => ON), disconnectChatGPT: vi.fn(async () => {}),
    listChatGPTModels: vi.fn(async () => [{ slug: 'm', displayName: 'M' }]), requestChatGPT: vi.fn(async () => REPLY), ...over,
  }
}
function show(provider = makeProvider()) {
  render(
    <MemoryRouter initialEntries={['/', '/meals']} initialIndex={1}>
      <Routes>
        <Route path="/" element={<p>HOME</p>} />
        <Route path="/settings" element={<p>SETTINGS</p>} />
        <Route path="/meals" element={<MealScreen provider={provider} />} />
      </Routes>
      <AppDialog /><ToastHost />
    </MemoryRouter>,
  )
  return provider
}
const aiOn = () => saveCoach({ ...initialCoach(), consent: true, model: 'm' })
const agreed = () => localStorage.setItem('gritset.meal.sendConsent.v1', '1')
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000)
async function estimate(note = '흰쌀밥 한 공기') {
  fireEvent.change(await screen.findByLabelText('한 줄 설명 (선택)'), { target: { value: note } })
  fireEvent.click(screen.getByRole('button', { name: '대략 계산하기' }))
}
const back = () => fireEvent.click(screen.getByRole('button', { name: '뒤로' }))

beforeEach(async () => { cleanup(); localStorage.clear(); clearDialogs(); await db.delete(); await db.open() })

describe('식단 화면 흐름', () => {
  it('처음 계산할 때 전송 동의를 묻고, 거절하면 아무것도 보내지 않는다', async () => {
    aiOn(); const p = show()
    await estimate()
    const dlg = await screen.findByRole('alertdialog')
    expect(dlg).toHaveTextContent('음식 사진을 ChatGPT로 보낼까요?')
    fireEvent.click(within(dlg).getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(p.requestChatGPT).not.toHaveBeenCalled()
    expect(screen.getByLabelText('한 줄 설명 (선택)')).toHaveValue('흰쌀밥 한 공기')
  })

  it('계산 → 확인 → 저장하면 범위 그대로 기록되고 목록으로 돌아온다', async () => {
    aiOn(); agreed(); show()
    await estimate()
    await screen.findByRole('heading', { name: '맞는지 확인해 주세요' })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByRole('heading', { name: '식단' })
    const [m] = await listMeals()
    expect(m).toMatchObject({ source: 'text', note: '흰쌀밥 한 공기', items: [RICE] })
  })

  it('목록과 확인 화면을 오갈 때 맨 위에서 시작한다(저장하고 오면 오늘 합계가 바로 보이게)', async () => {
    const top = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    aiOn(); agreed(); show()
    await estimate()
    await screen.findByRole('heading', { name: '맞는지 확인해 주세요' })
    expect(top).toHaveBeenCalledTimes(1)
    expect(top).toHaveBeenLastCalledWith(0, 0)
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByRole('heading', { name: '식단' })
    expect(top).toHaveBeenCalledTimes(2)
    top.mockRestore()
  })

  it('저장 전 결과에서 뒤로 가면 먼저 묻는다: 남으면 그대로, 나가면 버린다', async () => {
    aiOn(); agreed(); show()
    await estimate()
    await screen.findByRole('heading', { name: '맞는지 확인해 주세요' })
    back()
    const dlg = await screen.findByRole('alertdialog')
    expect(dlg).toHaveTextContent('저장하지 않고 나갈까요?')
    fireEvent.click(within(dlg).getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByDisplayValue('흰쌀밥')).toBeInTheDocument()
    back()
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '나가기' }))
    await screen.findByRole('heading', { name: '식단' })
    expect(await listMeals()).toEqual([])
  })

  it('저장된 기록 고치기: 제목이 고치기이고, 안 바꿨으면 조용히 나가고 바꿨으면 묻는다', async () => {
    aiOn(); await addMeal({ source: 'text', items: [RICE] }); show()
    fireEvent.click(await screen.findByRole('button', { name: /눌러서 고치기$/ }))
    await screen.findByRole('heading', { name: '기록 고치기' })
    back()
    await screen.findByRole('heading', { name: '식단' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: /눌러서 고치기$/ }))
    fireEvent.click(await screen.findByRole('button', { name: '양 늘리기' }))
    back()
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('저장하지 않고 나갈까요?')
  })

  it('기록 삭제는 확인한 뒤에만 지운다', async () => {
    aiOn(); await addMeal({ source: 'text', items: [RICE] }); show()
    fireEvent.click(await screen.findByRole('button', { name: /눌러서 고치기$/ }))
    fireEvent.click(await screen.findByRole('button', { name: '이 기록 삭제' }))
    const dlg = await screen.findByRole('alertdialog')
    expect(dlg).toHaveTextContent('이 식단 기록을 삭제할까요?')
    fireEvent.click(within(dlg).getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect((await listMeals()).length).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: '이 기록 삭제' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '이 기록 삭제' }))
    await screen.findByRole('heading', { name: '식단' })
    expect(await listMeals()).toEqual([])
  })

  it('AI가 켜져 있었으면 연결 확인이 끝나기 전에도 입력 칸을 보여 준다(안내문이 깜빡이지 않게)', async () => {
    aiOn(); show(makeProvider({ getChatGPTConnection: vi.fn(() => new Promise<never>(() => {})) }))
    expect(await screen.findByText('사진 찍기')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '설정에서 연결' })).toBeNull()
  })

  it('AI가 꺼져 있어도 기록은 보이고, 기록하기 칸은 이유와 설정으로 가는 길을 준다', async () => {
    await addMeal({ source: 'text', items: [RICE] })
    show(makeProvider({ getChatGPTConnection: vi.fn(async () => OFF) }))
    expect(await screen.findByText('흰쌀밥')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('link', { name: '설정에서 연결' }))
    expect(await screen.findByText('SETTINGS')).toBeInTheDocument()
  })

  it('지난 날을 누르면 그날 먹은 것이 펼쳐지고, 눌러서 고칠 수 있다', async () => {
    aiOn(); await addMeal({ source: 'text', items: [RICE] }, daysAgo(1)); show()
    const day = await screen.findByRole('button', { expanded: false })
    expect(screen.queryByRole('button', { name: /눌러서 고치기$/ })).toBeNull()
    fireEvent.click(day)
    fireEvent.click(await screen.findByRole('button', { name: /눌러서 고치기$/ }))
    await screen.findByRole('heading', { name: '기록 고치기' })
    expect(screen.getByDisplayValue('흰쌀밥')).toBeInTheDocument()
  })
})

describe('지난 기록 더 보기', () => {
  it('7일보다 오래된 기록은 "더 보기"를 눌러야 나오고, 더 없으면 버튼이 사라진다', async () => {
    aiOn()
    await addMeal({ source: 'text', items: [RICE] }, daysAgo(2))
    await addMeal({ source: 'text', items: [{ ...RICE, name: '오래된 김밥' }] }, daysAgo(20))
    show()
    await waitFor(() => expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(1))
    fireEvent.click(await screen.findByRole('button', { name: '더 보기' }))
    await waitFor(() => expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(2))
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    expect(screen.getByText('지난 기록')).toBeInTheDocument()
  })
  it('최근 7일에는 없고 더 오래된 기록만 있어도 더 보기로 닿을 수 있다', async () => {
    aiOn()
    await addMeal({ source: 'text', items: [RICE] }, daysAgo(40))
    show()
    fireEvent.click(await screen.findByRole('button', { name: '더 보기' }))
    fireEvent.click(await screen.findByRole('button', { name: '더 보기' }))
    await waitFor(() => expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(1))
  })
  it('오래된 기록이 없으면 더 보기가 없다', async () => {
    aiOn()
    await addMeal({ source: 'text', items: [RICE] }, daysAgo(2))
    show()
    await screen.findByRole('button', { expanded: false })
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
  })
})

describe('홈 식단 줄', () => {
  const home = (ai: boolean) => render(<MemoryRouter><HomeMealRow ai={ai} /></MemoryRouter>)
  it('AI도 없고 기록도 없으면 아무것도 그리지 않는다', async () => {
    const { container } = home(false)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
  it('AI가 꺼져 있어도 예전 기록이 있으면 들어갈 길을 남긴다', async () => {
    await addMeal({ source: 'text', items: [RICE] }, daysAgo(3))
    home(false)
    expect(await screen.findByRole('button', { name: '식단 기록 열기' })).toBeInTheDocument()
  })
  it('오늘 합계에서 숫자와 단위가 줄바꿈으로 갈라지지 않는다', async () => {
    await addMeal({ source: 'text', items: [RICE] })
    home(true)
    // 줄바꿈 없는 공백(U+00A0)인지 본다 — 찾기 도우미는 공백을 보통 공백으로 바꿔 버려서 글자 그대로 읽는다
    const text = (await screen.findByRole('button', { name: '식단 기록 열기' })).parentElement!.textContent
    expect(text).toContain('280~340\u00a0kcal')
    expect(text).toContain('단백질\u00a06~7g')
  })
})
