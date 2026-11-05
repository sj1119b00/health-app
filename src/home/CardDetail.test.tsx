import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import CardDetail from './CardDetail'
import { loadLayout, saveLayout } from './layoutStore'
import { emptyLayout } from './blueprint'

vi.mock('./useHomeData', () => ({ useHomeData: () => ({ sessions: [], exercises: [], body: [], now: new Date(2026, 10, 4), exName: () => 'x', routineName: () => 'r' }) }))
const ANALYSIS = '이번 주는 쉬는 날이 길었어요' // i18n-ok: 테스트 데이터
beforeEach(() => localStorage.clear())
afterEach(cleanup)
const open = (key: string) => render(<MemoryRouter initialEntries={[`/home/card/${encodeURIComponent(key)}`]}><Routes><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)

it('shows the AI analysis block only in the detail view', () => {
  saveLayout({ ...emptyLayout(), fills: { weekDots: { analysis: ANALYSIS } }, composedAt: '2026-11-03T00:00:00.000Z' })
  open('weekDots')
  expect(screen.getByText(ANALYSIS)).toBeInTheDocument()
  expect(screen.getByText(/^(AI 분석|AI analysis)$/)).toBeInTheDocument()
})

it('hides the analysis block when there is no AI text (default order card)', () => {
  open('numberGroup')
  expect(screen.queryByText(/^(AI 분석|AI analysis)$/)).not.toBeInTheDocument()
})

const fromHome = (key: string) => render(<MemoryRouter initialEntries={['/', { pathname: `/home/card/${encodeURIComponent(key)}`, state: { editable: true } }]} initialIndex={1}><Routes><Route path="/" element={<p>home</p>} /><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)
const LAYOUT = { ...emptyLayout(), composedAt: '2026-11-03T00:00:00.000Z' }

it('pins and unpins the card from the detail screen (home card)', () => {
  saveLayout(LAYOUT); fromHome('weekDots')
  fireEvent.click(screen.getAllByRole('button', { name: /^(이 자리에 고정|Pin here)$/ })[0])
  expect(loadLayout()?.pinned).toEqual(['weekDots'])
  expect(screen.getAllByRole('button', { name: /^(고정 풀기|Unpin)$/ }).length).toBeGreaterThan(0)
  fireEvent.click(screen.getAllByRole('button', { name: /^(고정 풀기|Unpin)$/ })[0])
  expect(loadLayout()?.pinned).toEqual([])
})

it('"hide from home" hides the card, drops its pin and goes back home', () => {
  saveLayout({ ...LAYOUT, pinned: ['weekDots'] }); fromHome('weekDots')
  fireEvent.click(screen.getByRole('button', { name: /홈에서 숨기기|Hide from home/ }))
  expect(loadLayout()?.hidden).toEqual(['weekDots'])
  expect(loadLayout()?.pinned).toEqual([])
  expect(screen.getByText('home')).toBeInTheDocument()
})

// 홈은 AI가 없어도 25종 — 숨기기는 AI 여부와 무관. 아직 저장된 배치가 없으면 기본 순서로 새로 만든다.
it('hiding works before any layout exists (no AI): a default layout is created with the card hidden', () => {
  fromHome('tablePR')
  fireEvent.click(screen.getByRole('button', { name: /홈에서 숨기기|Hide from home/ }))
  expect(loadLayout()).toMatchObject({ hidden: ['tablePR'], composedAt: null })
  expect(loadLayout()?.order).toHaveLength(25)
})

it('old "type:exerciseId" links still open the card', () => {
  saveLayout({ ...LAYOUT, fills: { weekDots: { analysis: ANALYSIS } } })
  open('weekDots:')
  expect(screen.getByText(ANALYSIS)).toBeInTheDocument()
})

it('cards opened outside the home have no pin or hide controls', () => {
  open('numberGroup')
  expect(screen.queryByRole('button', { name: /홈에서 숨기기|Hide from home/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /이 자리에 고정|Pin here/ })).not.toBeInTheDocument()
})
