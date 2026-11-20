/**
 * 마지막 AI 요청 실패를 기기에 남긴다 — 홈 배치처럼 실패해도 조용히 기본 화면을 보여 주는 기능의 원인을
 * 설정 › AI에서 볼 수 있게(테스트 빌드 진단 겸 사용자 안내). 성공하면 지운다.
 */
const KEY = 'gritset.ai.lastError.v1'
export const AI_ERROR_EVENT = 'gritset-ai-error'
export type AIWhere = 'home' | 'tip' | 'start' | 'routines' | 'connection' | 'chat' | 'meal'
export interface AIErrorRecord { where: AIWhere; code: string; at: string }

export function recordAIError(where: AIWhere, error: unknown): void {
  const code = (error instanceof Error ? error.message : String(error)).slice(0, 300)
  if (code === 'CANCELLED' || code === 'DISPOSED') return // 화면을 떠나 끊은 건 실패가 아니다
  try { localStorage.setItem(KEY, JSON.stringify({ where, code, at: new Date().toISOString() })) } catch { /* 진단용 — 저장 실패는 무시 */ }
  window.dispatchEvent(new Event(AI_ERROR_EVENT))
}
export function clearAIError(): void {
  try { localStorage.removeItem(KEY) } catch { /* noop */ }
  window.dispatchEvent(new Event(AI_ERROR_EVENT))
}
export function loadAIError(): AIErrorRecord | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && typeof v.code === 'string' ? v : null } catch { return null }
}
