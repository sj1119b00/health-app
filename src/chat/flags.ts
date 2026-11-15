/** AI 상담 기기 플래그(localStorage) — 첫 안내 시트 */
export const CHAT_NOTICE_KEY = 'gritset.ai.chatNotice.v1'
const get = (k: string) => { try { return localStorage.getItem(k) === '1' } catch { return true } }
const set = (k: string) => { try { localStorage.setItem(k, '1') } catch { /* 다시 보일 뿐 */ } }
/** 이미 AI에 동의한 사용자에게 처음 한 번 보이는 "AI 상담이 보내는 것" 안내(스펙 14장) */
export const chatNoticeSeen = () => get(CHAT_NOTICE_KEY)
export const markChatNoticeSeen = () => set(CHAT_NOTICE_KEY)
