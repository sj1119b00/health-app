import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import type { Session } from '../types'
import { AITip } from './AITip'
import { saveTip, tipKey } from './homeTip'
import { loadAIError } from '../ai/lastError'
import { getLang } from '../i18n'
import type { HomeData } from './widgets'

const m = vi.hoisted(() => ({ tip: vi.fn(), dispose: vi.fn() }))
vi.mock('../agent/service', () => ({ AgentService: class { homeTip = m.tip; dispose = m.dispose } }))
vi.mock('../agent/facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-05', facts: [], catalog: [], routines: [], sessions: [], consultation: [] }) }))

const NOW = new Date(2026, 10, 5, 9)
const S: Session[] = [{ id: 1, routineId: 1, date: new Date(2026, 10, 4, 19).toISOString(), note: '', entries: [] }]
const data = (sessions = S, loaded = true): HomeData => ({ sessions, exercises: [], body: [], now: NOW, loaded, exName: () => 'x', routineName: () => 'r' })
const LINE = 'Bench volume keeps climbing. Legs are up next.'

beforeEach(() => { localStorage.clear(); m.tip.mockReset(); m.dispose.mockReset() })
afterEach(cleanup)

it('renders nothing and never asks AI when AI is not usable', () => {
  saveTip(tipKey('2026-11-05', S[0].date, getLang()), LINE)
  const { container } = render(<AITip data={data()} ai={false} />)
  expect(container).toBeEmptyDOMElement()
  expect(m.tip).not.toHaveBeenCalled()
})

it('waits for records to load before asking', () => {
  const { container } = render(<AITip data={data([], false)} ai />)
  expect(container).toBeEmptyDOMElement()
  expect(m.tip).not.toHaveBeenCalled()
})

it('shows only an honest status while waiting, then the AI line, and caches it for the day', async () => {
  let resolve!: (v: string) => void
  m.tip.mockImplementation(() => new Promise<string>((r) => { resolve = r }))
  const { unmount } = render(<AITip data={data()} ai />)
  expect(screen.getByRole('status')).toHaveTextContent(/기록을 살펴보는 중|Reading your records/)
  await waitFor(() => expect(m.tip).toHaveBeenCalledTimes(1))
  await act(async () => resolve(LINE))
  expect(await screen.findByText(LINE)).toBeInTheDocument()
  expect(screen.queryByRole('status')).toBeNull()
  unmount()
  render(<AITip data={data()} ai />) // 같은 날·같은 기록 = 다시 묻지 않는다
  expect(screen.getByText(LINE)).toBeInTheDocument()
  expect(m.tip).toHaveBeenCalledTimes(1)
})

it('asks again after a new workout is logged and hides the stale line meanwhile', async () => {
  saveTip(tipKey('2026-11-05', S[0].date, getLang()), LINE)
  m.tip.mockImplementation(() => new Promise(() => {}))
  const later: Session[] = [...S, { ...S[0], id: 2, date: new Date(2026, 10, 5, 8).toISOString() }]
  render(<AITip data={data(later)} ai />)
  expect(screen.queryByText(LINE)).toBeNull()
  await waitFor(() => expect(m.tip).toHaveBeenCalledTimes(1))
})

it('hides the section when the AI call fails and records the cause for settings', async () => {
  m.tip.mockRejectedValue(new Error('INVALID_RESPONSE'))
  const d = data([{ ...S[0], date: new Date(2026, 10, 3).toISOString() }])
  const { container, unmount } = render(<AITip data={d} ai />)
  await waitFor(() => expect(container).toBeEmptyDOMElement())
  expect(loadAIError()).toMatchObject({ where: 'tip', code: 'INVALID_RESPONSE' })
  unmount()
  const again = render(<AITip data={d} ai />) // 홈을 다시 열어도 같은 기록이면 다시 부르지 않는다
  expect(again.container).toBeEmptyDOMElement()
  expect(m.tip).toHaveBeenCalledTimes(1)
})

it('does not ask again when Home is left and reopened while the line is still coming', async () => {
  let resolve!: (v: string) => void
  m.tip.mockImplementation(() => new Promise<string>((r) => { resolve = r }))
  const d = data([{ ...S[0], date: new Date(2026, 10, 2).toISOString() }])
  const first = render(<AITip data={d} ai />)
  await waitFor(() => expect(m.tip).toHaveBeenCalledTimes(1))
  first.unmount() // 다른 탭으로 갔다가
  render(<AITip data={d} ai />) // 다시 홈
  await act(async () => resolve(LINE))
  expect(await screen.findByText(LINE)).toBeInTheDocument()
  expect(m.tip).toHaveBeenCalledTimes(1)
})
