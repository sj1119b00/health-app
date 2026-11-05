import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Exercise, Session } from '../types'
import { DEFAULT_ORDER, emptyLayout, type HomeLayout } from './blueprint'
import { AIHomeSection } from './HomeGrid'
import { saveLayout, loadLayout } from './layoutStore'
import type { HomeData } from './widgets'

const m = vi.hoisted(() => ({ compose: vi.fn() }))
vi.mock('../agent/service', () => ({ AgentService: class { composeHome = m.compose; dispose() {} } }))
vi.mock('../agent/facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-04', facts: [], catalog: [], routines: [], sessions: [], consultation: [] }) }))

const EX: Exercise[] = [{ id: 1, name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, { id: 2, name: '스쿼트', muscle: '하체', equipment: 'freeweight', incrementKg: 5 }] // i18n-ok: 테스트 데이터
const NOW = new Date(2026, 10, 4, 9)
function sessions(): Session[] {
  const out: Session[] = []
  for (let w = 0; w < 10; w++) for (const [day, id] of [[0, 1], [2, 2]] as const) {
    const d = new Date(2026, 10, 2 - w * 7 + day, 19)
    if (d > NOW) continue
    out.push({ id: out.length + 1, routineId: id, date: d.toISOString(), note: '', entries: [{ exerciseId: id, targetWeight: 60, targetReps: 8, targetSets: 2, sets: [{ status: 'done', weight: 60 + (10 - w) * 2.5, reps: 8 }, { status: 'done', weight: 60, reps: 8 }] }] })
  }
  return out
}
const data: HomeData = { sessions: sessions(), exercises: EX, body: [], now: NOW, exName: (id) => EX.find((e) => e.id === id)!.name, routineName: (id) => `Routine ${id}` }
const empty: HomeData = { ...data, sessions: [] }
const ANALYSIS = '벤치프레스가 꾸준히 올라가고 있어요' // i18n-ok: 테스트 데이터
const LAYOUT: HomeLayout = { ...emptyLayout(), order: [...DEFAULT_ORDER].reverse(), fills: { lineEx: { exerciseId: 1, analysis: ANALYSIS } }, composedAt: new Date(2026, 10, 3).toISOString() }
const keys = () => [...document.querySelectorAll('.hw-grid > [data-key]')].map((e) => e.getAttribute('data-key'))
function mount(d: HomeData = data, ai = true) {
  return render(<MemoryRouter><Routes><Route path="/" element={<AIHomeSection data={d} ai={ai} />} /><Route path="/home/card/:key" element={<p>detail</p>} /></Routes></MemoryRouter>)
}
beforeEach(() => { localStorage.clear(); m.compose.mockReset() })
afterEach(cleanup)

it('without AI the home shows all 25 cards in the default order and never asks AI', () => {
  mount(data, false)
  expect(keys()).toEqual(DEFAULT_ORDER)
  expect(m.compose).not.toHaveBeenCalled()
})

it('with no records every card still renders, showing an in-card empty state instead of disappearing', () => {
  mount(empty, false)
  expect(keys()).toHaveLength(25)
  expect(document.querySelectorAll('.hw-empty').length).toBeGreaterThan(0)
  expect(within(document.querySelector('[data-key="lineEx"]') as HTMLElement).getByText(/기록이 쌓이면 보여요|Shows up as you log more/)).toBeInTheDocument()
  expect(within(document.querySelector('[data-key="bodyTrend"]') as HTMLElement).getByText(/체중을 기록하면|Log your body weight/)).toBeInTheDocument()
})

it('app defaults fill choices without AI: most frequent drawable exercise and the routine rotation', () => {
  mount(data, false)
  expect(within(document.querySelector('[data-key="lineEx"]') as HTMLElement).getByText(/벤치프레스|스쿼트/)).toBeInTheDocument()
  const flow = document.querySelector('[data-key="flow"]') as HTMLElement
  expect(flow.querySelector('.hw-empty')).toBeNull()
  expect(within(flow).getByRole('img').getAttribute('aria-label')).toMatch(/Routine \d → Routine \d/)
})

it('renders the AI order (all cards) without AI prose on the card face', () => {
  saveLayout(LAYOUT); mount()
  expect(keys()).toEqual([...DEFAULT_ORDER].reverse())
  expect(screen.getAllByRole('button', { name: /자세히 보기|Open/ })).toHaveLength(25)
  expect(screen.queryByText(ANALYSIS)).not.toBeInTheDocument()
  expect(m.compose).not.toHaveBeenCalled() // 7일이 안 지났다
})

it('a hidden card leaves the grid and restoring it from the hidden row brings it back to its place', async () => {
  saveLayout({ ...LAYOUT, hidden: ['partSets'] }); mount()
  const card = () => document.querySelector('[data-key="partSets"]')
  expect(card()).toBeNull()
  expect(keys()).toHaveLength(24)
  fireEvent.click(screen.getByRole('button', { name: /숨긴 카드|Hidden cards/ }))
  fireEvent.click(screen.getByRole('button', { name: /다시 보이기|Show again/ }))
  await waitFor(() => expect(card()).not.toBeNull())
  expect(loadLayout()?.hidden).toEqual([])
  expect(keys()).toEqual(LAYOUT.order) // 숨기기 전 자리
})

it('a pinned card shows the pin mark', () => {
  saveLayout({ ...LAYOUT, pinned: ['lineEx'] }); mount()
  expect(within(document.querySelector('[data-key="lineEx"]') as HTMLElement).getByLabelText(/고정됨|Pinned/)).toBeInTheDocument()
  expect(within(document.querySelector('[data-key="partSets"]') as HTMLElement).queryByLabelText(/고정됨|Pinned/)).toBeNull()
})

it('opening a card navigates to its detail screen', async () => {
  saveLayout(LAYOUT); mount()
  fireEvent.click(document.querySelector('[data-key="lineEx"]') as HTMLElement)
  expect(await screen.findByText('detail')).toBeInTheDocument()
})

it('an old (v1) saved layout still renders all cards and keeps its hidden card', () => {
  localStorage.setItem('gritset.homeLayout.v1', JSON.stringify({ items: [{ type: 'tablePR', size: 'm' }, { type: 'bodyTrend', size: 's' }], composedAt: '2026-11-03T00:00:00.000Z', hidden: ['partSets:'], pinned: [] }))
  mount(data, false)
  expect(keys().slice(0, 2)).toEqual(['tablePR', 'bodyTrend'])
  expect(keys()).toHaveLength(24)
  expect(keys()).not.toContain('partSets')
})

it('composes the first time and keeps the default order when AI fails', async () => {
  m.compose.mockRejectedValue(new Error('TIMEOUT')); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  expect(keys()).toEqual(DEFAULT_ORDER)
  expect(loadLayout()).toBeNull()
})

it('sends the app facts with the request: drawable exercises per card, ready cards, pinned and hidden', async () => {
  saveLayout({ ...emptyLayout(), hidden: ['flow'], pinned: ['tablePR'] })
  m.compose.mockRejectedValue(new Error('TIMEOUT')); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  const [, main, input] = m.compose.mock.calls[0]
  expect(main.map((x: { id: number }) => x.id).sort()).toEqual([1, 2])
  expect(input.exercises.lineEx.sort()).toEqual([1, 2])
  expect(input.exercises.beforeAfter).toEqual([]) // 3개월 치 기록이 없다
  expect(input.ready).toContain('numberGroup')
  expect(input.ready).not.toContain('bodyTrend')
  expect(input).toMatchObject({ hidden: ['flow'], pinned: ['tablePR'] })
})

it('saves a successful composition and shows the new order', async () => {
  const order = [...DEFAULT_ORDER].reverse()
  m.compose.mockResolvedValue({ order, fills: { lineEx: { exerciseId: 2 } } }); mount()
  await waitFor(() => expect(loadLayout()?.order).toEqual(order))
  await waitFor(() => expect(keys()).toEqual(order))
  expect(within(document.querySelector('[data-key="lineEx"]') as HTMLElement).getByText('스쿼트')).toBeInTheDocument() // i18n-ok: 테스트 데이터
})

it('hiding one half card never leaves an empty half slot on the home grid (next half card moves up beside it)', () => {
  saveLayout({ ...emptyLayout(), hidden: ['goalRing'] }); mount(data, false)
  const cells = [...document.querySelectorAll<HTMLElement>('.hw-grid > [data-key]')]
  let col = 0, holes = 0
  for (const c of cells) { if (c.classList.contains('s')) col = (col + 1) % 2; else { if (col) holes++; col = 0 } }
  expect(holes + col).toBe(0)
  expect(keys().slice(0, 3)).toEqual(['numberGroup', 'weekDots', 'bigNumber'])
})
