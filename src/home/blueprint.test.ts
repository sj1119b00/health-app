import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ORDER, HOME_SIZE, WIDGETS, defaultLayout, emptyLayout, hiddenItems, homeItems, mergeLayout, parseBlueprint, readLayout, shouldRecompose, typeOfKey,
  type Blueprint, type HomeLayout, type WidgetType,
} from './blueprint'

const canUse = (type: string, id: number) => (type === 'lineEx' ? [1, 2] : [1]).includes(id)
const order = [...DEFAULT_ORDER].reverse()
const json = (v: Record<string, unknown>) => JSON.stringify({ kind: 'home', order, ...v })

describe('home shows every widget', () => {
  it('the default order is the canvas list: all 25 catalog widgets once, each at a supported size', () => {
    expect(DEFAULT_ORDER).toHaveLength(25)
    expect(new Set(DEFAULT_ORDER)).toEqual(new Set(Object.keys(WIDGETS)))
    expect(DEFAULT_ORDER.slice(0, 4)).toEqual(['numberGroup', 'goalRing', 'weekDots', 'lineEx'])
    for (const t of DEFAULT_ORDER) expect(WIDGETS[t] as readonly string[]).toContain(HOME_SIZE[t])
    expect(HOME_SIZE).toMatchObject({ numberGroup: 'm', goalRing: 's', lineEx: 'm', beforeAfter: 's', flow: 'm', rankBars: 'm' })
  })
  it('without a layout (no AI) all 25 cards are drawn in the default order', () => {
    expect(homeItems(null).map((i) => i.type)).toEqual(DEFAULT_ORDER)
  })
  it('only hidden cards leave the home', () => {
    const l: HomeLayout = { ...emptyLayout(), hidden: ['flow', 'tablePR'] }
    expect(homeItems(l)).toHaveLength(23)
    expect(homeItems(l).some((i) => i.type === 'flow' || i.type === 'tablePR')).toBe(false)
    expect(hiddenItems(l).map((i) => i.type)).toEqual(['flow', 'tablePR'])
  })
  it('accepts old "type:exerciseId" keys from links', () => {
    expect(typeOfKey('lineEx:1')).toBe('lineEx')
    expect(typeOfKey('partSets')).toBe('partSets')
    expect(typeOfKey('constructor')).toBeNull()
    expect(typeOfKey('html:')).toBeNull()
  })
})

describe('parseBlueprint', () => {
  it('accepts a full order with fills (exercise choice, flow, analysis without numbers)', () => {
    const out = parseBlueprint(json({ fills: {
      lineEx: { exerciseId: 2, analysis: '벤치프레스가 꾸준히 올라가요' }, // i18n-ok: 모델 응답 예
      flow: { flow: { nodes: ['가슴', '등', '하체'], cycle: true }, analysis: '분할이 고르게 돌아가요' }, // i18n-ok
      partSets: { analysis: '하체가 적어요' }, // i18n-ok
    } }), canUse)
    expect(out.order).toEqual(order)
    expect(out.fills.lineEx).toEqual({ exerciseId: 2, analysis: '벤치프레스가 꾸준히 올라가요' }) // i18n-ok
    expect(out.fills.flow?.flow).toEqual({ nodes: ['가슴', '등', '하체'], cycle: true }) // i18n-ok
  })
  it('fills are optional', () => expect(parseBlueprint(JSON.stringify({ kind: 'home', order }), canUse).fills).toEqual({}))
  it.each([
    ['a missing widget', { order: order.slice(1) }],
    ['a duplicate widget', { order: [...order.slice(1), order[1]] }],
    ['an unknown widget', { order: [...order.slice(1), 'html'] }],
    ['a prototype key', { order: [...order.slice(1), 'constructor'] }],
    ['an unknown fill key', { fills: { html: { analysis: '좋아요' } } }], // i18n-ok
    ['a prototype fill key', { fills: JSON.parse('{"__proto__":{"analysis":"x"}}') }],
    ['an extra fill field', { fills: { partSets: { size: 'l' } } }],
    ['an exercise on a non-exercise card', { fills: { partSets: { exerciseId: 1 } } }],
    ['an exercise the card cannot draw', { fills: { beforeAfter: { exerciseId: 2 } } }],
    ['numbers in analysis', { fills: { weekDots: { analysis: '이번 주 3번 했어요' } } }], // i18n-ok
    ['code in analysis', { fills: { weekDots: { analysis: '<script>alert</script>' } } }],
    ['flow on another card', { fills: { lineEx: { flow: { nodes: ['a', 'b'], cycle: true } } } }],
    ['flow without cycle', { fills: { flow: { flow: { nodes: ['a', 'b'] } } } }],
    ['a null fill', { fills: { partSets: null } }],
    ['extra top-level keys', { items: [] }],
  ])('rejects the whole response with %s', (_, extra) => {
    expect(() => parseBlueprint(json(extra as Record<string, unknown>), canUse)).toThrow('INVALID_RESPONSE')
  })
})

describe('mergeLayout', () => {
  const next = (o: WidgetType[] = order): Blueprint => ({ order: o, fills: { lineEx: { exerciseId: 2, analysis: '새 분석' } } }) // i18n-ok
  it('takes the AI order and fills for every card', () => {
    const out = mergeLayout(null, next(), new Date('2026-11-04T00:00:00Z'))
    expect(out.order).toEqual(order)
    expect(out.fills.lineEx?.exerciseId).toBe(2)
    expect(out.composedAt).toBe('2026-11-04T00:00:00.000Z')
  })
  it('keeps a pinned card at its place on the home and what it shows; never brings hidden cards back', () => {
    const prev: HomeLayout = { ...emptyLayout(), fills: { lineEx: { exerciseId: 1, analysis: '예전 분석' } }, hidden: ['goalRing'], pinned: ['lineEx'] } // i18n-ok
    const before = homeItems(prev).findIndex((i) => i.type === 'lineEx')
    const out = mergeLayout(prev, next(), new Date())
    expect(homeItems(out).findIndex((i) => i.type === 'lineEx')).toBe(before)
    expect(out.fills.lineEx).toEqual({ exerciseId: 1, analysis: '예전 분석' }) // i18n-ok
    expect(out.hidden).toEqual(['goalRing'])
    expect(homeItems(out).some((i) => i.type === 'goalRing')).toBe(false)
    expect(new Set(out.order)).toEqual(new Set(DEFAULT_ORDER)) // 숨긴 카드도 순서엔 남는다(다시 보이면 그 자리)
    const rest = homeItems(out).map((i) => i.type).filter((t) => t !== 'lineEx')
    expect(rest).toEqual(order.filter((t) => t !== 'lineEx' && t !== 'goalRing'))
  })
})

describe('readLayout (saved data, old and new)', () => {
  it('migrates a v1 layout: AI cards first, the rest in default order, hidden/pinned keys kept', () => {
    const v1 = {
      items: [{ type: 'bodyMap', size: 'm' }, { type: 'lineEx', size: 'm', exerciseId: 3, analysis: '좋아요' }, { type: 'flow', size: 'l', flow: { nodes: ['상체', '하체'], cycle: true } }], // i18n-ok
      composedAt: '2026-10-28T00:00:00.000Z', hidden: ['donutParts:', 'html:'], pinned: ['lineEx:3', 'donutParts:'], rule: 2,
    }
    const l = readLayout(v1)!
    expect(l.order.slice(0, 3)).toEqual(['bodyMap', 'lineEx', 'flow'])
    expect(l.order).toHaveLength(25)
    expect(l.fills.lineEx).toEqual({ exerciseId: 3, analysis: '좋아요' }) // i18n-ok
    expect(l.fills.flow).toEqual({ flow: { nodes: ['상체', '하체'], cycle: true } }) // i18n-ok
    expect(l.hidden).toEqual(['donutParts'])
    expect(l.pinned).toEqual(['lineEx']) // 숨긴 카드는 고정에서 빠진다
    expect(l.composedAt).toBeNull() // 25종 순서는 AI가 한 번 다시 짠다
    expect(shouldRecompose(l, undefined, new Date())).toBe(true)
  })
  it.each([
    null, 'x', 42, [], {}, { items: 'x' }, { items: [null, 3, { type: 'html' }] }, { v: 2 },
    { v: 2, order: 'x', fills: [], hidden: 'a', pinned: [7] }, { v: 2, order: ['html', 'flow', 'flow'], fills: { flow: { flow: 'bad' }, lineEx: { exerciseId: '1' }, partSets: { analysis: '이번 주 3번' } } }, // i18n-ok
  ])('never crashes on odd data (%#)', (raw) => {
    const l = readLayout(raw)
    if (l) {
      expect(new Set(l.order)).toEqual(new Set(DEFAULT_ORDER))
      expect(l.order).toHaveLength(25)
      expect(l.fills).toEqual({})
    }
  })
  it('round-trips a v2 layout and drops only broken fills', () => {
    const l: HomeLayout = { ...emptyLayout(), order: order, fills: { lineEx: { exerciseId: 1 } }, composedAt: '2026-11-04T00:00:00.000Z', hidden: ['flow'], pinned: ['tablePR'] }
    expect(readLayout(JSON.parse(JSON.stringify(l)))).toEqual(l)
    expect(readLayout({ ...l, fills: { ...l.fills, weekDots: { analysis: '<b>' } } })).toEqual(l)
  })
})

describe('shouldRecompose', () => {
  const layout: HomeLayout = { ...emptyLayout(), composedAt: '2026-10-28T09:00:00.000Z' }
  it('composes the first time, and when AI never ranked the home yet', () => {
    expect(shouldRecompose(null, undefined, new Date())).toBe(true)
    expect(shouldRecompose(emptyLayout(), undefined, new Date())).toBe(true)
  })
  it('waits seven days', () => expect(shouldRecompose(layout, '2026-11-02T19:00:00', new Date('2026-11-03T00:00:00Z'))).toBe(false))
  it('needs a workout after the last composition', () => {
    expect(shouldRecompose(layout, '2026-10-27T19:00:00', new Date('2026-11-05T00:00:00Z'))).toBe(false)
    expect(shouldRecompose(layout, '2026-11-04T19:00:00', new Date('2026-11-05T00:00:00Z'))).toBe(true)
  })
  it('a reset (settings) goes back to the default order and waits for the weekly cadence', () => {
    const now = new Date('2026-11-05T09:00:00.000Z'), reset = defaultLayout(now)
    expect(reset).toEqual({ v: 2, order: [...DEFAULT_ORDER], fills: {}, composedAt: now.toISOString(), hidden: [], pinned: [] })
    expect(shouldRecompose(reset, now.toISOString(), now)).toBe(false)
  })
})
