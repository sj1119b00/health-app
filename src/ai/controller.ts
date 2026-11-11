import { getLang } from '../i18n'
import { collectContext, makePrompt, parseReply, type Message, type Plan } from './domain'
import { loadCoach, saveCoach, applyDraft, type CoachState } from './storage'
import type { RequestOptions } from '../lib/chatgptNative'
export interface Connection { supported: boolean; connected: boolean; planEnabled: boolean; account?: string; reason?: string; registrationId?: string }
export interface Provider {
 getChatGPTConnection(): Promise<Connection>; connectChatGPT(): Promise<Connection>; disconnectChatGPT(): Promise<void>;
 listChatGPTModels(): Promise<{ slug: string; displayName: string }[]>; requestChatGPT(input: string, model: string, opts?: RequestOptions): Promise<string>;
 resetChatGPT?(): Promise<void>;
 /** 진행 중인 네이티브 요청을 실제로 끊는다. 끊겼으면 true(웹·옛 빌드는 false). */
 cancelChatGPT?(): Promise<boolean>;
}
export class CoachController {
 state: CoachState = loadCoach()
 busy = false
 applying = false
 private epoch = 0
 private disposed = false
 readonly provider: Provider
 private changed: () => void
 constructor(provider: Provider, changed: () => void = () => {}) { this.provider = provider; this.changed = changed }
 update(patch: Partial<CoachState>) { this.state = { ...this.state, ...patch }; saveCoach(this.state); this.changed() }
 dispose() { this.epoch++; this.disposed = true }
 cancel() { this.epoch++; this.busy = false; this.changed() }
 async disconnect() {
  this.cancel(); this.update({ consent: false, autoDaily: false })
  await this.provider.disconnectChatGPT()
 }
 async send(intent: 'start' | 'answer' | 'clarify' | 'revise' | 'daily', value: string, dailyKey?: string) {
  if (!this.state.consent) throw new Error('CONSENT_REQUIRED')
  if (this.busy || this.disposed) return
  const epoch = ++this.epoch
  this.busy = true; this.changed()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
   const connection = await this.provider.getChatGPTConnection()
   if (!connection.supported || !connection.connected || !connection.planEnabled) throw new Error(connection.reason || 'NOT_CONNECTED')
   if (!this.state.model) throw new Error('MODEL_REQUIRED')
   const context = await collectContext()
   if (epoch !== this.epoch || this.disposed || !this.state.consent) return
   const answers = this.state.answers + (intent === 'answer' ? 1 : 0)
   const messages: Message[] = value.trim() ? [...this.state.messages, { role: 'user', text: value.trim(), intent }] : [...this.state.messages]
   const history: Message[] = this.state.draft ? [...messages, { role: 'assistant', text: JSON.stringify(this.state.draft) }] : messages
   const prompt = makePrompt(context, history, answers, intent, getLang())
   const raw = await Promise.race([this.provider.requestChatGPT(prompt, this.state.model), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('TIMEOUT')), 60000) })])
   if (epoch !== this.epoch || this.disposed) return
   // Account identity and connection may have changed while inference was in flight.
   const current = await this.provider.getChatGPTConnection()
   if (epoch !== this.epoch || this.disposed || !this.state.consent || !current.supported || !current.connected || !current.planEnabled || current.account !== connection.account || current.registrationId !== connection.registrationId) return
   const reply = parseReply(raw, context.catalog, answers)
   if (intent === 'clarify' && reply.kind !== 'clarification') throw new Error('INVALID_RESPONSE')
   if ((intent === 'revise' || intent === 'daily') && reply.kind !== 'plan') throw new Error('INVALID_RESPONSE')
   if (intent === 'daily') {
    this.update({ daily: { key: dailyKey!, plan: reply as Plan } })
   } else {
    this.update({ answers, messages: [...messages, { role: 'assistant', text: reply.kind === 'plan' ? reply.reason : reply.text }],
     ...(reply.kind === 'question' ? { pending: reply } : {}),
     ...(reply.kind === 'plan' ? { draft: reply, pending: undefined, consulted: true, applied: undefined } : {}) })
   }
  } finally {
   if (timer) clearTimeout(timer)
   if (epoch === this.epoch) { this.busy = false; this.changed() }
  }
 }
 async apply() {
  if (!this.state.draft) throw new Error('NO_DRAFT')
  if (this.state.applied === JSON.stringify(this.state.draft)) throw new Error('ALREADY_APPLIED')
  if (this.applying) throw new Error('APPLY_BUSY')
  const draft = this.state.draft
  this.applying = true; this.changed()
  try {
   const ids = await applyDraft(draft)
   this.update({ applied: JSON.stringify(draft) }); return ids
  } finally { this.applying = false; this.changed() }
 }
 async daily(automatic: boolean) {
  if (!this.state.consulted || !this.state.consent || !this.state.showDaily || (automatic && !this.state.autoDaily) || this.busy) return
  const context = await collectContext()
  const d = new Date()
  // Include consultation changes so a new limitation or revised plan invalidates today's advice.
  const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}:${JSON.stringify({ context, messages: this.state.messages, draft: this.state.draft })}`
  if ((automatic && this.state.lastDailyAttempt === key) || this.state.daily?.key === key) return
  this.update({ lastDailyAttempt: key })
  await this.send('daily', 'Update today using prior consultation and all current fitness records, without restarting the interview.', key)
 }
}
