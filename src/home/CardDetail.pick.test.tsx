import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Exercise, Session } from '../types'
import CardDetail from './CardDetail'
import { loadLayout, saveLayout } from './layoutStore'
import { emptyLayout, homeItems } from './blueprint'

// 카드 상세: 운동 하나를 다루는 카드는 제목(운동 이름)을 눌러 운동을 바꾸고, 흐름 카드는 내 루틴 순서로 바꾸고, 홈 순서를 옮긴다.
const h = vi.hoisted(() => {
  const EX = [{ id: 1, name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, { id: 2, name: '스쿼트', muscle: '하체', equipment: 'freeweight', incrementKg: 5 }] // i18n-ok: 테스트 데이터
  const now = new Date(2026, 10, 4, 9)
  const sessions = []
  for (let w = 0; w < 10; w++) for (const [day, id] of [[0, 1], [2, 2]]) {
    const d = new Date(2026, 10, 2 - w * 7 + day, 19)
    if (d > now) continue
    sessions.push({ id: sessions.length + 1, routineId: id, date: d.toISOString(), note: '', entries: [{ exerciseId: id, targetWeight: 60, targetReps: 8, targetSets: 1, sets: [{ status: 'done', weight: 60 + (10 - w) * 2.5, reps: 8 }] }] })
  }
  return { EX, now, sessions }
})
vi.mock('./useHomeData', () => ({ useHomeData: () => ({ loaded: true, sessions: h.sessions as Session[], exercises: h.EX as Exercise[], body: [], now: h.now, exName: (id: number) => h.EX.find((e) => e.id === id)?.name ?? '?', routineName: (id: number) => `Routine ${id}` }) }))

const ANALYSIS = '벤치프레스가 꾸준히 올라가요' // i18n-ok: 테스트 데이터
beforeEach(() => localStorage.clear())
afterEach(cleanup)
const fromHome = (key: string) => render(<MemoryRouter initialEntries={['/', { pathname: `/home/card/${key}`, state: { editable: true } }]} initialIndex={1}><Routes><Route path="/" element={<p>home</p>} /><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)
const outside = (key: string) => render(<MemoryRouter initialEntries={[`/home/card/${key}`]}><Routes><Route path="/home/card/:key" element={<CardDetail />} /></Routes></MemoryRouter>)
const titleBtn = () => screen.getByRole('button', { name: /눌러서 바꾸기|tap to change/ })

it('tapping the exercise name lets the user pick another exercise; the pick is saved and the AI text about the old one goes away', async () => {
  saveLayout({ ...emptyLayout(), fills: { lineEx: { exerciseId: 1, analysis: ANALYSIS } }, composedAt: '2026-11-03T00:00:00.000Z' })
  fromHome('lineEx')
  expect(titleBtn()).toHaveTextContent('벤치프레스')
  expect(screen.getByText(ANALYSIS)).toBeInTheDocument()
  fireEvent.click(titleBtn())
  fireEvent.click(screen.getByRole('button', { name: '스쿼트' }))
  expect(loadLayout()?.user).toEqual({ lineEx: { exerciseId: 2 } })
  await waitFor(() => expect(titleBtn()).toHaveTextContent('스쿼트'))
  expect(screen.queryByText(ANALYSIS)).not.toBeInTheDocument()
  expect(homeItems(loadLayout()).find((i) => i.type === 'lineEx')?.exerciseId).toBe(2) // 홈 카드 겉면에도
})

it('"pick automatically" gives the choice back to AI', async () => {
  saveLayout({ ...emptyLayout(), fills: { lineEx: { exerciseId: 1, analysis: ANALYSIS } }, user: { lineEx: { exerciseId: 2 } } })
  fromHome('lineEx')
  expect(titleBtn()).toHaveTextContent('스쿼트')
  fireEvent.click(titleBtn())
  expect(screen.getByRole('button', { name: '스쿼트' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: /자동으로 고르기|Pick automatically/ }))
  expect(loadLayout()?.user).toBeUndefined()
  await waitFor(() => expect(titleBtn()).toHaveTextContent('벤치프레스'))
  expect(screen.getByText(ANALYSIS)).toBeInTheDocument()
})

it('the flow card can switch from the AI flow to my routine rotation', () => {
  saveLayout({ ...emptyLayout(), fills: { flow: { flow: { nodes: ['상체', '하체'], cycle: false } } } }) // i18n-ok: 테스트 데이터
  fromHome('flow')
  fireEvent.click(titleBtn())
  fireEvent.click(screen.getByRole('button', { name: /^(내 루틴 순서|My routine rotation)$/ }))
  expect(loadLayout()?.user).toEqual({ flow: { flow: 'routine' } })
})

it('cards that show no single choice have a plain title, and cards opened outside Home cannot be changed', () => {
  fromHome('numberGroup')
  expect(screen.queryByRole('button', { name: /눌러서 바꾸기|tap to change/ })).toBeNull()
  cleanup()
  outside('lineEx')
  expect(screen.queryByRole('button', { name: /눌러서 바꾸기|tap to change/ })).toBeNull()
  expect(screen.queryByRole('button', { name: /앞으로 옮기기|Move up/ })).toBeNull()
})

it('move up/down changes the card position on Home and pins it so AI keeps it there', () => {
  fromHome('lineEx')
  const at = homeItems(null).findIndex((i) => i.type === 'lineEx')
  expect(screen.getByText(new RegExp(`홈에서 ${at + 1}번째|Card ${at + 1} on Home`))).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /앞으로 옮기기|Move up/ }))
  expect(homeItems(loadLayout()).findIndex((i) => i.type === 'lineEx')).toBe(at - 1)
  expect(loadLayout()?.pinned).toEqual(['lineEx'])
  expect(screen.getByText(new RegExp(`홈에서 ${at}번째|Card ${at} on Home`))).toBeInTheDocument()
})

it('the first card cannot move further up', () => {
  fromHome(homeItems(null)[0].type)
  expect(screen.getByRole('button', { name: /앞으로 옮기기|Move up/ })).toBeDisabled()
})
