import { describe, expect, it } from 'vitest'
import { BLOCK_SPEC, VISUAL_BLOCKS, blockLine, type SpecType } from './blockSpec'
import { parseBlockLine } from './parse'
import { makeChatPrompt } from './prompt'
import { fixtureCtx, fixturePack } from './fixtures'

/** 블록 정의 하나가 설명(프롬프트)과 검사(파서)를 함께 정하는지 — 둘이 어긋나면 여기서 깨진다 */
const SAMPLES: Partial<Record<SpecType, Record<string, unknown>>> = {
  text: { t: 'text', text: 'ok' },
  stat: { t: 'stat', ids: ['ex:1:last'], label: 'ok' },
  line: { t: 'line', series: ['ex:1:weekly'], range: '8w', title: 'ok', takeaway: 'ok' },
  bars: { t: 'bars', metric: 'partSets', range: '4w', highlight: ['chest'], title: 'ok', takeaway: 'ok' },
  table: { t: 'table', rows: ['freq'], title: 'ok', takeaway: 'ok' },
  flow: { t: 'flow', shape: 'line', nodes: [{ kind: 'cause', text: 'a' }, { kind: 'effect', text: 'b' }], title: 'ok', takeaway: 'ok' },
  routineCard: { t: 'routineCard', routineId: 1, start: false },
  bodyMap: { t: 'bodyMap', mode: 'week', parts: ['chest'], title: 'ok', takeaway: 'ok' },
  weekPlan: { t: 'weekPlan', days: [1, null, null, null, null, null, null], newDays: [], title: 'ok', takeaway: 'ok' },
  chips: { t: 'chips', items: ['ok'] },
  widget: { t: 'widget', type: 'bigNumber', size: 'm' },
  knowledge: { t: 'knowledge', id: 'k:protein.gPerKg', takeaway: 'ok' },
  offTopic: { t: 'offTopic', chips: ['ok'] },
}
const textFields = (t: SpecType) => (BLOCK_SPEC[t].fields as { key: string; text?: number; optional?: true }[]).filter((f) => f.text)

describe('블록 정의 한 곳(blockSpec) — 설명과 검사가 같은 규칙', () => {
  it('the prompt lists every block the model may send, one line each', () => {
    const instruction = JSON.parse(makeChatPrompt({ pack: fixturePack(), question: 'q', digests: [], lang: 'en', trackersFull: false })).instruction as string
    for (const t of Object.keys(BLOCK_SPEC) as SpecType[]) expect(instruction.split('\n')).toContain(blockLine(t))
    expect(instruction).toContain(`visual blocks (${[...VISUAL_BLOCKS].join(', ')})`)
  })

  it('each sample block passes, and an unknown key drops it', () => {
    for (const [t, sample] of Object.entries(SAMPLES)) {
      expect(parseBlockLine(sample, fixtureCtx()), t).not.toBeNull()
      expect(parseBlockLine({ ...sample, extraKey: 1 }, fixtureCtx()), t).toBeNull()
    }
  })

  it('text length limits: the parser cuts exactly at the s≤N the prompt shows', () => {
    for (const [t, sample] of Object.entries(SAMPLES)) {
      for (const f of textFields(t as SpecType)) {
        const ok = parseBlockLine({ ...sample, [f.key]: 'a'.repeat(f.text!) }, fixtureCtx()) as Record<string, unknown> | null
        expect(ok?.[f.key], `${t}.${f.key} at ${f.text}`).toBeTruthy()
        const over = parseBlockLine({ ...sample, [f.key]: 'a'.repeat(f.text! + 1) }, fixtureCtx()) as Record<string, unknown> | null
        if (f.optional) expect(over?.[f.key], `${t}.${f.key} over`).toBeUndefined()
        else expect(over, `${t}.${f.key} over`).toBeNull()
      }
    }
  })
})
