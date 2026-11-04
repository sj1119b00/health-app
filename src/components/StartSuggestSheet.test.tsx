import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import StartSuggestSheet from './StartSuggestSheet'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import type { PreWorkoutContext } from '../ai/preWorkout'

const m = vi.hoisted(() => ({ review: vi.fn() }))
vi.mock('../ai/preWorkout', () => ({ reviewPreWorkout: m.review }))
const row: StartSuggestionRow = { exerciseId: 1, name: 'Bench', baseWeight: 60, suggestedWeight: 62.5, targetReps: 8, reason: 'engine reason', lowConfidence: false }
const ctx = { entries: [], catalog: [{ id: 1, name: 'Bench', equipment: 'freeweight' }, { id: 9, name: 'Dead bug', equipment: 'bodyweight' }] } as unknown as PreWorkoutContext
const handlers = () => ({ onApply: vi.fn(async () => {}), onKeep: vi.fn(), onNothing: vi.fn() })
beforeEach(() => { m.review.mockReset() })
afterEach(cleanup)
const mount = (h: ReturnType<typeof handlers>, rows = [row]) => render(<StartSuggestSheet rows={rows} context={ctx} exerciseName={(id) => ctx.catalog.find((e) => e.id === id)!.name} {...h} />)

it('shows engine rows immediately while AI thinks, and the engine reason carries no AI tag', async () => {
  m.review.mockReturnValue(new Promise(() => {}))
  const h = handlers(); mount(h)
  expect(screen.getByText('Bench')).toBeInTheDocument()
  expect(screen.getByRole('status')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /이유|Why/ }))
  expect(screen.getByText(/engine reason/)).toBeInTheDocument()
  expect(screen.queryByText('AI')).not.toBeInTheDocument()
})

it('adds tabs for new exercises; an AI update to the same exercise loses to the engine value', async () => {
  const changes = [{ type: 'update', exerciseId: 1, targets: [{ weight: 70, reps: 5 }], reason: 'x' }, { type: 'add', exerciseId: 9, targets: [{ weight: 0, reps: 12 }], reason: 'core gap' }]
  m.review.mockResolvedValue({ kind: 'changes', changes })
  const h = handlers(); mount(h)
  fireEvent.click(await screen.findByRole('tab', { name: /새 운동|New exercises/ }))
  expect(screen.getByText('Dead bug')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Dead bug' }))
  fireEvent.click(screen.getByRole('tab', { name: /올리기|Increase/ }))
  expect(screen.queryByText(/70kg/)).not.toBeInTheDocument() // 엔진 값(62.5)이 이긴다
  fireEvent.click(screen.getByRole('checkbox', { name: /Bench/ }))
  fireEvent.click(screen.getByRole('button', { name: /2/ }))
  await waitFor(() => expect(h.onApply).toHaveBeenCalled())
  const arg = (h.onApply.mock.calls[0] as unknown as [{ engine: Record<number, unknown>; ai: unknown[]; aiSelected: Set<number> }])[0]
  expect(arg.engine[1]).toEqual({ weight: 62.5, reps: 8 })
  expect([...arg.aiSelected]).toEqual([9])
  expect(arg.ai).toBe(changes) // 승인용 원래 배열
})

it('starts right away when there is nothing to suggest', async () => {
  m.review.mockResolvedValue({ kind: 'no_change' })
  const h = handlers(); mount(h, [])
  await waitFor(() => expect(h.onNothing).toHaveBeenCalledTimes(1))
})
