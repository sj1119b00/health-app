import { beforeEach, expect, it } from 'vitest'
import { chooseLang } from '../i18n'
import { aiText, coachTitle, coachError, connectionReason, accountEmail } from './copy'
import { AI_MESSAGES } from './messages'
it('localizes every message and keeps English fallbacks free of Korean text', () => {
  for (const key of Object.keys(AI_MESSAGES) as (keyof typeof AI_MESSAGES)[]) {
    chooseLang('ko'); expect(aiText(key)).toBe(AI_MESSAGES[key])
    chooseLang('en'); expect(aiText(key)).toBe(key); expect(key).not.toMatch(/[가-힣]/)
  }
})
it('localizes unavailable and gated connection states without exposing raw provider English', () => {
  chooseLang('ko')
  expect(connectionReason({ supported: false, reason: 'Android native required' })).toContain('안드로이드·아이폰')
  expect(connectionReason({ supported: false, reason: 'release eligibility disabled' })).toContain('서비스 자격')
  expect(coachError(new Error('HISTORY_TOO_LARGE'))).toContain('자르거나 보내지 않았습니다')
})
beforeEach(() => { localStorage.clear() })
it('uses the scoped message dictionary for Korean', () => {
  chooseLang('ko')
  expect(aiText('AI workout coach (optional)')).toBe('AI 운동 상담 (선택)')
  expect(coachTitle()).toBe('AI 운동 상담 (선택)')
})
it('returns the English message key in English mode', () => {
  chooseLang('en')
  expect(aiText('AI workout coach (optional)')).toBe('AI workout coach (optional)')
  expect(coachTitle()).toBe('AI workout coach (optional)')
})
it('accountEmail shows only the email from the native "email [client_id]" account string', () => {
  expect(accountEmail('me@x.com [app_EMoamEEZ73f0CkXaXp7hrann]')).toBe('me@x.com')
  expect(accountEmail('me@x.com')).toBe('me@x.com')
  expect(accountEmail('auth0|user-123 [app_EMoamEEZ73f0CkXaXp7hrann]')).toBeNull()
  expect(accountEmail(undefined)).toBeNull()
  expect(accountEmail('')).toBeNull()
})
