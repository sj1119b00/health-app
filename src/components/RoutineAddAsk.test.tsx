import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import RoutineAddAsk from './RoutineAddAsk'

afterEach(cleanup)
const items = [
  { exercise: { exerciseId: 9, targetWeight: 0, targetReps: 12, targetSets: 3, restSeconds: 60 }, name: 'Dead bug', muscle: '복근' as const, bodyweight: true }, // i18n-ok: 데이터 키
  { exercise: { exerciseId: 4, targetWeight: 40, targetReps: 10, targetSets: 2, restSeconds: 90 }, name: 'Cable row', muscle: '등' as const, bodyweight: false }, // i18n-ok: 데이터 키
]

it('lists today’s new exercises (all checked) and adds only the checked ones to the routine', async () => {
  const onAdd = vi.fn(), onSkip = vi.fn()
  render(<RoutineAddAsk routineName="Upper A" items={items} onAdd={onAdd} onSkip={onSkip} />)
  expect(screen.getByText(/Upper A/)).toBeInTheDocument()
  expect(screen.getByText(/3세트 × 12회|3 sets × 12 reps/)).toBeInTheDocument()
  expect(screen.getByText(/40kg/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Cable row' }))
  fireEvent.click(screen.getByRole('button', { name: /루틴에 1개 넣기|Add 1 to routine/ }))
  expect(onAdd).toHaveBeenCalledWith([items[0].exercise])
})

it('skip keeps the routine as is; nothing checked disables adding', () => {
  const onAdd = vi.fn(), onSkip = vi.fn()
  render(<RoutineAddAsk routineName="A" items={items} onAdd={onAdd} onSkip={onSkip} />)
  screen.getAllByRole('checkbox').forEach((c) => fireEvent.click(c))
  expect(screen.getByRole('button', { name: /루틴에 0개 넣기|Add 0/ })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: /넣지 않기|Don't add/ }))
  expect(onSkip).toHaveBeenCalled(); expect(onAdd).not.toHaveBeenCalled()
})
