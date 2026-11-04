import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import CardDetail from './CardDetail'
import { saveLayout } from './layoutStore'

vi.mock('./useHomeData', () => ({ useHomeData: () => ({ sessions: [], exercises: [], body: [], now: new Date(2026, 10, 4), exName: () => 'x', routineName: () => 'r' }) }))
const ANALYSIS = '이번 주는 쉬는 날이 길었어요' // i18n-ok: 테스트 데이터
beforeEach(() => localStorage.clear())
afterEach(cleanup)
const open = (key: string) => render(<MemoryRouter initialEntries={[`/home/card/${encodeURIComponent(key)}`]}><Routes><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)

it('shows the AI analysis block only in the detail view', () => {
  saveLayout({ items: [{ type: 'weekDots', size: 's', analysis: ANALYSIS }], composedAt: '2026-11-03T00:00:00.000Z', hidden: [], pinned: [] })
  open('weekDots:')
  expect(screen.getByText(ANALYSIS)).toBeInTheDocument()
  expect(screen.getByText('AI')).toBeInTheDocument()
})

it('hides the analysis block when there is no AI text (default layout card)', () => {
  open('numberGroup:')
  expect(screen.queryByText('AI')).not.toBeInTheDocument()
})
