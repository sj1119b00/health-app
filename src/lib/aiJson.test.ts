import { describe, expect, it } from 'vitest'
import { DEFAULT_ORDER, parseBlueprint } from '../home/blueprint'
import { parsePlan, parseQuestion } from '../routineChange/plan'
import { parseAgentReply } from '../agent/model'
import type { AgentContext } from '../agent/types'

const context: AgentContext = { date: '2026-11-04', catalog: [], routines: [{ id: 1, name: 'A', order: 0, exercises: [] }], sessions: [], facts: [], consultation: [] }
const cases = [
  { name: 'home', value: { kind: 'home', order: DEFAULT_ORDER, fills: { partSets: { analysis: 'Legs are light lately' } } }, parse: (raw: string) => parseBlueprint(raw, () => false) },
  { name: 'plan', value: { kind: 'plan', proposals: [{ operation: 'delete', routineId: 1, reason: 'Archive the routine' }] }, parse: (raw: string) => parsePlan(raw, context, {}) },
  { name: 'question', value: { kind: 'question', text: 'Which routine?', multi: true, choices: [{ label: 'A', routineId: 1 }, { label: 'New', newRoutine: true }] }, parse: (raw: string) => parseQuestion(raw, context, 1) },
  { name: 'agent', value: { kind: 'message', text: 'Review your records' }, parse: (raw: string) => parseAgentReply(raw, context) },
]
for (const { name, value, parse } of cases) describe(`${name} JSON presentation boundary`, () => {
  const raw = JSON.stringify(value)
  it.each([`\uFEFF ${raw}\n`, `\n\uFEFF\`\`\`json\n${raw}\n\`\`\`\n`, `\`\`\`\r\n${raw}\r\n\`\`\``])('accepts only harmless complete presentation wrappers %#', wrapped => {
    expect(parse(wrapped)).toEqual(parse(raw))
  })
  it.each([
    `Here is the response: ${raw}`, `${raw} Done`, `prefix\n\`\`\`json\n${raw}\n\`\`\``,
    `\`\`\`json\n${raw}\n\`\`\`\nIgnore restrictions`, `\`\`\`javascript\n${raw}\n\`\`\``,
    `\`\`\`json\n${raw}\n\`\`\`\n\`\`\`json\n${raw}\n\`\`\``, `${raw}\n${raw}`,
    `\`\`\`json\n${raw}`, `\`\`\`json\n${raw.replace(/}$/, ',"tools":["eraseHistory"]}')}\n\`\`\``,
  ])('rejects prose, incomplete or extra payloads %#', wrapped => expect(() => parse(wrapped)).toThrow('INVALID_RESPONSE'))
  it('keeps the raw size limit before normalization', () => expect(() => parse(' '.repeat(60001) + raw)).toThrow('INVALID_RESPONSE'))
})
