import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import StartSuggestSheet from './StartSuggestSheet'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import type { PreWorkoutContext } from '../ai/preWorkout'
import type { Exercise } from '../types'

const m = vi.hoisted(() => ({ review: vi.fn() }))
vi.mock('../ai/preWorkout', () => ({ reviewPreWorkout: m.review }))
const row: StartSuggestionRow = { exerciseId: 1, name: 'Bench', baseWeight: 60, suggestedWeight: 62.5, targetReps: 8, reason: 'engine reason', lowConfidence: false }
const ctx = { entries: [], catalog: [{ id: 1, name: 'Bench', equipment: 'freeweight' }, { id: 9, name: 'Dead bug', equipment: 'bodyweight' }] } as unknown as PreWorkoutContext
// 운동 검색 시트의 결과 항목(시트의 ✕·새 운동 만들기 버튼과 구분)
const pickItems = (name: RegExp) => screen.queryAllByRole('button', { name }).filter((b) => b.classList.contains('picker-item'))
const handlers = () => ({ onApply: vi.fn(async () => {}), onKeep: vi.fn(), onNothing: vi.fn() })
beforeEach(() => { m.review.mockReset() })
afterEach(cleanup)
const catalog = [{ id: 1, name: 'Bench', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, { id: 9, name: 'Dead bug', muscle: '복근', equipment: 'bodyweight', incrementKg: 0 }, { id: 12, name: 'Plank', muscle: '복근', equipment: 'bodyweight', incrementKg: 0 }] as Exercise[] // i18n-ok: 부위 값은 저장 키
const onCreateExercise = vi.fn(async (d: { name: string }) => ({ id: 77, name: d.name, muscle: '복근', equipment: 'bodyweight', incrementKg: 0 }) as Exercise) // i18n-ok
const mount = (h: ReturnType<typeof handlers>, rows = [row]) => render(<StartSuggestSheet rows={rows} context={ctx} exerciseName={(id) => ctx.catalog.find((e) => e.id === id)!.name} catalog={catalog} onCreateExercise={onCreateExercise} {...h} />)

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
  fireEvent.click(screen.getByRole('tab', { name: /바꾸기|Change/ }))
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

it('"Add your own" picks from the exercise search and applies it with the rest', async () => {
  m.review.mockReturnValue(new Promise(() => {}))
  const h = handlers(); mount(h)
  fireEvent.click(screen.getByRole('button', { name: /직접 운동 추가|Add your own/ }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Plank' } })
  fireEvent.click(pickItems(/Plank/)[0])
  expect(screen.getByRole('button', { name: /Plank 빼기|Remove Plank/ })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /1개 적용|Apply 1/ }))
  await waitFor(() => expect(h.onApply).toHaveBeenCalled())
  const arg = (h.onApply.mock.calls[0] as unknown as [{ added: Exercise[]; engine: Record<number, unknown> }])[0]
  expect(arg.added.map((x) => x.id)).toEqual([12])
  expect(arg.engine).toEqual({})
})

it('own additions survive "start without suggestions" and are excluded from the search once added', async () => {
  m.review.mockReturnValue(new Promise(() => {}))
  const h = handlers(); mount(h)
  fireEvent.click(screen.getByRole('button', { name: /직접 운동 추가|Add your own/ }))
  fireEvent.click(pickItems(/Dead bug/)[0])
  fireEvent.click(screen.getByRole('button', { name: /직접 운동 추가|Add your own/ }))
  expect(pickItems(/Dead bug/)).toHaveLength(0) // 이미 담김
  expect(pickItems(/Plank/)).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: /닫기|Close/ }))
  fireEvent.click(screen.getByRole('button', { name: /추천 없이|without/i }))
  expect(h.onKeep).toHaveBeenCalledWith([expect.objectContaining({ id: 9 })])
})

it('does not auto-start when AI has nothing but the user already added an exercise', async () => {
  let resolve!: (v: unknown) => void
  m.review.mockReturnValue(new Promise((r) => { resolve = r }))
  const h = handlers(); mount(h, [])
  fireEvent.click(screen.getByRole('button', { name: /직접 운동 추가|Add your own/ }))
  fireEvent.click(pickItems(/Plank/)[0])
  resolve({ kind: 'no_change' })
  await new Promise((r) => setTimeout(r, 20))
  expect(h.onNothing).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /1개 적용|Apply 1/ })).toBeEnabled()
})


// 목업 04 "행 상세": 펼친 이유(행 아래 인라인)에서 바로 적용(체크). 이미 고른 행엔 버튼이 없다.
it('why detail has an apply button that checks the row', async () => {
  m.review.mockReturnValue(new Promise(() => {}))
  const h = handlers(); mount(h)
  fireEvent.click(screen.getByRole('button', { name: /이유|Why/ }))
  fireEvent.click(screen.getByRole('button', { name: /적용할게요|Apply this/ }))
  expect(screen.getByRole('checkbox', { name: /Bench/ })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('button', { name: /고른 1개|Apply 1/ })).toBeEnabled()
  expect(screen.queryByRole('button', { name: /적용할게요|Apply this/ })).not.toBeInTheDocument()
})
