import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import CardDetail from './CardDetail'
import { saveLayout } from './layoutStore'
import type { Session } from '../types'

// 매주 수요일, 39주 전부터 이번 주까지 무게가 1kg씩 오른 기록(가장 오래된 50kg → 이번 주 89kg)
const now = new Date(2026, 10, 4, 12)
const sessions: Session[] = Array.from({ length: 40 }, (_, k) => {
  const w = 39 - k, d = new Date(now.getTime() - w * 7 * 864e5)
  return { id: k + 1, routineId: 1, date: d.toISOString(), note: '', entries: [{ exerciseId: 1, targetWeight: 0, targetReps: 5, targetSets: 1, sets: [{ status: 'done', weight: 50 + k, reps: 5 }] }] }
})
vi.mock('./useHomeData', () => ({ useHomeData: () => ({ loaded: true, sessions, exercises: [], body: [], now, exName: () => 'Bench', routineName: () => 'r' }) }))
beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('period chips redraw the trend and its summary (3·6 months·all, 6 months = home card)', () => {
  saveLayout({ items: [{ type: 'lineEx', size: 'm', exerciseId: 1 }], composedAt: '2026-11-03T00:00:00.000Z', hidden: [], pinned: [] })
  const { container } = render(<MemoryRouter initialEntries={['/home/card/lineEx%3A1']}><Routes><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)
  const sum = () => container.querySelector('.hw-sum')!.textContent
  const chip = (name: RegExp) => screen.getByRole('tab', { name })
  expect(chip(/^(6개월|6 months)$/)).toHaveAttribute('aria-selected', 'true')
  expect(sum()).toMatch(/89.*64.*\+25/) // 최고 · 기간 첫 기록(26주 전) · 변화
  fireEvent.click(chip(/^(3개월|3 months)$/))
  expect(sum()).toMatch(/89.*77.*\+12/)
  fireEvent.click(chip(/^(전체|All)$/))
  expect(sum()).toMatch(/89.*50.*\+39/)
})

it('cards without a time range have no period chips', () => {
  saveLayout({ items: [{ type: 'tableRecent', size: 'm' }], composedAt: '2026-11-03T00:00:00.000Z', hidden: [], pinned: [] })
  render(<MemoryRouter initialEntries={['/home/card/tableRecent%3A']}><Routes><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)
  expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
})
