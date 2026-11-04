import { describe, it, expect } from 'vitest'
import { collectContext, parseReply, makePrompt } from './domain'
import { db } from '../db'

export const plan = { kind: 'plan', reason: 'Recovery and gradual progression', schedule: 'Monday / Thursday', routines: [{ name: 'A', exercises: [{ exerciseId: 1, targetWeight: null, targetReps: 10, targetSets: 3, restSeconds: 90, loadNote: 'Choose a comfortable light load; unknown' }] }] }
const catalog = [{ id: 1, name: 'Squat', equipment: 'freeweight' as const, muscle: '하체' as const, incrementKg: 5 }]
describe('AI contract and explicit fitness-only data boundary', () => {
 it('collects all histories but excludes unrelated settings and credentials', async () => {
  await db.exercises.clear(); await db.sessions.clear(); await db.settings.clear()
  await db.exercises.bulkAdd(catalog)
  await db.settings.put({ id: 1, goal: 'strength', defaultRestSeconds: 90, heightCm: 175, suggestWeight: false, ...{ accessToken: 'NEVER' } })
  for (let n = 0; n < 8; n++) await db.sessions.add({ routineId: 0, date: String(n), entries: [], note: 'fitness note' })
  const ctx = await collectContext()
  expect(ctx.sessions).toHaveLength(8)
  expect(JSON.stringify(ctx)).not.toContain('NEVER')
  expect(ctx.profile).toEqual({ goal: 'strength', heightCm: 175 })
 })
 it('validates structured plans, catalog IDs, finite loads and unknown-load explanations', () => {
  expect(parseReply(JSON.stringify(plan), catalog, 4).kind).toBe('plan')
  expect(() => parseReply(JSON.stringify(plan), catalog, 3)).toThrow()
  expect(() => parseReply(JSON.stringify({ ...plan, routines: [{ name: 'X', exercises: [{ ...plan.routines[0].exercises[0], exerciseId: 999 }] }] }), catalog, 4)).toThrow()
  expect(() => parseReply(JSON.stringify({ ...plan, routines: [{ name: 'X', exercises: [{ ...plan.routines[0].exercises[0], targetWeight: -3 }] }] }), catalog, 4)).toThrow()
  expect(() => parseReply('{"kind":"question","text":"Hi","choices":[]}', catalog, 5)).toThrow()
  expect(parseReply('{"kind":"clarification","text":"RPE means effort"}', catalog, 2).kind).toBe('clarification')
 })
 it.each(['daily', 'revise'])('%s requires a plan even at four answers and unknown readiness', intent => {
  const prompt = JSON.parse(makePrompt({ sessions: [], routines: [], catalog, bodyMetrics: [], profile: {} }, [], 4, intent, 'en'))
  expect(prompt.instruction).toContain('MUST return kind:"plan"')
  expect(prompt.instruction).toContain('Do not ask new questions')
  expect(prompt.instruction).toContain('conservative recommendation or rest')
  expect(prompt.instruction).toContain('Never invent measurements')
 })
 it('daily rest advice keeps valid upcoming routines instead of empty exercise arrays', () => {
  const prompt = JSON.parse(makePrompt({ sessions: [], routines: [], catalog, bodyMetrics: [], profile: {} }, [], 4, 'daily', 'en'))
  expect(prompt.instruction).toContain('Never return empty routines or empty exercises')
  expect(prompt.instruction).toContain('upcoming scheduled workout, not a workout to perform today')
 })
 it('daily includes the runtime local calendar date and weekday', () => {
  const now = new Date(2026, 10, 3, 23, 30)
  const prompt = JSON.parse(makePrompt({ sessions: [], routines: [], catalog, bodyMetrics: [], profile: {} }, [], 4, 'daily', 'en', now))
  expect(prompt.instruction).toContain('2026-11-03 (Tuesday)')
 })
 it('prompts model-driven adaptive questions and refuses oversized histories instead of truncating', () => {
  const prompt = makePrompt({ sessions: [], routines: [], catalog, bodyMetrics: [], profile: {} }, [], 0, 'start', 'en')
  expect(prompt).toContain('4 or 5')
  expect(prompt).toContain('height')
  expect(() => makePrompt({ sessions: [], routines: [], catalog, bodyMetrics: [], profile: { note: 'a'.repeat(250001) } }, [], 0, 'start', 'en')).toThrow('HISTORY_TOO_LARGE')
 })
})
