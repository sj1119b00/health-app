import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Connection, Provider } from './controller'
import { loadCoach, saveCoach } from './storage'
import { enableAI, disableAI, shouldOfferAI, wasAIAsked, ensureModel } from './aiSwitch'
import { recordAIError } from './lastError'
import AIFirstOffer from './AIFirstOffer'
import AISettingsGroupRaw from './AISettingsGroup'
import { MemoryRouter } from 'react-router-dom'
import { loadLayout, saveLayout } from '../home/layoutStore'
import { DEFAULT_ORDER, emptyLayout } from '../home/blueprint'

// 나 탭 AI 묶음은 연결 알림의 "열기"로 이동하므로 라우터 안에서 그린다
const AISettingsGroup = (props: { provider: Provider }) => <MemoryRouter><AISettingsGroupRaw {...props} /></MemoryRouter>

const m = vi.hoisted(() => ({ confirm: vi.fn(), alert: vi.fn() }))
vi.mock('../lib/dialog', () => ({ appConfirm: m.confirm, appAlert: m.alert }))

function fake(start: Partial<Connection> = {}) {
  let c: Connection = { supported: true, connected: false, planEnabled: false, ...start }
  const p = {
    getChatGPTConnection: vi.fn(async () => c),
    connectChatGPT: vi.fn(async () => (c = { ...c, connected: true, planEnabled: true, account: 'me@x.com' })),
    disconnectChatGPT: vi.fn(async () => { c = { ...c, connected: false, planEnabled: false } }),
    listChatGPTModels: vi.fn(async () => [{ slug: 'gpt-a', displayName: 'A' }, { slug: 'gpt-b', displayName: 'B' }]),
    requestChatGPT: vi.fn(),
  }
  return p as typeof p & Provider
}
beforeEach(() => { cleanup(); localStorage.clear(); m.confirm.mockReset().mockResolvedValue(true); m.alert.mockReset().mockResolvedValue(undefined) })
afterEach(cleanup)

describe('aiSwitch', () => {
  it('offers once, only in the app, only after a workout, only while off', () => {
    expect(shouldOfferAI({ supported: true }, 1)).toBe(true)
    expect(shouldOfferAI({ supported: false }, 1)).toBe(false)
    expect(shouldOfferAI({ supported: true }, 0)).toBe(false)
    saveCoach({ ...loadCoach(), consent: true })
    expect(shouldOfferAI({ supported: true }, 1)).toBe(false)
  })
  it('enabling consents, signs in when needed and picks a model', async () => {
    const p = fake()
    await enableAI(p)
    expect(p.connectChatGPT).toHaveBeenCalledTimes(1)
    expect(loadCoach()).toMatchObject({ consent: true, model: 'gpt-a' })
    expect(wasAIAsked()).toBe(true)
  })
  it('keeps a still-available model and skips sign-in when connected', async () => {
    saveCoach({ ...loadCoach(), model: 'gpt-b' })
    const p = fake({ connected: true, planEnabled: true })
    await enableAI(p)
    expect(p.connectChatGPT).not.toHaveBeenCalled()
    expect(loadCoach().model).toBe('gpt-b')
  })
  it('disabling withdraws consent and automatic transfer', () => {
    saveCoach({ ...loadCoach(), consent: true, autoDaily: true })
    disableAI()
    expect(loadCoach()).toMatchObject({ consent: false, autoDaily: false })
  })
})

describe('AIFirstOffer', () => {
  it('"Not now" closes without consent and never asks again', async () => {
    const p = fake()
    render(<AIFirstOffer workouts={1} blocked={false} provider={p} />)
    fireEvent.click(await screen.findByRole('button', { name: /지금은 안 할게요|Not now/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(loadCoach().consent).toBe(false)
    cleanup(); render(<AIFirstOffer workouts={2} blocked={false} provider={p} />)
    await waitFor(() => expect(p.getChatGPTConnection).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('stays closed while a workout is in progress or with no workouts', async () => {
    const p = fake()
    render(<><AIFirstOffer workouts={1} blocked provider={p} /><AIFirstOffer workouts={0} blocked={false} provider={p} /></>)
    await new Promise((r) => setTimeout(r, 30))
    expect(p.getChatGPTConnection).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('"Turn on AI" signs in and closes', async () => {
    const p = fake()
    render(<AIFirstOffer workouts={1} blocked={false} provider={p} />)
    expect(await screen.findByText(/신체 정보|body info you entered/)).toBeInTheDocument() // 보내는 것(신체 정보 포함)을 켜기 전에 보여준다
    expect(screen.getByText(/로그인 정보|Sign-in details/)).toBeInTheDocument() // 보내지 않는 것도
    fireEvent.click(screen.getByRole('button', { name: /AI 켜기|Turn on AI/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(loadCoach().consent).toBe(true)
  })
})

describe('AISettingsGroup', () => {
  it('is hidden where ChatGPT is not supported (web, release-locked builds)', async () => {
    const p = fake({ supported: false })
    const { container } = render(<AISettingsGroup provider={p} />)
    await waitFor(() => expect(p.getChatGPTConnection).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
  it('switch on goes through the consent sheet; switch off is immediate', async () => {
    const p = fake()
    render(<AISettingsGroup provider={p} />)
    const sw = await screen.findByRole('switch', { name: /AI 기능|AI features/ })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw)
    fireEvent.click(await screen.findByRole('button', { name: /동의하고 로그인|Agree and sign in/ }))
    await waitFor(() => expect(screen.getByRole('switch', { name: /AI 기능|AI features/ })).toHaveAttribute('aria-checked', 'true'))
    expect(await screen.findByText(/me@x.com/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: /AI 기능|AI features/ }))
    expect(loadCoach().consent).toBe(false)
  })
  it('reset puts the default order back after confirming', async () => {
    saveLayout({ ...emptyLayout(), order: [...DEFAULT_ORDER].reverse(), composedAt: '2026-01-01T00:00:00.000Z', hidden: ['flow'], pinned: ['tablePR'] })
    render(<AISettingsGroup provider={fake()} />)
    fireEvent.click(await screen.findByRole('button', { name: /홈 배치 처음으로|Reset home layout/ }))
    await waitFor(() => expect(loadLayout()).toMatchObject({ order: DEFAULT_ORDER, fills: {}, hidden: [], pinned: [] }))
    expect(loadLayout()?.composedAt).not.toBeNull() // 초기화 시각이 있어야 곧바로 다시 짜지 않는다(주 1회 주기 그대로)
  })
})

describe('진단·자동 복구', () => {
  it('켜져 있는데 모델이 비었으면 첫 모델로 채운다(이미 있으면 그대로)', async () => {
    saveCoach({ ...loadCoach(), consent: true, model: '' })
    await ensureModel(fake({ connected: true, planEnabled: true }))
    expect(loadCoach().model).toBe('gpt-a')
    saveCoach({ ...loadCoach(), model: 'gpt-b' })
    await ensureModel(fake({ connected: true, planEnabled: true }))
    expect(loadCoach().model).toBe('gpt-b')
  })
  it('설정 › AI에 최근 AI 오류를 보여 준다', async () => {
    saveCoach({ ...loadCoach(), consent: true, model: 'gpt-a' })
    recordAIError('home', new Error('MODEL_UNAVAILABLE'))
    render(<AISettingsGroup provider={fake({ connected: true, planEnabled: true })} />)
    expect(await screen.findByText(/최근 AI 오류 · 홈 배치|Last AI error · Home layout/)).toBeInTheDocument()
    expect(screen.getByText(/MODEL_UNAVAILABLE/)).toBeInTheDocument()
  })
})

describe('연결 확인 실패', () => {
  it('상태 확인이 실패해도 AI 그룹을 숨기지 않고 원인과 연결 초기화를 보여 준다', async () => {
    const p = fake()
    p.getChatGPTConnection.mockRejectedValueOnce(new Error('ChatGPT connection storage is unavailable. Reconnect your account.'))
    const reset = vi.fn(async () => {})
    render(<AISettingsGroup provider={{ ...p, resetChatGPT: reset }} />)
    expect(await screen.findByText(/storage is unavailable/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /연결 초기화|Reset connection/ }))
    await waitFor(() => expect(reset).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText(/storage is unavailable/)).not.toBeInTheDocument())
  })
})
