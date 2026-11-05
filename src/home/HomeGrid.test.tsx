import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Exercise, Session } from '../types'
import { defaultLayout, type BlueprintItem, type HomeLayout } from './blueprint'
import { AIHomeSection } from './HomeGrid'
import { saveLayout, loadLayout } from './layoutStore'
import type { HomeData } from './widgets'

const m = vi.hoisted(() => ({ compose: vi.fn(), layout: null as unknown }))
vi.mock('../agent/service', () => ({ AgentService: class { composeHome = m.compose; dispose() {} } }))
vi.mock('../agent/facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-04', facts: [], catalog: [], routines: [], sessions: [], consultation: [] }) }))

const EX: Exercise[] = [{ id: 1, name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, { id: 2, name: '스쿼트', muscle: '하체', equipment: 'freeweight', incrementKg: 5 }] // i18n-ok: 테스트 데이터
const NOW = new Date(2026, 10, 4, 9)
function sessions(): Session[] {
  const out: Session[] = []
  for (let w = 0; w < 10; w++) for (const [day, id] of [[0, 1], [2, 2]] as const) {
    const d = new Date(2026, 10, 2 - w * 7 + day, 19)
    if (d > NOW) continue
    out.push({ id: out.length + 1, routineId: 1, date: d.toISOString(), note: '', entries: [{ exerciseId: id, targetWeight: 60, targetReps: 8, targetSets: 2, sets: [{ status: 'done', weight: 60 + (10 - w) * 2.5, reps: 8 }, { status: 'done', weight: 60, reps: 8 }] }] })
  }
  return out
}
const data: HomeData = { sessions: sessions(), exercises: EX, body: [], now: NOW, exName: (id) => EX.find((e) => e.id === id)!.name, routineName: () => 'Routine A' }
const ANALYSIS = '벤치프레스가 꾸준히 올라가고 있어요' // i18n-ok: 테스트 데이터
const LAYOUT: HomeLayout = {
  items: [{ type: 'numberGroup', size: 'l' }, { type: 'lineEx', size: 'm', exerciseId: 1, analysis: ANALYSIS }, { type: 'partSets', size: 'm' }, { type: 'tableRecent', size: 'm' }],
  composedAt: new Date(2026, 10, 3).toISOString(), hidden: [], pinned: [],
}
function mount() {
  return render(<MemoryRouter><Routes><Route path="/" element={<AIHomeSection data={data} />} /><Route path="/home/card/:key" element={<p>detail</p>} /></Routes></MemoryRouter>)
}
beforeEach(() => { localStorage.clear(); m.compose.mockReset() })
afterEach(cleanup)

it('revisiting a seen layout replays presentation without recomposition or a false fresh stamp', () => {
  saveLayout(LAYOUT)
  const first = mount(); first.unmount()
  mount()
  expect(document.querySelector('.hw-grid.hw-animate')).not.toBeNull()
  expect(document.querySelector('.hw-stamp.new')).toBeNull()
  expect(loadLayout()).toEqual(LAYOUT)
  expect(m.compose).not.toHaveBeenCalled()
})

it('renders AI layout cards without AI prose on the card face', () => {
  saveLayout(LAYOUT); mount()
  expect(screen.getAllByRole('button', { name: /hw.menu.aria|카드 메뉴|Card menu/ })).toHaveLength(4)
  expect(screen.queryByText(ANALYSIS)).not.toBeInTheDocument()
  expect(m.compose).not.toHaveBeenCalled() // 7일이 안 지났다
})

it('hide moves a card to the hidden row and restore brings it back to its place', async () => {
  saveLayout(LAYOUT); mount()
  const card = () => document.querySelector('[data-key="partSets:"]')
  fireEvent.click(within(card() as HTMLElement).getByRole('button', { name: /카드 메뉴|Card menu/ }))
  fireEvent.click(screen.getByRole('button', { name: /숨기기|Hide/ }))
  await waitFor(() => expect(card()).toBeNull())
  expect(loadLayout()?.hidden).toEqual(['partSets:'])
  expect(m.compose).not.toHaveBeenCalled() // 규칙 전 배치라도 숨기기 한 번에 홈 전체를 다시 짜지 않는다(회귀: 리뷰 2026-11-05)
  fireEvent.click(screen.getByRole('button', { name: /숨긴 카드|Hidden cards/ }))
  fireEvent.click(screen.getByRole('button', { name: /다시 보이기|Show again/ }))
  await waitFor(() => expect(card()).not.toBeNull())
  const keys = [...document.querySelectorAll('[data-key]')].map((e) => e.getAttribute('data-key'))
  expect(keys.indexOf('partSets:')).toBe(2) // 숨기기 전 자리
})

it('pin marks the card and survives a recomposition', async () => {
  saveLayout(LAYOUT); mount()
  fireEvent.click(within(document.querySelector('[data-key="lineEx:1"]') as HTMLElement).getByRole('button', { name: /카드 메뉴|Card menu/ }))
  fireEvent.click(screen.getByRole('button', { name: /이 자리에 고정|Pin here/ }))
  await waitFor(() => expect(within(document.querySelector('[data-key="lineEx:1"]') as HTMLElement).getByLabelText(/고정됨|Pinned/)).toBeInTheDocument())
  expect(loadLayout()?.pinned).toEqual(['lineEx:1'])
})

it('opening a card navigates to its detail screen', async () => {
  saveLayout(LAYOUT); mount()
  fireEvent.click(document.querySelector('[data-key="lineEx:1"]') as HTMLElement)
  expect(await screen.findByText('detail')).toBeInTheDocument()
})

it('falls back to the default layout when fewer than three cards can be drawn', () => {
  saveLayout({ ...LAYOUT, items: [{ type: 'tablePR', size: 'm' }, { type: 'bodyTrend', size: 's' }, { type: 'partSets', size: 'm' }] }); mount()
  expect(document.querySelector('[data-key="numberGroup:"]')).not.toBeNull()
  expect(document.querySelector('[data-key="tablePR:"]')).toBeNull()
})

it('composes the first time and keeps the default layout when AI fails', async () => {
  m.compose.mockRejectedValue(new Error('TIMEOUT')); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  expect(document.querySelector('[data-key="numberGroup:"]')).not.toBeNull()
  expect(document.querySelector('[data-key="tableRecent:"]')).not.toBeNull()
  expect(loadLayout()).toBeNull()
})

it('saves a successful composition', async () => {
  m.compose.mockResolvedValue([{ type: 'weeklyVolume', size: 'm' }, { type: 'partSets', size: 'm' }, { type: 'weekDots', size: 'm' }]); mount()
  await waitFor(() => expect(loadLayout()?.items.map((i) => i.type)).toEqual(['weeklyVolume', 'partSets', 'weekDots']))
  await waitFor(() => expect(document.querySelector('[data-key="weeklyVolume:"]')).not.toBeNull())
})

// 요청(2026-11-05): AI 홈은 기본 카드 말고 새 카드를 보여야 한다 — 그릴 수 있는 위젯·고정·숨김을 함께 넘긴다
it('composes with the new-card rule: drawable widgets, pinned and hidden cards', async () => {
  saveLayout({ ...LAYOUT, composedAt: new Date(2026, 9, 1).toISOString(), pinned: ['lineEx:1'], hidden: ['partSets:'] })
  m.compose.mockResolvedValue([{ type: 'weeklyVolume', size: 'm' }, { type: 'bodyMap', size: 'm' }, { type: 'numberGroup', size: 'l' }]); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  const rule = m.compose.mock.calls[0][2]
  expect(rule).toMatchObject({ pinned: ['lineEx:1'], hidden: ['partSets:'] })
  const types = rule.drawable.map((w: { type: string }) => w.type)
  expect(types).toEqual(expect.arrayContaining(['numberGroup', 'weeklyVolume', 'bodyMap', 'flow']))
  expect(types).not.toContain('bodyTrend') // 체중 기록이 없으면 못 그린다
  expect(rule.drawable.find((w: { type: string }) => w.type === 'lineEx').exerciseIds).toEqual(expect.arrayContaining([1, 2]))
  expect(rule.canDraw({ type: 'bodyTrend', size: 'm' })).toBe(false)
  expect(rule.canDraw({ type: 'weeklyVolume', size: 'm' })).toBe(true)
})

it('waits for the records before composing', async () => {
  const view = render(<MemoryRouter><AIHomeSection data={{ ...data, sessions: [], loaded: false }} /></MemoryRouter>)
  await new Promise((r) => setTimeout(r, 20))
  expect(m.compose).not.toHaveBeenCalled()
  view.rerender(<MemoryRouter><AIHomeSection data={{ ...data, loaded: true }} /></MemoryRouter>)
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
})

it('re-composes once, without waiting a week, when an older layout shows only basic cards', async () => {
  saveLayout({ ...LAYOUT, items: [{ type: 'numberGroup', size: 'l' }, { type: 'tableRecent', size: 'l' }, { type: 'weekDots', size: 'm' }] })
  m.compose.mockResolvedValue([{ type: 'numberGroup', size: 'l' }, { type: 'weeklyVolume', size: 'm' }, { type: 'bodyMap', size: 'm' }]); mount()
  await waitFor(() => expect(loadLayout()?.items.map((i) => i.type)).toEqual(['numberGroup', 'weeklyVolume', 'bodyMap']))
  expect(m.compose).toHaveBeenCalledTimes(1)
  cleanup(); m.compose.mockClear(); mount() // 새 규칙으로 짠 배치는 다시 주 1회
  await new Promise((r) => setTimeout(r, 20))
  expect(m.compose).not.toHaveBeenCalled()
})

// 회귀(리뷰 2026-11-05): 짜는 중에 홈을 다시 열어도(카드 상세·다른 탭에서 돌아옴) 같은 요청을 또 보내지 않는다
it('composes once across remounts while a composition is running, and every mount shows it', async () => {
  let answer!: (items: BlueprintItem[]) => void
  m.compose.mockImplementation(() => new Promise((r) => { answer = r })); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  cleanup(); mount()
  await new Promise((r) => setTimeout(r, 20))
  expect(m.compose).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/홈을 구성하는 중|Arranging your home/)).toBeInTheDocument()
  answer([{ type: 'weeklyVolume', size: 'm' }, { type: 'partSets', size: 'm' }, { type: 'bodyMap', size: 'm' }])
  await waitFor(() => expect(loadLayout()?.items.map((i) => i.type)).toEqual(['weeklyVolume', 'partSets', 'bodyMap']))
  await waitFor(() => expect(screen.queryByText(/홈을 구성하는 중|Arranging your home/)).toBeNull())
  expect(m.compose).toHaveBeenCalledTimes(1)
})

it('a remount that joined a running composition does not start its own after it fails (e.g. on hide)', async () => {
  saveLayout({ ...LAYOUT, composedAt: new Date(2026, 9, 1).toISOString() }) // 주 1회 재구성 차례
  let fail!: (e: Error) => void
  m.compose.mockImplementation(() => new Promise((_, r) => { fail = r })); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  cleanup(); mount()
  fail(new Error('TIMEOUT'))
  await waitFor(() => expect(screen.queryByText(/홈을 구성하는 중|Arranging your home/)).toBeNull())
  fireEvent.click(within(document.querySelector('[data-key="partSets:"]') as HTMLElement).getByRole('button', { name: /카드 메뉴|Card menu/ }))
  fireEvent.click(screen.getByRole('button', { name: /숨기기|Hide/ }))
  await waitFor(() => expect(loadLayout()?.hidden).toEqual(['partSets:']))
  await new Promise((r) => setTimeout(r, 20))
  expect(m.compose).toHaveBeenCalledTimes(1)
})

// 회귀(리뷰 2026-11-05): 짜는 동안 설정에서 처음으로 돌리면, 늦게 온 AI 응답이 그 배치를 덮으면 안 된다
it('a composition that finishes after a reset in settings does not overwrite it; hides made meanwhile still merge', async () => {
  let answer!: (items: BlueprintItem[]) => void
  const next: BlueprintItem[] = [{ type: 'weeklyVolume', size: 'm' }, { type: 'partSets', size: 'm' }, { type: 'bodyMap', size: 'm' }, { type: 'numberGroup', size: 'l' }]
  m.compose.mockImplementation(() => new Promise((r) => { answer = r })); mount()
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  const reset = defaultLayout(new Date(2026, 10, 4, 9, 30)); saveLayout(reset)
  answer(next); await new Promise((r) => setTimeout(r, 20))
  expect(loadLayout()).toEqual(reset)

  cleanup(); m.compose.mockClear(); localStorage.clear()
  saveLayout({ ...LAYOUT, composedAt: new Date(2026, 9, 1).toISOString() }); mount() // 주 1회 재구성 차례
  await waitFor(() => expect(m.compose).toHaveBeenCalledTimes(1))
  fireEvent.click(within(document.querySelector('[data-key="partSets:"]') as HTMLElement).getByRole('button', { name: /카드 메뉴|Card menu/ }))
  fireEvent.click(screen.getByRole('button', { name: /숨기기|Hide/ }))
  await waitFor(() => expect(loadLayout()?.hidden).toEqual(['partSets:']))
  answer(next)
  await waitFor(() => expect(loadLayout()?.items.map((i) => i.type)).toEqual(['weeklyVolume', 'bodyMap', 'numberGroup']))
})

it('keeps the default cards after a reset in settings instead of re-composing right away', async () => {
  saveLayout(defaultLayout(new Date(2026, 10, 4, 8))); mount()
  await new Promise((r) => setTimeout(r, 20))
  expect(m.compose).not.toHaveBeenCalled()
  expect(document.querySelector('[data-key="numberGroup:"]')).not.toBeNull()
})
