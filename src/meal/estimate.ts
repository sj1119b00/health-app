import { NUTRIENTS, type Meal, type MealItem, type Nutrient, type Range } from './types'

export const MAX_ITEMS = 12
export const MAX_NOTE = 200
const MAX_NAME = 40, MAX_AMOUNT = 40
const CAP: Record<Nutrient, number> = { kcal: 6000, carbs: 800, protein: 500, fat: 500 }
/**
 * AI 범위의 최대 폭: 가운데 값에서 위아래 이 비율까지(사용자 결정 2026-11-19 — 맞을 확률을 조금 내주고 범위를 좁게 보여 준다).
 * AI가 더 좁게 준 범위는 그대로 둔다. 모델에게 주는 지시문도 같은 값을 쓴다.
 */
export const SPREAD = 0.1

const INSTRUCTION = [
  'You estimate the nutrition of one meal for a workout log. The result is a rough estimate, never an exact value.',
  'Input: a meal photo (when data.hasPhoto is true) and/or the user description in data.note. Trust data.note over the photo for amounts and cooking method.',
  'List each distinct food or drink as one item (at most 12). For each: a short name and a short amount phrase (portion and one approximate gram figure, not a gram range) in the language data.lang ("ko" Korean, "en" English).',
  `For each item give [low, high] for kcal, carbs, protein and fat (grams). First work out your single best estimate, counting likely cooking oil, sauces and sugar inside the dish that contains them. Then give a tight range centered on that estimate: about ${SPREAD * 100} percent below and above it, tighter when data.note gives weights. Do not widen the range to cover doubt; put your judgment into the best estimate. low <= high, all numbers non-negative, no strings.`,
  'Reply with one JSON object only, no prose or Markdown: {"items":[{"name":s,"amount":s,"kcal":[n,n],"carbs":[n,n],"protein":[n,n],"fat":[n,n]}]}.',
  'If there is no food or drink to estimate, reply exactly {"items":[]}.',
].join(' ')

/** 요청 글(JSON, instruction 칸은 형식 수리 재요청이 덧붙여 쓴다). 사진은 따로 붙어 간다. */
export function makeMealPrompt(input: { lang: 'ko' | 'en'; note?: string; hasPhoto: boolean }): string {
  return JSON.stringify({ instruction: INSTRUCTION, data: { lang: input.lang, hasPhoto: input.hasPhoto, note: (input.note ?? '').trim().slice(0, MAX_NOTE) } })
}
export const MEAL_REPAIR = 'FORMAT_REPAIR: The previous response failed validation. Reply again with only the JSON object in the original schema: 1 to 12 items, every range an array of two non-negative numbers with low <= high, no extra keys, no prose.'

const round = (n: number) => Math.round(n)
function range(v: unknown, key: Nutrient): Range {
  if (!Array.isArray(v) || v.length !== 2) throw new Error('INVALID_RESPONSE')
  const [lo, hi] = v as unknown[]
  if (typeof lo !== 'number' || typeof hi !== 'number' || !Number.isFinite(lo) || !Number.isFinite(hi) || lo < 0 || hi < lo || hi > CAP[key]) throw new Error('INVALID_RESPONSE')
  // 가운데 값은 그대로 두고 폭만 ±SPREAD 안으로 좁힌다
  const mid = (lo + hi) / 2, half = Math.min((hi - lo) / 2, mid * SPREAD)
  return { lo: round(mid - half), hi: round(mid + half) }
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** AI 답 검증. 음식이 없다는 답은 NO_FOOD, 형식이 틀리면 INVALID_RESPONSE(한 번 다시 묻는다). */
export function parseMeal(raw: string): MealItem[] {
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}')
  let v: unknown
  try { v = JSON.parse(a >= 0 && b > a ? raw.slice(a, b + 1) : raw) } catch { throw new Error('INVALID_RESPONSE') }
  const items = (v as { items?: unknown } | null)?.items
  if (!Array.isArray(items) || items.length > MAX_ITEMS) throw new Error('INVALID_RESPONSE')
  if (!items.length) throw new Error('NO_FOOD')
  return items.map((it) => {
    if (!it || typeof it !== 'object') throw new Error('INVALID_RESPONSE')
    const o = it as Record<string, unknown>
    const name = text(o.name, MAX_NAME)
    if (!name) throw new Error('INVALID_RESPONSE')
    const amount = text(o.amount, MAX_AMOUNT)
    return { name, ...(amount ? { amount } : {}), kcal: range(o.kcal, 'kcal'), carbs: range(o.carbs, 'carbs'), protein: range(o.protein, 'protein'), fat: range(o.fat, 'fat') }
  })
}

// ── 수정 화면 계산 ──
/** 수정 중인 음식: base(AI 범위 또는 저장된 값) × portion, 그 위에 사용자가 직접 적은 값(over) */
export interface DraftItem { base: MealItem; name: string; portion: number; over: Partial<Record<Nutrient, number>> }
export const toDraft = (base: MealItem): DraftItem => ({ base, name: base.name, portion: 1, over: {} })
export const blankDraft = (): DraftItem => toDraft({ name: '', kcal: { lo: 0, hi: 0 }, carbs: { lo: 0, hi: 0 }, protein: { lo: 0, hi: 0 }, fat: { lo: 0, hi: 0 } })
const scale = (r: Range, f: number): Range => ({ lo: round(r.lo * f), hi: round(r.hi * f) })
const exact = (n: number): Range => ({ lo: round(n), hi: round(n) })

/**
 * 화면·저장에 쓰는 최종 값. 직접 적은 값은 범위 없이 그 값. 탄단지를 직접 적었는데 칼로리는 안 적었으면
 * 칼로리를 탄단지에서 다시 셈한다(4·4·9) — 탄단지와 칼로리가 따로 놀지 않게.
 */
export function resolve(d: DraftItem): MealItem {
  const macro = (k: 'carbs' | 'protein' | 'fat') => (d.over[k] != null ? exact(d.over[k]!) : scale(d.base[k], d.portion))
  const carbs = macro('carbs'), protein = macro('protein'), fat = macro('fat')
  const macroEdited = d.over.carbs != null || d.over.protein != null || d.over.fat != null
  const kcal = d.over.kcal != null ? exact(d.over.kcal)
    : macroEdited ? { lo: 4 * carbs.lo + 4 * protein.lo + 9 * fat.lo, hi: 4 * carbs.hi + 4 * protein.hi + 9 * fat.hi }
    : scale(d.base.kcal, d.portion)
  const name = d.name.trim()
  const edited = d.base.edited || name !== d.base.name || d.portion !== 1 || Object.keys(d.over).length > 0
  return { name, ...(d.base.amount ? { amount: d.base.amount } : {}), kcal, carbs, protein, fat, ...(edited ? { edited: true } : {}) }
}

export type Totals = Record<Nutrient, Range>
export function sumItems(items: MealItem[]): Totals {
  const z = (): Range => ({ lo: 0, hi: 0 })
  const out: Totals = { kcal: z(), carbs: z(), protein: z(), fat: z() }
  for (const it of items) for (const k of NUTRIENTS) { out[k].lo += it[k].lo; out[k].hi += it[k].hi }
  return out
}
export const sumMeals = (meals: Meal[]): Totals => sumItems(meals.flatMap((m) => m.items))

const num = (n: number) => n.toLocaleString('en-US')
/** 화면에 보이는 숫자 하나: 저장은 범위로 하되 보여 줄 땐 가운데 값(사용자 결정 2026-11-22). 520~680 → "600" */
export const fmtMid = (r: Range): string => num(Math.round((r.lo + r.hi) / 2))
