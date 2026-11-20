import { db } from '../db'
import { dateKey as localDate } from '../logic/calendar'
import type { Meal, MealItem } from './types'

/** 식단 기록 저장소(폰에만). 사진은 저장하지 않는다. */
export async function addMeal(input: { source: Meal['source']; note?: string; items: MealItem[] }, at = new Date()): Promise<Meal> {
  const note = input.note?.trim()
  const m: Meal = { uid: crypto.randomUUID(), date: localDate(at), at: at.toISOString(), source: input.source, ...(note ? { note } : {}), items: input.items }
  m.id = await db.meals.add({ ...m })
  return m
}
export async function updateMeal(uid: string, items: MealItem[]): Promise<void> {
  await db.meals.where('uid').equals(uid).modify({ items })
}
export async function deleteMeal(uid: string): Promise<void> {
  await db.meals.where('uid').equals(uid).delete()
}
/** date(YYYY-MM-DD)보다 앞선 날의 기록 수 — "더 보기"를 보일지 */
export function countMealsBefore(date: string): Promise<number> {
  return db.meals.where('date').below(date).count()
}
/** sinceDate(YYYY-MM-DD)부터의 기록(시간순) */
export async function listMeals(sinceDate?: string): Promise<Meal[]> {
  const rows = sinceDate ? await db.meals.where('date').aboveOrEqual(sinceDate).toArray() : await db.meals.toArray()
  return rows.sort((a, b) => a.at.localeCompare(b.at))
}
