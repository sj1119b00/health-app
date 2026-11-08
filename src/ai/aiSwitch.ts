import type { Connection, Provider } from './controller'
import { loadCoach, saveCoach } from './storage'
import { markChatNoticeSeen } from '../chat/flags'

/** AI 기능 켜기/끄기 — 홈 첫 안내 시트와 설정 스위치가 같이 쓴다. 켜기 = 전송 동의 + (필요하면) ChatGPT 로그인 + 모델 자동 선택. */
const ASKED = 'gritset.ai.asked.v1'

export function wasAIAsked(): boolean {
  try { return localStorage.getItem(ASKED) === '1' } catch { return true }
}
export function markAIAsked(): void {
  try { localStorage.setItem(ASKED, '1') } catch { /* 다시 물을 수 있지만 기능엔 지장 없음 */ }
}

/** 첫 안내는 앱(지원 기기)에서, 운동을 한 번이라도 끝낸 뒤, 아직 안 켰고 안 물어본 사람에게 한 번만. */
export function shouldOfferAI(connection: Pick<Connection, 'supported'>, workouts: number): boolean {
  return connection.supported && workouts > 0 && !loadCoach().consent && !wasAIAsked()
}

export async function enableAI(provider: Provider): Promise<Connection> {
  markAIAsked()
  markChatNoticeSeen() // 바뀐 동의 문구(AI 상담 포함)로 동의했으니 상담 첫 안내는 띄우지 않는다(스펙 14장)
  saveCoach({ ...loadCoach(), consent: true })
  let c = await provider.getChatGPTConnection()
  if (c.supported && !c.connected) c = await provider.connectChatGPT()
  if (c.connected && c.planEnabled) {
    const models = await provider.listChatGPTModels()
    const s = loadCoach()
    if (!models.some((m) => m.slug === s.model)) saveCoach({ ...s, model: models[0]?.slug ?? '' })
  }
  return c
}

/** 켜져 있는데 모델이 비었으면(연결 직후 플랜 확인이 늦어 고르지 못한 경우 등) 첫 모델로 채운다 */
export async function ensureModel(provider: Provider): Promise<void> {
  const s = loadCoach()
  if (!s.consent || s.model) return
  const models = await provider.listChatGPTModels()
  const now = loadCoach()
  if (now.consent && !now.model && models[0]) saveCoach({ ...now, model: models[0].slug })
}

export function disableAI(): void {
  saveCoach({ ...loadCoach(), consent: false, autoDaily: false })
}
