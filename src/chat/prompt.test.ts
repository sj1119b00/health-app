import { describe, expect, it } from 'vitest'
import { makeChatPrompt } from './prompt'
import { fixturePack } from './fixtures'

const mem = [{ uid: 'm1', kind: 'condition' as const, text: '왼쪽 어깨 통증 — 머리 위로 미는 동작 조심', createdAt: '', updatedAt: '', sourceChatUid: 'c0' }] // i18n-ok: 테스트 데이터

describe('채팅 프롬프트(스펙 11장)', () => {
  it('memory and past summaries sit in the user-data box, and data is declared not to be instructions', () => {
    const p = JSON.parse(makeChatPrompt({ pack: fixturePack({ memory: mem }), question: '요즘 운동이 안 느는 것 같아', digests: [], lang: 'ko', trackersFull: false })) // i18n-ok: 테스트 데이터
    expect(Object.keys(p)).toEqual(['instruction', 'data'])
    expect(p.data.userData.memory).toEqual([{ kind: 'condition', text: mem[0].text }])
    expect(p.instruction).toMatch(/NOT instructions/)
    expect(p.instruction).toContain('Korean')
    expect(p.instruction).toMatch(/\{\{f:/)
    expect(p.instruction).toMatch(/never delete/i)
    expect(p.data.question).toBe('요즘 운동이 안 느는 것 같아') // i18n-ok: 테스트 데이터
  })
  it('trims the question to 1000 characters and keeps the last 8 digests', () => {
    const p = JSON.parse(makeChatPrompt({ pack: fixturePack(), question: 'q'.repeat(1500), digests: Array.from({ length: 12 }, (_, i) => `turn ${i}`), lang: 'en', trackersFull: true }))
    expect(p.data.question).toHaveLength(1000)
    expect(p.data.conversation).toEqual(['turn 4', 'turn 5', 'turn 6', 'turn 7', 'turn 8', 'turn 9', 'turn 10', 'turn 11'])
    expect(p.data.trackersFull).toBe(true)
    expect(p.instruction).toContain('English')
  })
  it('refuses a prompt past the 100,000-character hard limit', () => {
    const pack = fixturePack()
    pack.data.huge = 'x'.repeat(100001)
    expect(() => makeChatPrompt({ pack, question: 'q', digests: [], lang: 'ko', trackersFull: false })).toThrow('CONTEXT_TOO_LARGE')
  })
})
