import type { Provider } from '../ai/controller'
import { AgentService, type CallPhase, type JobLabel } from '../agent/service'
import { clearAIError, loadAIError, recordAIError } from '../ai/lastError'
import { getLang, type Lang } from '../i18n'
import { MAX_TRACKERS } from '../tracker/types'
import type { ChatGPTProgress } from '../lib/chatgptNative'
import { collectFactPack } from './factPack'
import { makeChatPrompt } from './prompt'
import { parseAnswer, parseBlockLine, parseMetaLine, turnDigest, type ParseCtx } from './parse'
import { finishChat, forgetMemory, rememberAll, saveChat } from './store'
import { richText } from './rich'
import { pickChatModel } from './model'
import type { AIChatApplied, AIChatTracker, AIMemoryItem, Answer, ChatBlock, FactPack, Meta } from './types'

/**
 * AI 상담 대화 하나(스펙 5·9장). 화면이 열릴 때 새로 만들고, 화면이 사라지면 dispose — 대화 끝(모델을 부르지 않는다).
 * 대기 단계는 코드가 실제로 그 단계에 들어갈 때만 켠다(Fact Pack 계산 → 줄 서기 → 연결 확인 → 보냄 → [받음·쓰는 중] → 답 확인 → [재요청]).
 * 예산 90초(차례가 온 뒤부터), [계속 기다리기] = 실제 +60초(최대 240초), [멈추기] = 네이티브 요청 실제 취소.
 * 매 턴이 끝날 때마다 요약·기억을 저장해 두므로, 끝낼 때는 로컬에서 "완료"로만 바꾼다.
 */
export const CHAT_BUDGET_MS = 90_000
export const CHAT_MAX_MS = 240_000
export const CHAT_EXTEND_MS = 60_000
export const CHAT_SLOW_MS = 25_000
export const CHAT_MIN_REPAIR_MS = 40_000
export const CHAT_QUEUE_MS = 120_000
/** 연장한 뒤 느림 안내를 다시 보일 때(남은 예산) */
export const CHAT_RESLOW_MS = 20_000
const CHAT_REPAIR = 'CHAT_FORMAT_REPAIR: The previous reply could not be used. Answer again in the exact NDJSON format: the meta line first, then a text block with the conclusion, then the other blocks, one JSON object per line. No digits or % in prose (use {{f:id}} tokens), only ids that exist in data, no Markdown fences, no null values.'

export type StepKey = 'pack' | 'queue' | 'connect' | 'send' | 'created' | 'writing' | 'parse' | 'repair'
export interface WaitStep { key: StepKey; state: 'cur' | 'done'; at: number; end?: number; ahead?: JobLabel; blocks?: number }
export interface ChatTurn {
  id: string
  question: string
  status: 'working' | 'done' | 'failed' | 'stopped'
  steps: WaitStep[]
  /** 실제로 정리해 보낸 개수(대기 카드 1단계) */
  counts?: FactPack['counts']
  sentAt?: number
  /** [계속 기다리기]를 누른 횟수 */
  kept: number
  meta?: Meta
  blocks: ChatBlock[]
  /** 진행 이벤트로 받는 대로 보인 블록 수(M5) */
  streamed: number
  error?: string
  /** 멈추기가 네이티브 요청을 실제로 끊었나(옛 앱이면 false) */
  nativeCancel?: boolean
  /** 이 답이 쓴 사실(토큰 값) */
  pack?: FactPack
  /** 다음 턴 압축 서술에 붙일 사용자 결정(수락·거절 등) */
  decisions: string[]
}
export interface EndSummary { title: string; lines: string[]; newMemory: AIMemoryItem[]; applied: AIChatApplied[]; trackers: AIChatTracker[] }
export type FailKind = 'connection' | 'usage' | 'timeout' | 'format' | 'other'
/** 실패 원인을 쉬운 말 종류로(스펙 5.3 실패 카드) */
export function failKind(code: string): FailKind {
  if (/usage limit|usage is unavailable/i.test(code)) return 'usage'
  if (code === 'TIMEOUT') return 'timeout'
  if (code === 'INVALID_RESPONSE' || code === 'CONTEXT_TOO_LARGE') return 'format'
  if (/^(NOT_CONNECTED|PLAN_REQUIRED|IDENTITY_REQUIRED|ACCOUNT_CHANGED|UNSUPPORTED|CONSENT_REQUIRED|MODEL_REQUIRED|MODEL_UNAVAILABLE|MODEL_CHANGED|ACCESS_CHANGED)$/.test(code) || /reconnect|session expired|not granted|Connect ChatGPT/i.test(code)) return 'connection'
  return 'other'
}
export interface ChatDeps { provider: Provider; collect?: () => Promise<FactPack>; now?: () => number; lang?: Lang; uid?: string }

export class ChatSession {
  readonly uid: string
  readonly startedAt: string
  turns: ChatTurn[] = []
  newMemory: AIMemoryItem[] = []
  applied: AIChatApplied[] = []
  trackers: AIChatTracker[] = []
  declined = 0
  private readonly deps: ChatDeps
  private readonly onChange: () => void
  private lines: string[] = []
  private title = ''
  private userTexts: string[] = []
  private service?: AgentService
  private disposed = false
  private ended = false
  private saved = false
  private stopping = false
  /** 진행 중인 턴 저장(끝내기는 이걸 기다린다 — 답이 보인 직후 뒤로를 눌러도 요약·기억이 끝 시트에 나온다) */
  private saving: Promise<void> | null = null

  constructor(deps: ChatDeps, onChange: () => void) {
    this.deps = deps
    this.onChange = onChange
    this.uid = deps.uid ?? crypto.randomUUID()
    this.startedAt = new Date(this.now()).toISOString()
  }
  private now(): number { return this.deps.now?.() ?? Date.now() }
  private get lang(): Lang { return this.deps.lang ?? getLang() }
  private changed(): void { if (!this.disposed) this.onChange() }
  get busy(): boolean { return this.turns.some((t) => t.status === 'working') }
  get current(): ChatTurn | undefined { return this.turns.find((t) => t.status === 'working') }

  /** 지금 단계를 끝내고 다음 단계를 켠다(같은 단계가 다시 오면 앞의 것은 지운다 — 재요청 뒤 답 확인) */
  private step(turn: ChatTurn, key: StepKey, extra: Partial<WaitStep> = {}): void {
    const now = this.now()
    turn.steps = turn.steps.filter((s) => s.key !== key).map((s) => (s.state === 'cur' ? { ...s, state: 'done', end: now } : s))
    turn.steps.push({ key, state: 'cur', at: now, ...extra })
  }
  private closeSteps(turn: ChatTurn): void {
    const now = this.now()
    turn.steps = turn.steps.map((s) => (s.state === 'cur' ? { ...s, state: 'done', end: now } : s))
  }

  async send(question: string): Promise<void> {
    const q = question.trim()
    if (!q || this.busy || this.disposed || this.ended) return
    const turn: ChatTurn = { id: crypto.randomUUID(), question: q, status: 'working', steps: [], kept: 0, blocks: [], streamed: 0, decisions: [] }
    this.turns = [...this.turns, turn]
    this.userTexts.push(q)
    this.step(turn, 'pack')
    this.changed()
    let pack: FactPack
    try { pack = await (this.deps.collect ?? collectFactPack)() } catch (e) { this.fail(turn, e); return }
    if (this.disposed || turn.status !== 'working') return
    turn.pack = pack
    turn.counts = pack.counts
    const service = new AgentService(this.deps.provider)
    this.service = service
    const ctx: ParseCtx = { pack, userTexts: [...this.userTexts], trackersFull: pack.trackers.length >= MAX_TRACKERS, now: this.now() }
    const digests = this.turns.filter((t) => t !== turn && t.status === 'done').map((t) => turnDigest(t.question, t, t.decisions))
    try {
      const answer = await service.consult(
        () => makeChatPrompt({ pack, question: q, digests, lang: this.lang, trackersFull: ctx.trackersFull }),
        (raw) => parseAnswer(raw, ctx, { streamed: turn.streamed }),
        (code) => (code === 'INVALID_RESPONSE' && !turn.streamed ? CHAT_REPAIR : undefined),
        {
          label: 'chat', budgetMs: CHAT_BUDGET_MS, maxBudgetMs: CHAT_MAX_MS, minRepairMs: CHAT_MIN_REPAIR_MS, queueMs: CHAT_QUEUE_MS,
          pickModel: pickChatModel,
          onPhase: (p) => this.phase(turn, p),
          onProgress: (e) => this.progress(turn, e, ctx),
        },
      )
      if (this.disposed) return
      turn.meta = answer.meta
      turn.blocks = mergeStreamed(turn.blocks, turn.streamed, answer.blocks)
      turn.status = 'done'
      this.closeSteps(turn)
      if (loadAIError()?.where === 'chat') clearAIError()
      this.saving = this.saveTurn(turn, answer)
      await this.saving
      this.saving = null
    } catch (e) {
      if (this.disposed) return
      if (this.stopping || (e instanceof Error && e.message === 'CANCELLED')) {
        turn.status = 'stopped'
        this.closeSteps(turn)
      } else this.fail(turn, e)
    } finally {
      if (this.service === service) this.service = undefined
      turn.nativeCancel = service.lastCancelReachedNative
      service.dispose()
      this.stopping = false
      this.changed()
    }
  }

  private phase(turn: ChatTurn, p: CallPhase): void {
    if (p.kind === 'queue') this.step(turn, 'queue', { ahead: p.ahead })
    else if (p.kind === 'send') { this.step(turn, 'send'); turn.sentAt = this.now() }
    else this.step(turn, p.kind)
    this.changed()
  }
  /** 네이티브 SSE 진행 이벤트(M5): 받음 → 쓰는 중 → 줄(블록)이 완성되는 대로 공개. 이벤트가 없으면 이 함수는 불리지 않는다. */
  private progress(turn: ChatTurn, e: ChatGPTProgress, ctx: ParseCtx): void {
    if (this.disposed || turn.status !== 'working') return
    if (e.stage === 'created') this.step(turn, 'created')
    else if (e.stage === 'writing') { if (!turn.steps.some((s) => s.key === 'writing')) this.step(turn, 'writing', { blocks: 0 }) }
    else {
      if (!turn.meta) {
        const m = parseMetaLine(e.text, ctx)
        if (m) { turn.meta = m; if (m.topic === 'medical') { turn.blocks = [{ t: 'safety' }]; turn.streamed = 1 } }
        return
      }
      if (turn.meta.topic === 'offTopic') return // 헬스 밖 안내는 끝나고 한 번에
      const b = parseBlockLine(e.text, ctx)
      if (!b || b.t === 'safety' || b.t === 'offTopic' || !fitsStream(turn.blocks, b)) return
      turn.blocks = [...turn.blocks, b]
      turn.streamed++
      const w = turn.steps.find((s) => s.key === 'writing')
      if (w) w.blocks = turn.blocks.filter((x) => x.t !== 'safety').length
    }
    this.changed()
  }
  private fail(turn: ChatTurn, e: unknown): void {
    turn.status = 'failed'
    turn.error = (e instanceof Error ? e.message : String(e)).slice(0, 300)
    this.closeSteps(turn)
    recordAIError('chat', e)
    this.changed()
  }

  /** 턴이 끝날 때마다: 요약 줄(사실 값은 지금 값으로 바꿔 둔다)·제목·기억 후보를 저장(대화는 "진행 중"). */
  private async saveTurn(turn: ChatTurn, answer: Answer): Promise<void> {
    const pack = turn.pack!
    const first = answer.blocks.find((b) => b.t === 'text')
    const line = richText(answer.meta.summary, pack, this.lang) || (first && first.t === 'text' ? richText(first.text, pack, this.lang) : '')
    if (line) this.lines = [...this.lines, line.slice(0, 160)].slice(-3)
    if (!this.title) this.title = (richText(answer.meta.title, pack, this.lang) || turn.question).slice(0, 40)
    const mem = await rememberAll(answer.meta.memory, { chatUid: this.uid, userTexts: this.userTexts })
    this.newMemory = [...this.newMemory, ...mem]
    await this.persist()
  }
  private async persist(): Promise<void> {
    if (this.disposed && !this.saved) return
    await saveChat({ uid: this.uid, startedAt: this.startedAt, lang: this.lang, title: this.title, lines: this.lines, turns: this.turns.filter((t) => t.status === 'done').length, applied: this.applied, trackers: this.trackers, declined: this.declined, status: this.ended ? 'complete' : 'partial', ...(this.ended ? { endedAt: new Date(this.now()).toISOString() } : {}) })
    this.saved = true
  }

  /** [멈추기]: 네이티브 요청을 실제로 끊는다. 입력창은 화면이 바로 다시 연다. */
  stop(): void {
    const turn = this.current
    if (!turn) return
    if (!this.service) { turn.status = 'stopped'; this.closeSteps(turn); this.changed(); return }
    this.stopping = true
    this.service.cancel()
  }
  /** [계속 기다리기]: 예산을 실제로 60초 늘린다(최대 240초). 늘렸으면 true. */
  keepWaiting(): boolean {
    const turn = this.current
    if (!turn || !this.service?.extend(CHAT_EXTEND_MS)) return false
    turn.kept++
    this.changed()
    return true
  }
  canKeepWaiting(): boolean { return !!this.service?.canExtend(CHAT_EXTEND_MS) }
  /** 느림 안내: 보낸 뒤 25초부터. 연장한 뒤엔 남은 예산이 20초 이하일 때 다시. */
  slowVisible(now = this.now()): boolean {
    const turn = this.current
    if (!turn?.sentAt || now - turn.sentAt < CHAT_SLOW_MS) return false
    return turn.kept === 0 || (this.service?.remainingMs() ?? 0) <= CHAT_RESLOW_MS
  }
  /** [다시 시도]: 실패·멈춘 턴을 지우고 같은 질문을 다시 보낸다 */
  async retry(turnId: string): Promise<void> {
    const t = this.turns.find((x) => x.id === turnId)
    if (!t || t.status === 'working' || t.status === 'done') return
    this.turns = this.turns.filter((x) => x !== t)
    this.userTexts = this.userTexts.filter((q, i, all) => !(q === t.question && i === all.lastIndexOf(q)))
    await this.send(t.question)
  }

  /** 사용자 결정 기록(지난 상담 태그·다음 턴 압축 서술) */
  decide(turnId: string, note: string): void { const t = this.turns.find((x) => x.id === turnId); if (t) t.decisions = [...t.decisions, note] }
  async recordApplied(a: AIChatApplied): Promise<void> { this.applied = [...this.applied.filter((x) => x.routineId !== a.routineId), a]; await this.persist(); this.changed() }
  async recordUndo(routineId: number): Promise<void> { this.applied = this.applied.map((x) => (x.routineId === routineId ? { ...x, undone: true as const } : x)); await this.persist(); this.changed() }
  async recordTracker(tr: AIChatTracker): Promise<void> { this.trackers = [...this.trackers.filter((x) => !(x.uid === tr.uid && x.kind === tr.kind)), tr]; await this.persist(); this.changed() }
  async recordTrackerUndo(uid: string, kind: AIChatTracker['kind'] = 'create'): Promise<void> { this.trackers = this.trackers.map((x) => (x.uid === uid && x.kind === kind ? { ...x, undone: true as const } : x)); await this.persist(); this.changed() }
  async recordDeclined(): Promise<void> { this.declined++; await this.persist(); this.changed() }
  /** 끝 시트의 [지우기]: 이번에 새로 기억한 것 지우기(같은 글은 다시 쓰지 않는다) */
  async forgetNew(uid: string): Promise<AIMemoryItem | undefined> {
    const gone = await forgetMemory(uid)
    this.newMemory = this.newMemory.filter((m) => m.uid !== uid)
    this.changed()
    return gone
  }

  /** 끝내기(뒤로·스와이프): 진행 중이면 멈추고, 모델 호출 없이 "완료"로. 끝 시트에 보일 요약을 돌려준다. */
  async end(): Promise<EndSummary> {
    if (this.busy) this.stop()
    if (this.saving) await this.saving.catch(() => {})
    this.ended = true
    if (this.saved) await finishChat(this.uid, new Date(this.now()))
    return { title: this.title, lines: this.lines, newMemory: this.newMemory, applied: this.applied, trackers: this.trackers }
  }
  /**
   * 화면에 다시 붙음. React StrictMode(개발)는 처음 붙일 때 한 번 떼었다 다시 붙인다 — 그때 dispose가 불리지만
   * 아직 아무 질문도 없었으면 끝낼 것이 없으니 되살린다. 실제로 화면을 떠난 대화(질문이 있었던)는 되살리지 않는다.
   */
  attach(): void {
    if (this.disposed && !this.turns.length && !this.saved) { this.disposed = false; this.ended = false }
  }
  /** 화면이 사라짐(하드웨어 뒤로·앱 이동·unmount): 묻지 않고 끝낸다 — 요청은 네이티브 취소, 그때까지의 요약만 남긴다. */
  dispose(): void {
    if (this.disposed) return
    if (this.busy) { this.stopping = true; this.service?.cancel() }
    this.disposed = true
    if (this.saved && !this.ended) void finishChat(this.uid, new Date(this.now()))
    this.ended = true
  }
}

/** 받는 대로 보일 수 있나(시각 4·루틴 비교 2·전체 8 — 최종 정리와 같은 상한) */
function fitsStream(shown: ChatBlock[], b: ChatBlock): boolean {
  const visual = new Set(['stat', 'line', 'bars', 'table', 'flow', 'bodyMap', 'weekPlan', 'widget', 'knowledge'])
  if (shown.length >= 8) return false
  if (visual.has(b.t) && shown.filter((x) => visual.has(x.t)).length >= 4) return false
  if (b.t === 'routineDiff' && shown.filter((x) => x.t === 'routineDiff').length >= 2) return false
  return true
}
/** 최종 답이 받는 대로 보인 블록과 앞부분이 같으면 같은 객체를 그대로 둔다(이미 조립된 블록이 다시 움직이지 않게). 다르면 최종 답이 이긴다. */
function mergeStreamed(shown: ChatBlock[], streamed: number, final: ChatBlock[]): ChatBlock[] {
  if (!streamed) return final
  return final.map((b, i) => (shown[i] && JSON.stringify(shown[i]) === JSON.stringify(b) ? shown[i] : b))
}
