import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { exportAll, importAll, mergeBackup } from '../repo'
import { addMeal, deleteMeal, listMeals, updateMeal } from './store'
import type { MealItem } from './types'

const rice: MealItem = { name: 'Rice', kcal: { lo: 280, hi: 340 }, carbs: { lo: 60, hi: 75 }, protein: { lo: 5, hi: 7 }, fat: { lo: 0, hi: 2 } }

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open() })

describe('meal store', () => {
  it('saves ranges as they are, lists by day, edits and deletes', async () => {
    const a = await addMeal({ source: 'photo', note: ' half bowl ', items: [rice] }, new Date('2026-11-18T12:00:00'))
    await addMeal({ source: 'text', items: [rice] }, new Date('2026-11-19T08:00:00'))
    expect(a).toMatchObject({ date: '2026-11-18', source: 'photo', note: 'half bowl', items: [rice] })
    expect((await listMeals('2026-11-19')).length).toBe(1)
    await updateMeal(a.uid, [{ ...rice, kcal: { lo: 300, hi: 300 }, edited: true }])
    expect((await listMeals())[0].items[0].kcal).toEqual({ lo: 300, hi: 300 })
    await deleteMeal(a.uid)
    expect((await listMeals()).length).toBe(1)
  })
  it('travels with backup: export, replace and merge', async () => {
    const a = await addMeal({ source: 'photo', items: [rice] })
    const backup = await exportAll()
    expect(backup.meals?.map((m) => m.uid)).toEqual([a.uid])
    await deleteMeal(a.uid)
    await importAll(backup)
    expect((await listMeals()).map((m) => m.uid)).toEqual([a.uid])
    const r = await mergeBackup({ ...backup, meals: [...backup.meals!, { ...backup.meals![0], uid: 'other' }] })
    expect(r.meals).toBe(1)
    expect((await listMeals()).length).toBe(2)
  })
})
