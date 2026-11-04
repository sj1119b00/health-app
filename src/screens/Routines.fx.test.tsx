import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, saveRoutine } from '../repo'
import Routines from './Routines'
import type { RoutineFx } from '../routineChange/plan'

let a: number, c: number
beforeEach(async () => {
  cleanup(); await db.delete(); await db.open(); await ensureSettings()
  a = await saveRoutine({ name: 'Upper A', order: 0, exercises: [] })
  c = await saveRoutine({ name: 'Brand new', order: 2, exercises: [] })
})
afterEach(cleanup)

it('after applying changes: ghost of the deleted routine leaves, chips mark updated/new, toast shows', async () => {
  const fx: RoutineFx = { n: 3, prev: [{ id: a, name: 'Upper A', n: 0 }, { id: 99, name: 'Lower B', n: 2 }], updated: [a], deleted: [99] }
  render(<MemoryRouter initialEntries={[{ pathname: '/routines', state: { rcApplied: fx } }]}><Routes><Route path="/routines" element={<Routines />} /></Routes></MemoryRouter>)
  expect(await screen.findByText('Brand new')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(/루틴 3개를 바꿨어요|Changed 3 routines/)
  expect(screen.getByText(/^(수정됨|Updated)$/).closest('button')).toHaveTextContent('Upper A')
  expect(screen.getByText(/^(새로|New)$/).closest('button')).toHaveTextContent('Brand new')
  expect(screen.getByText('Lower B')).toBeInTheDocument() // 잠깐 남았다가
  await waitFor(() => expect(screen.queryByText('Lower B')).not.toBeInTheDocument()) // 사라진다
  expect(c).toBeGreaterThan(0)
})

it('a normal visit has no chips, ghosts or toast', async () => {
  render(<MemoryRouter initialEntries={['/routines']}><Routes><Route path="/routines" element={<Routines />} /></Routes></MemoryRouter>)
  expect(await screen.findByText('Brand new')).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByText(/^(수정됨|Updated|새로|New)$/)).not.toBeInTheDocument()
})
