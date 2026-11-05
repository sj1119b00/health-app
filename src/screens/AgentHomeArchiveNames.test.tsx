import { beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, listRoutines } from '../repo'
import { BasicHome } from './Home'

beforeEach(async () => {
  cleanup(); localStorage.clear(); vi.restoreAllMocks()
  localStorage.setItem('health:tour:app-guide', '1')
  await db.delete(); await db.open(); await ensureSettings()
})

it('uses archived routine names in recent records and weekly statistics without making them selectable', async () => {
  await db.routines.add({ id: 81, name: 'Archived strength plan', order: 0, aiArchived: true, aiArchivedAt: new Date().toISOString(), exercises: [] })
  await db.sessions.add({ id: 91, routineId: 81, date: new Date().toISOString(), note: 'preserved', entries: [] })
  const before = await db.sessions.toArray()
  render(<MemoryRouter><BasicHome /></MemoryRouter>)
  expect(await screen.findByText('Archived strength plan')).toBeInTheDocument()
  // 이번 주 숫자 카드(기본 배치)가 보관된 루틴의 운동도 센다
  await waitFor(() => expect(document.querySelector('.hw-tile .hw-n')?.textContent).toMatch(/^1/), { timeout: 3000 })
  // 보관된 루틴은 "다음 차례"로 고를 수 없다
  expect(screen.getByRole('button', { name: /운동 시작|Start workout/ })).not.toHaveTextContent('Archived strength plan')
  expect(await listRoutines()).toEqual([])
  expect(await db.sessions.toArray()).toEqual(before)
})
