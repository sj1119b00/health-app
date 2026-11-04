import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, addSession, listRoutines } from '../repo'
import FromHistory from './FromHistory'

configure({ asyncUtilTimeout: 5000 })
let e1: number
beforeEach(async () => {
  cleanup(); await db.delete(); await db.open(); await ensureSettings(); await ensureDefaultExercises()
  e1 = (await listExercises())[0].id!
  // 루틴 id 77은 지금 없다(삭제·보관된 루틴의 기록)
  await addSession({ routineId: 77, date: '2026-10-31T10:00:00.000Z', note: '', entries: [{ exerciseId: e1, targetWeight: 100, targetReps: 5, targetSets: 2, sets: [{ status: 'done', weight: 100, reps: 5 }, { status: 'done', weight: 100, reps: 5 }] }] })
})
afterEach(cleanup)

it('rebuilds a routine from an orphan workout, requiring a name', async () => {
  render(<MemoryRouter initialEntries={['/routines/from-history']}><Routes><Route path="/routines/from-history" element={<FromHistory />} /><Route path="/routines" element={<p>routines</p>} /></Routes></MemoryRouter>)
  fireEvent.click((await screen.findAllByRole('button', { name: /지금 없는 루틴|Not in your list/ })).find((b) => b.classList.contains('chip'))!)
  const row = (await screen.findAllByText(/지금 없는 루틴|Not in your list/)).find((el) => el.classList.contains('fh-tag'))!
  fireEvent.click(row.closest('button')!)
  fireEvent.click(await screen.findByRole('button', { name: /이 기록으로 루틴 만들기|Make a routine/ }))
  const create = screen.getByRole('button', { name: /^(루틴 만들기|Create routine)$/ })
  expect(create).toBeDisabled() // 이름을 모르는 기록 → 입력 필수
  fireEvent.change(screen.getByLabelText(/루틴 이름|Routine name/), { target: { value: 'Legs again' } })
  fireEvent.click(create)
  expect(await screen.findByText('routines')).toBeInTheDocument()
  await waitFor(async () => expect((await listRoutines()).find((r) => r.name === 'Legs again')?.exercises).toEqual([{ exerciseId: e1, targetWeight: 100, targetReps: 5, targetSets: 2, restSeconds: 90 }]))
}, 20000)
