import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AgentService } from './service'
import { initialCoach, saveCoach } from '../ai/storage'
import type { Provider } from '../ai/controller'
import type { AgentContext } from './types'

const context: AgentContext = { date: '2026-11-05', catalog: [], routines: [], sessions: [], facts: [], consultation: [] }
const tip = (text: string) => JSON.stringify({ kind: 'tip', text })
function provider(): Provider {
  return { getChatGPTConnection: vi.fn().mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a', registrationId: 'r' }), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(),
    listChatGPTModels: vi.fn().mockResolvedValue([{ slug: 'model', displayName: 'Model' }]), requestChatGPT: vi.fn() }
}
beforeEach(() => saveCoach({ ...initialCoach(), consent: true, model: 'model' }))
afterEach(() => localStorage.clear())

it('home tip: one call, returns the validated line in the asked language', async () => {
  const p = provider(); vi.mocked(p.requestChatGPT).mockResolvedValue(tip('Legs are up next.'))
  await expect(new AgentService(p).homeTip(context, 'en')).resolves.toBe('Legs are up next.')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
  expect(JSON.parse(vi.mocked(p.requestChatGPT).mock.calls[0][0]).instruction).toContain('English')
})

it('home tip: a line with made-up numbers is refused, asked once more with the repair note, then fails', async () => {
  const p = provider(); vi.mocked(p.requestChatGPT).mockResolvedValue(tip('You lifted 20% more.'))
  await expect(new AgentService(p).homeTip(context, 'en')).rejects.toThrow('INVALID_RESPONSE')
  expect(p.requestChatGPT).toHaveBeenCalledTimes(2)
  expect(JSON.parse(vi.mocked(p.requestChatGPT).mock.calls[1][0]).instruction).toContain('FORMAT_REPAIR')
})

it('home tip: never asks without consent', async () => {
  saveCoach({ ...initialCoach(), consent: false, model: 'model' })
  const p = provider()
  await expect(new AgentService(p).homeTip(context, 'ko')).rejects.toThrow('CONSENT_REQUIRED')
  expect(p.requestChatGPT).not.toHaveBeenCalled()
})
