/** AI 상담 기기 플래그(localStorage) — 첫 안내 시트·홈 첫 힌트 */
export const CHAT_NOTICE_KEY = 'gritset.ai.chatNotice.v1'
export const CHAT_HINT_KEY = 'gritset.ai.chatHint.v1'
const get = (k: string) => { try { return localStorage.getItem(k) === '1' } catch { return true } }
const set = (k: string) => { try { localStorage.setItem(k, '1') } catch { /* 다시 보일 뿐 */ } }
/** 이미 AI에 동의한 사용자에게 처음 한 번 보이는 "AI 상담이 보내는 것" 안내(스펙 14장) */
export const chatNoticeSeen = () => get(CHAT_NOTICE_KEY)
export const markChatNoticeSeen = () => set(CHAT_NOTICE_KEY)
/** 홈 상담 버튼 옆 첫 힌트 — 상담을 한 번 열면 끈다 */
export const chatHintSeen = () => get(CHAT_HINT_KEY)
export const markChatHintSeen = () => set(CHAT_HINT_KEY)
