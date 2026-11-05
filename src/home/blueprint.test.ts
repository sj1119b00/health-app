import { describe, expect, it, vi } from 'vitest'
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

// 요청(2026-11-05): 고정 영역·기본 카드 말고 AI가 새 카드를 2장 이상 넣어야 사용자가 연동을 알아본다
import { checkComposition, newCardTarget, MIN_NEW_CARDS, type ComposeRule, type DrawableWidget } from './blueprint'
describe('새 카드 규칙(연동이 보이게)', () => {
  const drawable: DrawableWidget[] = [{ type: 'numberGroup' }, { type: 'tableRecent' }, { type: 'weekDots' }, { type: 'partSets' }, { type: 'bodyMap' }, { type: 'lineEx', exerciseIds: [1, 2] }, { type: 'flow' }]
  const rule = (over: Partial<ComposeRule> = {}): ComposeRule => ({ drawable, canDraw: (it) => drawable.some((w) => w.type === it.type && (!w.exerciseIds || w.exerciseIds.includes(it.exerciseId!))), pinned: [], hidden: [], ...over })
  const items = (...types: [string, number?][]) => types.map(([type, exerciseId]) => ({ type, size: 'm', ...(exerciseId ? { exerciseId } : {}) }) as BlueprintItem)
  it(`asks for ${MIN_NEW_CARDS} new cards, fewer only when the records cannot draw that many`, () => {
    expect(newCardTarget(rule())).toBe(MIN_NEW_CARDS)
    expect(newCardTarget({ drawable: [{ type: 'numberGroup' }, { type: 'weekDots' }, { type: 'flow' }], pinned: [], hidden: [] })).toBe(1) // 기록 없음: 흐름도만
    expect(newCardTarget({ drawable: [{ type: 'numberGroup' }, { type: 'flow' }], pinned: [], hidden: ['flow:'] })).toBe(0)
  })
  it('accepts a layout with two new cards next to the basic ones', () => {
    expect(() => checkComposition(items(['numberGroup'], ['partSets'], ['lineEx', 1]), rule())).not.toThrow()
  })
  it.each([
    ['only basic cards', items(['numberGroup'], ['tableRecent'], ['weekDots'])],
    ['one new card', items(['numberGroup'], ['tableRecent'], ['partSets'])],
    ['the same card twice', items(['numberGroup'], ['flow'], ['flow'])],
    ['new cards the records cannot draw', items(['numberGroup'], ['heatGrass'], ['lineEx', 9])],
  ])('rejects %s', (_, list) => expect(() => checkComposition(list, rule())).toThrow('TOO_FEW_NEW_CARDS'))
  it('pinned and hidden cards never count as new', () => {
    expect(() => checkComposition(items(['numberGroup'], ['partSets'], ['bodyMap']), rule({ pinned: ['partSets:'] }))).toThrow('TOO_FEW_NEW_CARDS')
    expect(() => checkComposition(items(['numberGroup'], ['partSets'], ['bodyMap'], ['flow']), rule({ hidden: ['bodyMap:'] }))).not.toThrow()
    expect(() => checkComposition(items(['numberGroup'], ['partSets'], ['bodyMap']), rule({ hidden: ['bodyMap:'] }))).toThrow('TOO_FEW_NEW_CARDS')
  })
  it('needs at least three drawn cards, counting pinned ones that stay', () => {
    expect(() => checkComposition(items(['partSets'], ['bodyMap'], ['heatGrass']), rule())).toThrow('TOO_FEW_NEW_CARDS')
    expect(() => checkComposition(items(['partSets'], ['bodyMap'], ['heatGrass']), rule({ pinned: ['tableRecent:'] }))).not.toThrow()
  })
})

// 업데이트 직후에도 연동이 보이게: 규칙 전에 짠 배치가 새 카드를 못 보이면 한 번만 다시 짠다
import { needsRuleUpgrade, defaultLayout, DEFAULT_BLUEPRINT, HOME_RULE } from './blueprint'
describe('needsRuleUpgrade', () => {
  const drawable: DrawableWidget[] = [{ type: 'numberGroup' }, { type: 'tableRecent' }, { type: 'weightChange' }, { type: 'partSets' }, { type: 'bodyMap' }, { type: 'flow' }]
  const rule: ComposeRule = { drawable, canDraw: (it) => drawable.some((w) => w.type === it.type), pinned: [], hidden: [] }
  const layout = (types: string[], extra: Partial<HomeLayout> = {}): HomeLayout => ({ items: types.map((type) => ({ type, size: 'm' }) as BlueprintItem), composedAt: '2026-11-04T00:00:00.000Z', hidden: [], pinned: [], ...extra })
  it('re-composes an old basic-only layout once', () => {
    expect(needsRuleUpgrade(layout(['numberGroup', 'tableRecent', 'weightChange']), () => rule)).toBe(true)
    expect(needsRuleUpgrade(layout(['numberGroup', 'partSets', 'heatGrass']), () => rule)).toBe(true) // 새 카드 하나는 못 그린다
  })
  it('keeps old layouts that AI made with new cards (pinned or hidden by the user still count) and every layout made under the rule', () => {
    expect(needsRuleUpgrade(layout(['numberGroup', 'partSets', 'bodyMap']), () => rule)).toBe(false)
    expect(needsRuleUpgrade(layout(['numberGroup', 'partSets', 'bodyMap'], { pinned: ['partSets:'] }), () => rule)).toBe(false)
    expect(needsRuleUpgrade(layout(['numberGroup', 'partSets', 'bodyMap'], { hidden: ['bodyMap:'] }), () => rule)).toBe(false) // 숨기기 한 번에 홈 전체를 다시 짜지 않는다
    expect(needsRuleUpgrade(layout(['numberGroup', 'tableRecent', 'weightChange'], { rule: HOME_RULE }), () => rule)).toBe(false) // 사용자가 숨긴 결과는 주기 전에 되돌리지 않는다
    expect(needsRuleUpgrade(null, () => rule)).toBe(false)
    const make = vi.fn(() => rule) // 규칙 뒤 배치·배치 없음은 그릴 수 있는 위젯을 훑지 않는다
    needsRuleUpgrade(layout(['numberGroup'], { rule: HOME_RULE }), make); needsRuleUpgrade(null, make)
    expect(make).not.toHaveBeenCalled()
  })
  it('marks layouts it merges with the current rule', () => {
    expect(mergeLayout(null, [{ type: 'partSets', size: 'm' }], new Date()).rule).toBe(HOME_RULE)
  })
  // 설정 › 홈 배치 초기화는 "기본 카드 세 개로 돌아가요" — 새 카드 규칙 때문에 곧바로 다시 짜면 안 된다
  it('keeps a reset to the default cards until the weekly re-compose', () => {
    const now = new Date('2026-11-05T09:00:00.000Z'), reset = defaultLayout(now)
    expect(reset).toEqual({ items: DEFAULT_BLUEPRINT, composedAt: now.toISOString(), hidden: [], pinned: [], rule: HOME_RULE })
    expect(needsRuleUpgrade(reset, () => rule)).toBe(false)
    expect(shouldRecompose(reset, now.toISOString(), now)).toBe(false)
  })
})
