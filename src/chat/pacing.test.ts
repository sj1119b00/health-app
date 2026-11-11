import { describe, expect, it } from 'vitest'
import { BLOCK_FROM, motionMs, readMs, revealDelay } from './pacing'
import type { ChatBlock } from './types'

const text = (n: number): ChatBlock => ({ t: 'text', text: [{ s: '가'.repeat(n) }] }) // i18n-ok: 테스트 데이터
describe('읽는 속도에 맞춘 공개(스펙 6.2)', () => {
  it('reading time: text by length up to 1.6 s, visuals 0.7 s', () => {
    expect(readMs(text(10))).toBe(450)
    expect(readMs(text(100))).toBe(1600)
    expect(readMs({ t: 'table', rows: ['freq'], takeaway: [{ s: 'x' }] })).toBe(700)
  })
  it('the next block starts after the previous one assembles and has been read', () => {
    expect(revealDelay(text(10))).toBe(motionMs(text(10)) + 450)
    expect(motionMs({ t: 'line', series: ['x'], range: '8w', takeaway: [] })).toBeLessThanOrEqual(600)
  })
  it('every block kind has a direction (graphs top-left, tables top-right, flows bottom-left, routine diff from below)', () => {
    expect(BLOCK_FROM.line).toMatchObject({ ax: expect.stringMatching(/^-/), ay: expect.stringMatching(/^-/) })
    expect(BLOCK_FROM.table).toMatchObject({ ax: expect.not.stringMatching(/^-/), ay: expect.stringMatching(/^-/) })
    expect(BLOCK_FROM.flow).toMatchObject({ ax: expect.stringMatching(/^-/), ay: expect.not.stringMatching(/^-/) })
    expect(BLOCK_FROM.routineDiff).toMatchObject({ ax: '0px' })
    expect(BLOCK_FROM.chips).toBe('pop')
    expect(BLOCK_FROM.text).toBe('up')
  })
})
