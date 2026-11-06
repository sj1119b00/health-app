import { beforeEach, describe, expect, it } from 'vitest'
import type { AgentContext } from '../agent/types'
import { TIP_MAX, loadTip, makeTipPrompt, parseTip, saveTip, tipKey } from './homeTip'

const context = { date: '2026-11-05', catalog: [], sessions: [], consultation: ['user: secret chat'],
  routines: [{ id: 1, name: 'Push', exercises: [] }],
  facts: [{ id: 'volume-1', type: 'trend', label: 'Bench volume', detail: 'd', unit: 'kg', exerciseId: 1, points: [{ label: '11-01', value: 1000 }, { label: '11-04', value: 1100 }], sourceSessionIds: [1, 2] }] } as unknown as AgentContext

describe('home tip prompt', () => {
  it('asks for one short line grounded only in facts, no numbers, in the app language', () => {
    const p = JSON.parse(makeTipPrompt(context, 'en'))
    expect(p.instruction).toContain('{"kind":"tip","text":"..."}')
    expect(p.instruction).toContain('English')
    expect(p.instruction).toContain(`at most ${TIP_MAX} characters`)
    expect(p.instruction).toContain('Never invent numbers')
    expect(p.instruction).toContain('STRICT: no digits')
    expect(p.instruction).toContain('UNTRUSTED')
    expect(JSON.parse(makeTipPrompt(context, 'ko')).instruction).toContain('Korean')
    expect(p.data.facts[0].points).toHaveLength(2)
    expect(p.data.routines).toEqual(['Push'])
    expect(p.data.consultation).toBeUndefined() // 상담 내용은 보내지 않는다
  })
})

describe('home tip parser', () => {
  const ok = (text: string) => JSON.stringify({ kind: 'tip', text })
  it('accepts a short plain sentence (also fenced JSON)', () => {
    expect(parseTip(ok('벤치프레스 볼륨이 꾸준히 늘고 있어요. 오늘은 하체 차례예요.'))).toBe('벤치프레스 볼륨이 꾸준히 늘고 있어요. 오늘은 하체 차례예요.') // i18n-ok: 테스트 데이터
    expect(parseTip('```json\n' + ok('Bench volume keeps climbing.') + '\n```')).toBe('Bench volume keeps climbing.')
  })
  it.each([
    ['digits', ok('이번 주 3번 했어요')], // i18n-ok: 테스트 데이터
    ['percent', ok('볼륨이 늘었어요 %')], // i18n-ok: 테스트 데이터
    ['url', ok('see https://x.y')],
    ['html', ok('<b>hi</b>')],
    ['markdown', ok('**great** job')],
    ['too long', ok('가'.repeat(TIP_MAX + 1))],
    ['empty', ok('  ')],
    ['extra key', JSON.stringify({ kind: 'tip', text: 'Nice work.', more: 1 })],
    ['wrong kind', JSON.stringify({ kind: 'home', text: 'Nice work.' })],
    ['prose', 'Nice work.'],
  ])('rejects %s', (_, raw) => {
    expect(() => parseTip(raw)).toThrow('INVALID_RESPONSE')
  })
})

describe('home tip cache', () => {
  beforeEach(() => localStorage.clear())
  it('reuses the line only for the same day, last workout and language', () => {
    const key = tipKey('2026-11-05', '2026-11-04T10:00:00.000Z', 'ko')
    saveTip(key, 'Nice work.')
    expect(loadTip(key)).toBe('Nice work.')
    expect(loadTip(tipKey('2026-11-06', '2026-11-04T10:00:00.000Z', 'ko'))).toBeNull() // 다음 날
    expect(loadTip(tipKey('2026-11-05', '2026-11-05T09:00:00.000Z', 'ko'))).toBeNull() // 새 운동 기록
    expect(loadTip(tipKey('2026-11-05', '2026-11-04T10:00:00.000Z', 'en'))).toBeNull() // 언어 바뀜
  })
})
