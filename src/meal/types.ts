/** 어림 범위(낮게~높게). 직접 적은 값은 lo === hi. */
export interface Range { lo: number; hi: number }
export type Nutrient = 'kcal' | 'carbs' | 'protein' | 'fat'
export const NUTRIENTS: Nutrient[] = ['kcal', 'carbs', 'protein', 'fat']

/** 음식 하나. 숫자는 정확한 값이 아니라 범위로 저장한다(AI 어림값의 오차를 그대로 남긴다). */
export interface MealItem {
  name: string
  /** 어림한 양(예: "1공기 · 약 200g") — AI가 쓴 글 그대로 */
  amount?: string
  kcal: Range
  carbs: Range
  protein: Range
  fat: Range
  /** 사용자가 이름·양·숫자를 고쳤다 */
  edited?: boolean
}

/** 식사 한 번(폰에만 저장). 사진은 저장하지 않는다 — 숫자와 글만 남긴다. */
export interface Meal {
  id?: number
  uid: string
  /** YYYY-MM-DD(기기 날짜) */
  date: string
  /** ISO 시각 */
  at: string
  /** photo·text = AI 어림, manual = 성분표 보고 직접 적음(AI 없이) */
  source: 'photo' | 'text' | 'manual'
  /** 사용자가 덧붙인 한 줄 설명 */
  note?: string
  items: MealItem[]
}
