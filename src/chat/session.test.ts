import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import { initialCoach, saveCoach } from '../ai/storage'
import { loadAIError } from '../ai/lastError'
import { ChatSession, failKind } from './session'
import { fixturePack } from './fixtures'
import type { Provider } from '../ai/controller'

/* i18n-ok 파일 전체: 모델 답 픽스처 */
const L = (o: unknown) => JSON.stringify(o)
const meta = (memory: unknown[] = []) => L({ t: 'meta', topic: 'fitness', title: '벤치가 안 느는 이유', summary: '벤치 {{f:ex:1:plateau}} 정체 · 가슴 세트 감소', memory }) // i18n-ok
const conclusion = L({ t: 'text', text: '벤치프레스가 **{{f:ex:1:plateau}} {{f:ex:1:last}}**에서 멈춰 있어요.' }) // i18n-ok
const line = L({ t: 'line', series: ['ex:1:weekly'], range: '8w', takeaway: '최근 몇 주 같은 무게예요' }) // i18n-ok
const ANSWER = [meta(), conclusion, line].join('\n')

function provider(): Provider & { pending: { resolve: (s: string) => void; reject: (e: Error) => void }[] } {
  const pending: { resolve: (s: string) => void; reject: (e: Error) => void }[] = []
  return {
    pending,
    getChatGPTConnection: vi.fn().mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a', registrationId: 'r' }),
    connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(),
    listChatGPTModels: vi.fn().mockResolvedValue([{ slug: 'model', displayName: 'Model' }]),
    requestChatGPT: vi.fn(() => new Promise<string>((resolve, reject) => { pending.push({ resolve, reject }) })),
    cancelChatGPT: vi.fn(async () => { pending.at(-1)?.reject(new Error('ChatGPT request canceled.')); return true }),
  }
}
const session = (p: Provider) => new ChatSession({ provider: p, collect: async () => fixturePack(), lang: 'ko' }, () => {})

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open(); saveCoach({ ...initialCoach(), consent: true, model: 'model' }) })
afterEach(() => vi.useRealTimers())

describe('대화 세션 — 실제 단계만, 진짜 멈추기·연장(스펙 5장)', () => {
  it('steps follow real phases, counts are what was really read, and blocks land', async () => {
    const p = provider(), s = session(p)
    const sending = s.send('요즘 운동이 안 느는 것 같아') // i18n-ok
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    const t = s.turns[0]
    expect(t.steps.map((x) => `${x.key}:${x.state}`)).toEqual(['pack:done', 'connect:done', 'send:cur'])
    expect(t.counts).toMatchObject({ sessions: 8, routines: 2, body: true })
    expect(t.sentAt).toBeDefined()
    p.pending[0].resolve(ANSWER)
    await sending
    expect(t.status).toBe('done')
    expect(t.steps.map((x) => x.key)).toEqual(['pack', 'connect', 'send', 'parse'])
    expect(t.steps.every((x) => x.state === 'done')).toBe(true)
    expect(t.blocks.map((b) => b.t)).toEqual(['text', 'line'])
    expect(s.busy).toBe(false)
  })
  it('stop cancels the native request, reopens for the next question at once', async () => {
    const p = provider(), s = session(p)
    const first = s.send('q1')
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    s.stop()
    await first
    expect(s.turns[0].status).toBe('stopped')
    expect(p.cancelChatGPT).toHaveBeenCalledTimes(1)
    expect(s.busy).toBe(false)
    const second = s.send('q2')
    await vi.waitFor(() => expect(p.pending).toHaveLength(2))
    p.pending[1].resolve(ANSWER)
    await second
    expect(s.turns.map((t) => t.status)).toEqual(['stopped', 'done'])
  })
  it('keep waiting really extends: 90 → 150 → 210 s, then no more past 240 s; slow notice at 25 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const p = provider(), s = session(p)
    const sending = s.send('q')
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    expect(s.slowVisible()).toBe(false)
    await vi.advanceTimersByTimeAsync(25_000)
    expect(s.slowVisible()).toBe(true)
    expect(s.keepWaiting()).toBe(true)
    expect(s.slowVisible()).toBe(false) // 연장한 뒤엔 마감이 가까워질 때 다시
    await vi.advanceTimersByTimeAsync(110_000) // 135초
    expect(s.slowVisible()).toBe(true)
    expect(s.keepWaiting()).toBe(true) // 210초
    expect(s.canKeepWaiting()).toBe(false) // 270 > 240
    expect(s.keepWaiting()).toBe(false)
    await vi.advanceTimersByTimeAsync(80_000)
    await sending
    expect(s.turns[0].status).toBe('failed')
    expect(s.turns[0].error).toBe('TIMEOUT')
    expect(p.cancelChatGPT).toHaveBeenCalled()
  })
  it('a bad format is asked once more and shows the repair step', async () => {
    const p = provider(), s = session(p)
    const sending = s.send('q')
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    p.pending[0].resolve('미안해요, 형식을 몰라요') // i18n-ok
    await vi.waitFor(() => expect(p.pending).toHaveLength(2))
    expect(s.turns[0].steps.map((x) => x.key)).toContain('repair')
    p.pending[1].resolve(ANSWER)
    await sending
    expect(s.turns[0].status).toBe('done')
  })
  it('each finished turn saves a partial summary and the memory; end() completes it without the model', async () => {
    const p = provider(), s = session(p)
    const sending = s.send('벤치 정체를 꼭 풀고 싶어') // i18n-ok
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    p.pending[0].resolve([meta([{ kind: 'goal', text: '벤치 정체를 풀고 싶어 함' }]), conclusion].join('\n')) // i18n-ok
    await sending
    const rec = (await db.aiChats.toArray())[0]
    expect(rec).toMatchObject({ uid: s.uid, status: 'partial', turns: 1, title: '벤치가 안 느는 이유' }) // i18n-ok
    expect(rec.lines[0]).toMatch(/^벤치 \d주째 정체/) // i18n-ok: 사실 값이 실제 숫자로 바뀌어 저장된다
    expect((await db.aiMemory.toArray()).map((m) => m.text)).toEqual(['벤치 정체를 풀고 싶어 함']) // i18n-ok
    const calls = vi.mocked(p.requestChatGPT).mock.calls.length
    const sum = await s.end()
    expect(sum.newMemory).toHaveLength(1)
    expect(sum.lines).toHaveLength(1)
    expect((await db.aiChats.toArray())[0].status).toBe('complete')
    expect(vi.mocked(p.requestChatGPT).mock.calls.length).toBe(calls)
  })
  it('leaving while waiting cancels natively and keeps the summary saved so far', async () => {
    const p = provider(), s = session(p)
    const first = s.send('q1')
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    p.pending[0].resolve(ANSWER)
    await first
    const second = s.send('q2')
    await vi.waitFor(() => expect(p.pending).toHaveLength(2))
    s.dispose()
    await second
    expect(p.cancelChatGPT).toHaveBeenCalledTimes(1)
    await vi.waitFor(async () => expect((await db.aiChats.toArray())[0]).toMatchObject({ status: 'complete', turns: 1 }))
  })
  it('a StrictMode remount (dispose before any question) is revived; a real leave is not', async () => {
    const p = provider(), s = session(p)
    s.dispose(); s.attach()
    const sending = s.send('q')
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    p.pending[0].resolve(ANSWER)
    await sending
    s.dispose(); s.attach()
    await s.send('q2')
    expect(s.turns).toHaveLength(1)
  })
  it('a usage-limit failure is recorded for Settings › AI and classified for the failure card', async () => {
    const p = provider(), s = session(p)
    vi.mocked(p.requestChatGPT).mockRejectedValueOnce(new Error('ChatGPT subscription usage limit reached. Wait for the limit to reset.'))
    await s.send('q')
    expect(s.turns[0].status).toBe('failed')
    expect(failKind(s.turns[0].error!)).toBe('usage')
    expect(loadAIError()).toMatchObject({ where: 'chat' })
    expect(await db.aiChats.count()).toBe(0) // 답이 없던 대화는 저장하지 않는다
    expect(failKind('NOT_CONNECTED')).toBe('connection')
    expect(failKind('TIMEOUT')).toBe('timeout')
    expect(failKind('INVALID_RESPONSE')).toBe('format')
  })
  it('retry removes the failed turn and asks the same question again', async () => {
    const p = provider(), s = session(p)
    vi.mocked(p.requestChatGPT).mockRejectedValueOnce(new Error('NETWORK'))
    await s.send('같은 질문') // i18n-ok
    const retry = s.retry(s.turns[0].id)
    await vi.waitFor(() => expect(p.pending).toHaveLength(1))
    p.pending[0].resolve(ANSWER)
    await retry
    expect(s.turns.map((t) => [t.question, t.status])).toEqual([['같은 질문', 'done']]) // i18n-ok
  })
})
