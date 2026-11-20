import { describe, expect, it } from 'vitest'
import { blankDraft, fmtRange, makeMealPrompt, parseMeal, resolve, SPREAD, sumItems, toDraft } from './estimate'
import type { MealItem } from './types'

const rice: MealItem = { name: 'Rice', amount: '1 bowl', kcal: { lo: 280, hi: 340 }, carbs: { lo: 63, hi: 72 }, protein: { lo: 6, hi: 7 }, fat: { lo: 1, hi: 1 } }
const reply = (items: unknown) => JSON.stringify({ items })
const raw = { name: 'Rice', amount: '1 bowl', kcal: [280, 340], carbs: [63, 72], protein: [6, 7], fat: [1, 1] }

describe('parseMeal', () => {
  it('reads ranges and ignores text around the JSON', () => {
    expect(parseMeal('```json\n' + reply([raw]) + '\n```')).toEqual([rice])
  })
  it('rounds and keeps a missing amount out', () => {
    const [it0] = parseMeal(reply([{ ...raw, amount: undefined, kcal: [280.4, 339.6] }]))
    expect(it0.kcal).toEqual({ lo: 280, hi: 340 })
    expect('amount' in it0).toBe(false)
  })
  it('says NO_FOOD for an empty list', () => { expect(() => parseMeal(reply([]))).toThrow('NO_FOOD') })
  it.each([
    ['not json', 'hello'],
    ['low above high', reply([{ ...raw, kcal: [400, 300] }])],
    ['negative', reply([{ ...raw, fat: [-1, 2] }])],
    ['numeric string', reply([{ ...raw, protein: ['5', 7] }])],
    ['single number', reply([{ ...raw, carbs: 60 }])],
    ['absurd value', reply([{ ...raw, kcal: [100, 99999] }])],
    ['no name', reply([{ ...raw, name: ' ' }])],
    ['too many items', reply(Array(13).fill(raw))],
  ])('rejects %s', (_label, text) => { expect(() => parseMeal(text)).toThrow('INVALID_RESPONSE') })
})

describe('range width (narrow on purpose: the user chose tighter ranges over coverage)', () => {
  const one = (r: Partial<typeof raw>) => parseMeal(reply([{ ...raw, ...r }]))[0]
  it('narrows a wide AI range to 10 percent either side of its middle', () => {
    expect(one({ kcal: [550, 850] }).kcal).toEqual({ lo: 630, hi: 770 })
    expect(one({ carbs: [80, 120] }).carbs).toEqual({ lo: 90, hi: 110 })
  })
  it('keeps a range that is already narrower', () => {
    expect(one({ kcal: [300, 320] }).kcal).toEqual({ lo: 300, hi: 320 })
  })
  it('keeps an exact value and zero as they are', () => {
    expect(one({ kcal: [300, 300] }).kcal).toEqual({ lo: 300, hi: 300 })
    expect(one({ fat: [0, 0] }).fat).toEqual({ lo: 0, hi: 0 })
  })
  it('tells the model the same width the app enforces', () => {
    expect(SPREAD).toBe(0.1)
    expect(JSON.parse(makeMealPrompt({ lang: 'en', hasPhoto: true })).instruction).toContain('10 percent')
  })
})

describe('makeMealPrompt', () => {
  it('is JSON with an instruction the repair pass can extend', () => {
    const p = JSON.parse(makeMealPrompt({ lang: 'ko', note: '  밥 반 공기  ', hasPhoto: true })) // i18n-ok — 테스트 입력
    expect(typeof p.instruction).toBe('string')
    expect(p.data).toEqual({ lang: 'ko', hasPhoto: true, note: '밥 반 공기' }) // i18n-ok — 테스트 입력
  })
})

describe('resolve', () => {
  it('keeps the AI range untouched when nothing is edited', () => { expect(resolve(toDraft(rice))).toEqual(rice) })
  it('scales every range with the portion and marks it edited', () => {
    const r = resolve({ ...toDraft(rice), portion: 1.5 })
    expect(r.kcal).toEqual({ lo: 420, hi: 510 })
    expect(r.carbs).toEqual({ lo: 95, hi: 108 })
    expect(r.edited).toBe(true)
  })
  it('stores a typed value as an exact number', () => {
    const r = resolve({ ...toDraft(rice), over: { kcal: 300 } })
    expect(r.kcal).toEqual({ lo: 300, hi: 300 })
    expect(r.carbs).toEqual(rice.carbs)
  })
  it('recomputes calories from macros when a macro is typed', () => {
    const r = resolve({ ...toDraft(rice), over: { carbs: 50 } })
    expect(r.kcal).toEqual({ lo: 4 * 50 + 4 * rice.protein.lo + 9 * rice.fat.lo, hi: 4 * 50 + 4 * rice.protein.hi + 9 * rice.fat.hi })
  })
  it('keeps typed calories even when macros are typed', () => {
    expect(resolve({ ...toDraft(rice), over: { carbs: 50, kcal: 310 } }).kcal).toEqual({ lo: 310, hi: 310 })
  })
  it('lets the user add a food by hand', () => {
    const r = resolve({ ...blankDraft(), name: ' Egg ', over: { kcal: 80, protein: 6 } })
    expect(r).toMatchObject({ name: 'Egg', kcal: { lo: 80, hi: 80 }, protein: { lo: 6, hi: 6 }, edited: true })
  })
})

describe('totals', () => {
  it('adds lows and highs separately', () => {
    expect(sumItems([rice, rice]).kcal).toEqual({ lo: 560, hi: 680 })
  })
  it('formats a range, or one number when exact', () => {
    expect(fmtRange({ lo: 1250, hi: 1640 })).toBe('1,250~1,640')
    expect(fmtRange({ lo: 600, hi: 600 })).toBe('600')
  })
})
