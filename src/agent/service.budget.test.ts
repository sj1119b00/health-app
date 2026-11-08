import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentService, type CallPhase } from './service'
import { initialCoach, saveCoach } from '../ai/storage'
import type { Provider } from '../ai/controller'

/** 채팅 호출 옵션(스펙 5.3): 예산 90초는 차례가 온 뒤부터, 연장 +60초 최대 240초, 재요청은 남은 예산 40초 이상일 때만 */
const CHAT = { label: 'chat' as const, budgetMs: 90_000, maxBudgetMs: 240_000, minRepairMs: 40_000, queueMs: 120_000 }
const build = () => JSON.stringify({ instruction: 'answer', data: {} })
const parse = (raw: string) => { if (raw === 'bad') throw new Error('INVALID_RESPONSE'); return raw }
const repair = (code: string) => (code === 'INVALID_RESPONSE' ? 'FIX' : undefined)
const label = (p: CallPhase) => (p.kind === 'queue' ? `queue:${p.ahead}` : p.kind)

function provider(): Provider {
  return {
    getChatGPTConnection: vi.fn().mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a', registrationId: 'r' }),
    connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(),
    listChatGPTModels: vi.fn().mockResolvedValue([{ slug: 'model', displayName: 'Model' }]),
    requestChatGPT: vi.fn(),
  }
}
/** 네이티브 흉내: 요청은 끝날 때까지 걸려 있고, cancelChatGPT를 부르면 그 요청이 실제로 끊긴다 */
function nativeWithCancel() {
  const p = provider()
  const pending: { resolve: (s: string) => void; reject: (e: Error) => void }[] = []
  vi.mocked(p.requestChatGPT).mockImplementation(() => new Promise<string>((resolve, reject) => { pending.push({ resolve, reject }) }))
  p.cancelChatGPT = vi.fn(async () => { pending.at(-1)?.reject(new Error('ChatGPT request canceled.')); return true })
  return { p, pending }
}

beforeEach(() => { vi.useFakeTimers(); saveCoach({ ...initialCoach(), consent: true, model: 'model' }) })
afterEach(() => { vi.useRealTimers(); localStorage.clear() })

describe('호출별 예산·단계·연장·진짜 취소', () => {
  it('queue then budget: waiting behind a slow home job does not eat the chat budget, and phases are real', async () => {
    const { p, pending } = nativeWithCancel()
    const home = new AgentService(p).homeTip({ date: '2026-11-08', catalog: [], routines: [], sessions: [], facts: [], consultation: [] }, 'ko')
    await vi.waitFor(() => expect(pending).toHaveLength(1))
    const phases: string[] = []
    const chat = new AgentService(p).consult(build, parse, repair, { ...CHAT, onPhase: (x) => phases.push(label(x)) })
    await vi.advanceTimersByTimeAsync(50_000)
    expect(phases).toEqual(['queue:tip'])
    pending[0].resolve(JSON.stringify({ kind: 'tip', text: '꾸준히 하고 있어요' })) // i18n-ok: 테스트 데이터
    await home.catch(() => {})
    await vi.waitFor(() => expect(pending).toHaveLength(2))
    expect(phases).toEqual(['queue:tip', 'connect', 'send'])
    await vi.advanceTimersByTimeAsync(89_000) // 차례가 온 뒤 89초 — 줄에서 기다린 50초는 예산에서 빠진다
    pending[1].resolve('answer')
    await expect(chat).resolves.toBe('answer')
    expect(phases).toEqual(['queue:tip', 'connect', 'send', 'parse'])
  })

  it('no queue phase when nothing is ahead', async () => {
    const p = provider(); vi.mocked(p.requestChatGPT).mockResolvedValue('answer')
    const phases: string[] = []
    await expect(new AgentService(p).consult(build, parse, repair, { ...CHAT, onPhase: (x) => phases.push(label(x)) })).resolves.toBe('answer')
    expect(phases).toEqual(['connect', 'send', 'parse'])
  })

  it('keep waiting really postpones TIMEOUT, and the timeout really cancels the native request', async () => {
    const { p } = nativeWithCancel()
    const s = new AgentService(p)
    const out = s.consult(build, parse, repair, CHAT)
    let settled = false; out.catch(() => {}).finally(() => { settled = true })
    await vi.advanceTimersByTimeAsync(89_000)
    expect(settled).toBe(false)
    expect(s.extend(60_000)).toBe(true)
    await vi.advanceTimersByTimeAsync(60_000) // 149초
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1_100)
    await expect(out).rejects.toThrow('TIMEOUT')
    s.dispose() // 화면이 사라져도 이미 보낸 취소를 또 보내지 않는다
    expect(p.cancelChatGPT).toHaveBeenCalledTimes(1)
  })

  it('extend refuses beyond the 240 s cap', async () => {
    const { p } = nativeWithCancel()
    const s = new AgentService(p)
    const out = s.consult(build, parse, repair, CHAT); out.catch(() => {})
    await vi.advanceTimersByTimeAsync(1_000)
    expect(s.extend(60_000)).toBe(true) // 150
    expect(s.extend(60_000)).toBe(true) // 210
    expect(s.extend(60_000)).toBe(false) // 270 > 240
    expect(s.remainingMs()).toBeGreaterThan(200_000)
    s.cancel(); await expect(out).rejects.toThrow('CANCELLED')
  })

  it('stop during the request cancels natively and frees the queue at once', async () => {
    const { p, pending } = nativeWithCancel()
    const a = new AgentService(p), b = new AgentService(p)
    const first = a.consult(build, parse, repair, CHAT)
    await vi.waitFor(() => expect(pending).toHaveLength(1))
    const phases: string[] = []
    const second = b.consult(build, parse, repair, { ...CHAT, onPhase: (x) => phases.push(label(x)) })
    a.cancel()
    await expect(first).rejects.toThrow('CANCELLED')
    expect(p.cancelChatGPT).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(pending).toHaveLength(2)) // 끊긴 요청이 바로 끝나 다음 질문이 곧장 간다
    pending[1].resolve('answer')
    await expect(second).resolves.toBe('answer')
    expect(a.lastCancelReachedNative).toBe(true)
  })

  it('an older binary without native cancel: the next question waits honestly behind the unfinished one', async () => {
    const p = provider()
    let finish!: (s: string) => void
    vi.mocked(p.requestChatGPT).mockImplementationOnce(() => new Promise<string>((r) => { finish = r })).mockResolvedValue('answer')
    const a = new AgentService(p)
    const first = a.consult(build, parse, repair, CHAT)
    await vi.waitFor(() => expect(p.requestChatGPT).toHaveBeenCalledTimes(1))
    a.cancel(); await expect(first).rejects.toThrow('CANCELLED')
    const phases: string[] = []
    const second = new AgentService(p).consult(build, parse, repair, { ...CHAT, onPhase: (x) => phases.push(label(x)) })
    await vi.advanceTimersByTimeAsync(0)
    expect(phases).toEqual(['queue:chat'])
    finish('late')
    await expect(second).resolves.toBe('answer')
  })

  it('repairs the format once while 40 s or more remain, and shows the repair step', async () => {
    const p = provider(); vi.mocked(p.requestChatGPT).mockResolvedValueOnce('bad').mockResolvedValueOnce('fixed')
    const phases: string[] = []
    await expect(new AgentService(p).consult(build, parse, repair, { ...CHAT, onPhase: (x) => phases.push(label(x)) })).resolves.toBe('fixed')
    expect(phases).toEqual(['connect', 'send', 'parse', 'repair', 'parse'])
    expect(JSON.parse(vi.mocked(p.requestChatGPT).mock.calls[1][0]).instruction).toContain('FIX')
  })

  it('skips the repair when less than 40 s of budget is left', async () => {
    const p = provider()
    let late!: (s: string) => void
    vi.mocked(p.requestChatGPT).mockImplementationOnce(() => new Promise<string>((r) => { late = r }))
    const out = new AgentService(p).consult(build, parse, repair, CHAT)
    await vi.waitFor(() => expect(p.requestChatGPT).toHaveBeenCalledTimes(1))
    await vi.advanceTimersByTimeAsync(60_000) // 남은 예산 30초
    late('bad')
    await expect(out).rejects.toThrow('INVALID_RESPONSE')
    expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
  })
})
