import { getLang } from '../i18n'
import { AI_MESSAGES } from './messages'
// i18n-ok: scoped bilingual AI strings, kept outside the global dictionary.
export function aiText(key: keyof typeof AI_MESSAGES): string { return getLang() === 'ko' ? AI_MESSAGES[key] : key }
export const coachTitle = () => aiText("AI workout coach (optional)")
export function connectionReason(connection: { supported: boolean; reason?: string }): string {
 if (/release|eligibility|approval|disabled/i.test(connection.reason || '')) return aiText("Release subscription linking is gated pending service eligibility verification. Manual features remain available.")
 if (!connection.supported) return aiText("ChatGPT subscription linking requires the GritSet app (Android or iPhone). On the web, use manual routines and records.")
 return aiText("Check your ChatGPT connection and reconnect if needed.")
}
export function coachError(error: unknown): string {
 const code = error instanceof Error ? error.message : String(error)
 if (code === 'HISTORY_TOO_LARGE') return aiText("Your full history exceeds the transfer limit. Nothing was truncated or sent. Records and drafts are retained.")
 if (code === 'UNKNOWN_LOAD') return aiText("Confirm unknown loads yourself before applying. We do not silently substitute 0 kg.")
 if (code === 'CONSENT_REQUIRED') return aiText("Consent to transfer to OpenAI is required.")
 return aiText("Request could not complete. Check connection, usage limits, and internet. Records and drafts are retained.") + ` (${code})`
}
