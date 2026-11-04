import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Connection, Provider } from './controller'
import { loadCoach, saveCoach } from './storage'
import { enableAI, disableAI, shouldOfferAI, wasAIAsked } from './aiSwitch'
import AIFirstOffer from './AIFirstOffer'
import AISettingsGroup from './AISettingsGroup'
import { loadLayout, saveLayout } from '../home/layoutStore'
import { DEFAULT_BLUEPRINT } from '../home/blueprint'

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
    expect(await screen.findByText(/체중·키·나이|weight, height or age/)).toBeInTheDocument() // 보내지 않는 것을 먼저 보여준다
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
    const sw = await screen.findByRole('button', { name: /AI 기능|AI features/ })
    expect(sw).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(sw)
    fireEvent.click(await screen.findByRole('button', { name: /AI 켜기|Turn on AI/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /AI 기능|AI features/ })).toHaveAttribute('aria-pressed', 'true'))
    expect(await screen.findByText(/me@x.com/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /AI 기능|AI features/ }))
    expect(loadCoach().consent).toBe(false)
  })
  it('reset puts the default three cards back after confirming', async () => {
    saveLayout({ items: [{ type: 'prBadge', size: 's' }], composedAt: '2026-01-01T00:00:00.000Z', hidden: ['x:'], pinned: ['y:'] })
    render(<AISettingsGroup provider={fake()} />)
    fireEvent.click(await screen.findByRole('button', { name: /홈 배치 처음으로|Reset home layout/ }))
    await waitFor(() => expect(loadLayout()).toMatchObject({ items: DEFAULT_BLUEPRINT, hidden: [], pinned: [] }))
  })
})
