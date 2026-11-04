import { beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, listRoutines } from '../repo'
import * as homeStats from '../logic/homeStats'
import { BasicHome } from './Home'

beforeEach(async () => {
  cleanup(); localStorage.clear(); vi.restoreAllMocks()
  localStorage.setItem('health:tour:app-guide', '1')
  await db.delete(); await db.open(); await ensureSettings()
})

it('uses archived routine names in recent records and weekly statistics without making them selectable', async () => {
  const stats = vi.spyOn(homeStats, 'computeHomeStats')
  await db.routines.add({ id: 81, name: 'Archived strength plan', order: 0, aiArchived: true, aiArchivedAt: new Date().toISOString(), exercises: [] })
  await db.sessions.add({ id: 91, routineId: 81, date: new Date().toISOString(), note: 'preserved', entries: [] })
  const before = await db.sessions.toArray()
  render(<MemoryRouter><BasicHome /></MemoryRouter>)
  expect(await screen.findByText('Archived strength plan')).toBeInTheDocument()
  await waitFor(() => {
    const result = stats.mock.results.at(-1)?.value as homeStats.HomeStats
    expect(result.days.flatMap((day) => day.routineNames)).toContain('Archived strength plan')
  })
  expect(await listRoutines()).toEqual([])
  expect(await db.sessions.toArray()).toEqual(before)
})
