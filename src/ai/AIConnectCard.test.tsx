// 나 탭 ChatGPT 연결 카드(캔버스 AIConnect.dc.html): 상태 칩·실제 경과 초 단계·실패 이유·처음 연결 알림 한 번.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import type { Connection, Provider } from './controller'
import { loadCoach, saveCoach } from './storage'
import AISettingsGroup from './AISettingsGroup'

const m = vi.hoisted(() => ({ confirm: vi.fn(), alert: vi.fn() }))
vi.mock('../lib/dialog', () => ({ appConfirm: m.confirm, appAlert: m.alert }))

/** 로그인(connectChatGPT)을 테스트가 직접 끝내거나 실패시키는 가짜 브리지 */
function bridge(start: Partial<Connection> = {}) {
  let c: Connection = { supported: true, connected: false, planEnabled: false, ...start }
  let finish: () => void = () => {}
  let fail: (e: Error) => void = () => {}
  const p = {
    getChatGPTConnection: vi.fn(async () => c),
    connectChatGPT: vi.fn(() => new Promise<Connection>((res, rej) => {
      finish = () => res(c = { ...c, connected: true, planEnabled: true, account: 'me@x.com' })
      fail = rej
    })),
    disconnectChatGPT: vi.fn(async () => { c = { ...c, connected: false, planEnabled: false } }),
    listChatGPTModels: vi.fn(async () => [{ slug: 'gpt-a', displayName: 'A' }]),
    requestChatGPT: vi.fn(),
  }
  return { p: p as typeof p & Provider, finish: () => act(async () => finish()), fail: (e: Error) => act(async () => fail(e)) }
}

function renderMe(provider: Provider) {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes>
        <Route path="/settings" element={<AISettingsGroup provider={provider} heading={<h1>나</h1>} />} />
        <Route path="/ai-routines" element={<p>coach-screen</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
const card = () => screen.getByRole('region', { name: 'ChatGPT 연결' })
const chip = () => screen.getAllByRole('status')[0]

beforeEach(() => { cleanup(); localStorage.clear(); m.confirm.mockReset().mockResolvedValue(true); m.alert.mockReset().mockResolvedValue(undefined) })
afterEach(cleanup)

describe('ChatGPT 연결 카드', () => {
  it('꺼져 있으면 칩 "AI 꺼짐"과 연결하기, 누르면 동의 시트(보내는 것/보내지 않는 것)부터 연다', async () => {
    const { p } = bridge()
    renderMe(p)
    expect(await screen.findByText('AI 꺼짐')).toBeInTheDocument()
    expect(within(card()).getByText('꺼져 있어요. 기록은 AI 없이도 다 돼요.')).toBeInTheDocument()
    fireEvent.click(within(card()).getByRole('button', { name: '연결하기' }))
    const sheet = await screen.findByRole('dialog', { name: 'ChatGPT로 연결해요' })
    expect(within(sheet).getByText('보내지 않는 것')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: '나중에' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(loadCoach().consent).toBe(false) // 나중에 = 동의 안 함
    expect(p.connectChatGPT).not.toHaveBeenCalled()
  })

  it('연결 중: 칩 "연결 확인 중" + 단계 옆에 실제 경과 초가 올라가고, 끝나면 연결됨 + 알림이 한 번 뜬다', async () => {
    const { p, finish } = bridge()
    renderMe(p)
    fireEvent.click(await screen.findByRole('button', { name: '연결하기' }))
    fireEvent.click(await screen.findByRole('button', { name: '동의하고 로그인' }))

    expect(await screen.findByText('연결 확인 중')).toBeInTheDocument()
    expect(within(card()).getByText('ChatGPT 로그인 창에서 기다리는 중')).toBeInTheDocument()
    const steps = within(card()).getByRole('list')
    expect(within(steps).getByText('로그인 창 열기')).toBeInTheDocument()
    const login = within(steps).getByText('ChatGPT에서 로그인').closest('li')!
    expect(login).toHaveAttribute('aria-current', 'step')
    expect(within(login).getByText('0초')).toBeInTheDocument()
    expect(await within(login).findByText('1초', {}, { timeout: 2000 })).toBeInTheDocument() // 정해진 시간이 아니라 실제로 센다
    expect(within(card()).getByRole('button', { name: '연결 취소' })).toBeInTheDocument()

    await finish()
    await waitFor(() => expect(within(card()).getByText('연결됐어요')).toBeInTheDocument())
    expect(chip()).toHaveTextContent('연결됨')
    expect(within(card()).getByText('me@x.com')).toBeInTheDocument() // 브리지가 준 계정만(지어내지 않음)
    expect(within(card()).queryByText('마지막 응답')).toBeNull() // 기록하지 않는 값은 행째 생략
    expect(screen.getAllByText('ChatGPT에 연결됐어요')).toHaveLength(1)
    expect(loadCoach()).toMatchObject({ consent: true, model: 'gpt-a' }) // enableAI 흐름 그대로

    // 상태가 다시 동기화돼도 알림이 또 뜨지 않는다
    act(() => { window.dispatchEvent(new Event('gritset-coach')) })
    await waitFor(() => expect(p.getChatGPTConnection.mock.calls.length).toBeGreaterThan(2))
    expect(screen.getAllByText('ChatGPT에 연결됐어요')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    expect(screen.getByText('coach-screen')).toBeInTheDocument()
  })

  it('이미 연결돼 있으면 들어와도 알림은 뜨지 않는다', async () => {
    saveCoach({ ...loadCoach(), consent: true, model: 'gpt-a' })
    const { p } = bridge({ connected: true, planEnabled: true, account: 'me@x.com' })
    renderMe(p)
    expect(await screen.findByText('연결됐어요')).toBeInTheDocument()
    expect(screen.queryByText('ChatGPT에 연결됐어요')).toBeNull()
  })

  // 네이티브(iOS·안드)는 account를 "이메일 [client_id]" 또는 "subject [client_id]"로 돌려준다 — 화면엔 이메일만
  it('계정 줄은 이메일만 보이고 뒤의 키값(client_id)은 숨긴다', async () => {
    saveCoach({ ...loadCoach(), consent: true, model: 'gpt-a' })
    const { p } = bridge({ connected: true, planEnabled: true, account: 'me@x.com [app_EMoamEEZ73f0CkXaXp7hrann]' })
    renderMe(p)
    await screen.findByText('연결됐어요')
    expect(within(card()).getByText('me@x.com')).toBeInTheDocument()
    expect(card()).not.toHaveTextContent('app_EMoamEEZ73f0CkXaXp7hrann')
    expect(card()).not.toHaveTextContent('[')
  })

  it('이메일이 없으면 계정 ID 대신 "연결됨"만 보인다', async () => {
    saveCoach({ ...loadCoach(), consent: true, model: 'gpt-a' })
    const { p } = bridge({ connected: true, planEnabled: true, account: 'auth0|user-123 [app_EMoamEEZ73f0CkXaXp7hrann]' })
    renderMe(p)
    await screen.findByText('연결됐어요')
    const dd = within(card()).getByText('계정').nextElementSibling
    expect(dd).toHaveTextContent('연결됨')
    expect(card()).not.toHaveTextContent('auth0|user-123')
    expect(card()).not.toHaveTextContent('app_')
  })

  it('실패하면 칩 "연결 안 됨"과 실제 실패 이유를 보여 주고 "다시 연결"을 준다', async () => {
    saveCoach({ ...loadCoach(), consent: true })
    const { p, fail } = bridge()
    renderMe(p)
    fireEvent.click(await screen.findByRole('button', { name: '연결하기' })) // 이미 동의했으면 시트 없이 바로 로그인
    expect(await screen.findByText('연결 확인 중')).toBeInTheDocument()
    await fail(new Error('LOGIN_WINDOW_CLOSED'))
    const alert = await within(card()).findByRole('alert')
    expect(alert).toHaveTextContent('LOGIN_WINDOW_CLOSED')
    expect(alert).toHaveTextContent('기록과 설정은 그대로예요.')
    expect(chip()).toHaveTextContent('연결 안 됨')
    expect(within(card()).getByText('연결하지 못했어요')).toBeInTheDocument()
    expect(within(card()).queryByRole('list')).toBeNull() // 스피너·단계 뒤에 실패를 숨기지 않음
    expect(within(card()).getByRole('button', { name: '다시 연결' })).toBeInTheDocument()
    expect(screen.queryByText('ChatGPT에 연결됐어요')).toBeNull()
  })

  it('연결 취소: 단계가 사라지고, 늦게 끝난 로그인은 알림 없이 실제 상태만 반영한다', async () => {
    saveCoach({ ...loadCoach(), consent: true })
    const { p, finish } = bridge()
    renderMe(p)
    fireEvent.click(await screen.findByRole('button', { name: '연결하기' }))
    fireEvent.click(await within(card()).findByRole('button', { name: '연결 취소' }))
    expect(within(card()).queryByRole('list')).toBeNull()
    expect(within(card()).getByText('켜짐 · ChatGPT 연결이 필요해요')).toBeInTheDocument()
    await finish()
    await waitFor(() => expect(within(card()).getByText('연결됐어요')).toBeInTheDocument())
    expect(screen.queryByText('ChatGPT에 연결됐어요')).toBeNull()
  })

  it('연결 끊기는 확인창을 거쳐 브리지 연결을 끊는다', async () => {
    saveCoach({ ...loadCoach(), consent: true, model: 'gpt-a' })
    const { p } = bridge({ connected: true, planEnabled: true })
    renderMe(p)
    fireEvent.click(await within(await screen.findByRole('region', { name: 'ChatGPT 연결' })).findByRole('button', { name: '연결 끊기' }))
    await waitFor(() => expect(p.disconnectChatGPT).toHaveBeenCalledTimes(1))
    expect(m.confirm).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(chip()).toHaveTextContent('연결 안 됨'))
  })

  it('웹·잠금 빌드(미지원)에선 칩·카드 없이 제목과 나머지 설정만 그린다', async () => {
    const { p } = bridge({ supported: false })
    render(<MemoryRouter><AISettingsGroup provider={p} heading={<h1>나</h1>}><p>other-groups</p></AISettingsGroup></MemoryRouter>)
    await waitFor(() => expect(p.getChatGPTConnection).toHaveBeenCalled())
    expect(screen.getByText('나')).toBeInTheDocument()
    expect(screen.getByText('other-groups')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'ChatGPT 연결' })).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
