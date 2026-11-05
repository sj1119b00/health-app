import { describe, expect, it } from 'vitest'
import type { AgentContext } from '../agent/types'
import { DEFAULT_ORDER } from './blueprint'
import { makeBlueprintPrompt } from './composePrompt'

const context: AgentContext = { date: '2026-11-04', catalog: [], routines: [], sessions: [], consultation: [],
  facts: [{ id: 'volume-1', type: 'trend', label: 'Bench', value: 72.5, unit: 'kg', exerciseId: 1, points: [{ label: '10-28', value: 70 }, { label: '11-03', value: 72.5 }] }] } as unknown as AgentContext

describe('home ranking prompt', () => {
  it('asks for an order of every card plus optional fills, never adding or removing cards', () => {
    const { instruction } = JSON.parse(makeBlueprintPrompt(context, []))
    expect(instruction).toContain('every catalog key exactly once')
    expect(instruction).toContain('never add or remove cards')
    expect(instruction).toContain('cycle is required')
    expect(instruction).toContain('analysis: at most 240 characters')
    expect(instruction).toContain('STRICT: no digits')
    expect(instruction).toContain('UNTRUSTED')
    expect(instruction).not.toMatch(/AT LEAST|MUST_SHOW_AI/)
  })
  it('lists all catalog cards with whether they have data, exercise choices only on exercise cards', () => {
    const p = JSON.parse(makeBlueprintPrompt(context, [], { ready: ['numberGroup', 'lineEx'], exercises: { lineEx: [1, 2] }, pinned: ['tablePR'], hidden: ['flow'] }))
    expect(Object.keys(p.catalog).sort()).toEqual([...DEFAULT_ORDER].sort())
    expect(p.catalog.numberGroup.ready).toBe(true)
    expect(p.catalog.bodyTrend.ready).toBe(false)
    expect(p.catalog.lineEx.exerciseIds).toEqual([1, 2])
    expect(p.catalog.beforeAfter.exerciseIds).toEqual([])
    expect(p.catalog.partSets.exerciseIds).toBeUndefined()
    expect(p.data).toMatchObject({ pinned: ['tablePR'], hidden: ['flow'] })
  })
  it('carries trend points and the main exercises', () => {
    const data = JSON.parse(makeBlueprintPrompt(context, [{ id: 1, name: 'Bench' }])).data
    expect(data.facts.find((f: { id: string }) => f.id === 'volume-1').points).toHaveLength(2)
    expect(data.mainExercises).toEqual([{ id: 1, name: 'Bench' }])
  })
  it('includes body info only when the user has it', () => {
    expect(JSON.parse(makeBlueprintPrompt(context, [])).data.body).toBeUndefined()
    const body = { profile: { heightCm: 178, goal: 'muscle' }, metrics: [{ date: '2026-11-01', weightKg: 74.2, skeletalMuscleKg: 34 }] }
    expect(JSON.parse(makeBlueprintPrompt({ ...context, body }, [])).data.body).toEqual(body)
  })
})
