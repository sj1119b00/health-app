import { beforeEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings } from '../repo'
import History from './History'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  localStorage.setItem('health:tour:history', '1')
  await db.delete(); await db.open(); await ensureSettings()
})

it('opens the exact older source session after live query loads, without changing records', async () => {
  await db.sessions.bulkAdd([
    { id: 11, routineId: 0, date: '2024-01-12T12:00:00', note: 'older source evidence', entries: [] },
    { id: 12, routineId: 0, date: '2024-01-12T15:00:00', note: 'same day other evidence', entries: [] },
    { id: 13, routineId: 0, date: '2025-06-20T12:00:00', note: 'latest evidence', entries: [] },
  ])
  const before = await db.sessions.toArray()
  render(<MemoryRouter initialEntries={['/history?session=11']}><History /></MemoryRouter>)
  expect(await screen.findByLabelText('이 기록 삭제')).toBeInTheDocument()
  expect(screen.getByText(/older source evidence/)).toBeInTheDocument()
  expect(screen.getByText(/2024.*1/)).toBeInTheDocument()
  expect(await db.sessions.toArray()).toEqual(before)
  fireEvent.click(screen.getByLabelText('닫기'))
  // 시트는 0.22초 내려간 뒤 사라진다
  await waitFor(() => expect(screen.queryByLabelText('이 기록 삭제')).not.toBeInTheDocument())
})

it.each(['missing', '999', '11oops'])('safely falls back for invalid session %s', async (id) => {
  await db.sessions.add({ id: 11, routineId: 0, date: '2025-06-20T12:00:00', note: '', entries: [] })
  render(<MemoryRouter initialEntries={[`/history?session=${id}`]}><History /></MemoryRouter>)
  expect(await screen.findByText('상세 보기')).toBeInTheDocument()
  expect(screen.queryByLabelText('이 기록 삭제')).not.toBeInTheDocument()
})
