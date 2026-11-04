import { describe, expect, it } from 'vitest'
import { parseBlueprint, mergeLayout, shouldRecompose, itemKey, type BlueprintItem, type HomeLayout } from './blueprint'

const IDS = new Set([1, 2])
const json = (items: unknown[]) => JSON.stringify({ kind: 'home', items })
const base = [{ type: 'numberGroup', size: 'l' }, { type: 'lineEx', size: 'm', exerciseId: 1 }, { type: 'partSets', size: 'm' }]

describe('parseBlueprint', () => {
  it('accepts catalog widgets with supported sizes and analysis without numbers', () => {
    const out = parseBlueprint(json([...base, { type: 'flow', size: 'm', flow: { nodes: ['가슴', '등', '하체'], cycle: true }, analysis: '분할이 고르게 돌아가요' }]), IDS)
    expect(out).toHaveLength(4)
    expect(out[3].flow).toEqual({ nodes: ['가슴', '등', '하체'], cycle: true })
  })
  it.each([
    ['unknown widget', [...base, { type: 'html', size: 'm' }]],
    ['unsupported size', [...base, { type: 'tableWeekCompare', size: 'l' }]],
    ['unknown exercise', [...base, { type: 'lineEx', size: 's', exerciseId: 99 }]],
    ['numbers in analysis', [...base, { type: 'weekDots', size: 's', analysis: '이번 주 3번 했어요' }]],
    ['code in analysis', [...base, { type: 'weekDots', size: 's', analysis: '<script>alert</script>' }]],
    ['extra keys', [...base, { type: 'weekDots', size: 's', onClick: 'x' }]],
    ['too few items', base.slice(0, 2)],
    ['flow without nodes', [...base, { type: 'flow', size: 'm' }]],
    ['duplicate card', [...base, { type: 'partSets', size: 's' }]],
  ])('rejects %s', (_, items) => {
    expect(() => parseBlueprint(json(items as unknown[]), IDS)).toThrow('INVALID_RESPONSE')
  })
})

describe('mergeLayout', () => {
  const prev: HomeLayout = {
    items: [{ type: 'numberGroup', size: 'l' }, { type: 'lineEx', size: 'm', exerciseId: 1 }, { type: 'partSets', size: 'm' }, { type: 'donutParts', size: 's' }],
    composedAt: '2026-10-28T00:00:00.000Z', hidden: ['donutParts:'], pinned: ['lineEx:1'],
  }
  it('keeps pinned cards at their position and never brings hidden cards back', () => {
    const next: BlueprintItem[] = [{ type: 'bodyMap', size: 'm' }, { type: 'donutParts', size: 's' }, { type: 'lineEx', size: 'l', exerciseId: 1 }, { type: 'rankBars', size: 'm' }]
    const out = mergeLayout(prev, next, new Date('2026-11-04T00:00:00Z'))
    expect(out.items.map(itemKey)).toEqual(['bodyMap:', 'lineEx:1', 'rankBars:'])
    expect(out.items[1].size).toBe('m') // 고정 카드는 크기도 그대로
    expect(out.hidden).toEqual(['donutParts:'])
  })
})

describe('shouldRecompose', () => {
  const layout = { items: [], composedAt: '2026-10-28T09:00:00.000Z', hidden: [], pinned: [] }
  it('composes the first time', () => expect(shouldRecompose(null, undefined, new Date())).toBe(true))
  it('waits seven days', () => expect(shouldRecompose(layout, '2026-11-02T19:00:00', new Date('2026-11-03T00:00:00Z'))).toBe(false))
  it('needs a workout after the last composition', () => {
    expect(shouldRecompose(layout, '2026-10-27T19:00:00', new Date('2026-11-05T00:00:00Z'))).toBe(false)
    expect(shouldRecompose(layout, '2026-11-04T19:00:00', new Date('2026-11-05T00:00:00Z'))).toBe(true)
  })
})
