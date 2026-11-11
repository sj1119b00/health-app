import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HomeChatRow } from './HomeChatRow'
import { markChatHintSeen } from './flags'
import type { HomeData } from '../home/widgets'

const m = vi.hoisted(() => ({ tip: vi.fn() }))
vi.mock('../agent/service', () => ({ AgentService: class { homeTip = m.tip; dispose() {} } }))
vi.mock('../agent/facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-08', facts: [], catalog: [], routines: [], sessions: [], consultation: [] }) }))
const data: HomeData = { sessions: [{ id: 1, routineId: 1, date: '2026-11-07T19:00:00.000Z', note: '', entries: [] }], exercises: [], body: [], now: new Date(2026, 10, 8, 9), loaded: true, exName: () => 'x', routineName: () => 'r' }
const mount = (ai: boolean) => render(<MemoryRouter><Routes><Route path="/" element={<HomeChatRow data={data} ai={ai} />} /><Route path="/ai-chat" element={<p>chat-screen</p>} /></Routes></MemoryRouter>)

beforeEach(() => { localStorage.clear(); m.tip.mockReset() })
afterEach(cleanup)

it('is not there at all unless AI is ready (no empty gap)', () => {
  const { container } = mount(false)
  expect(container).toBeEmptyDOMElement()
  expect(m.tip).not.toHaveBeenCalled()
})

it('puts the ask button next to the one-line insight and opens a new chat', async () => {
  m.tip.mockResolvedValue('Bench is steady lately.')
  mount(true)
  expect(await screen.findByText('Bench is steady lately.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /AI 상담 열기|Open AI chat/ }))
  expect(await screen.findByText('chat-screen')).toBeInTheDocument()
})

it('keeps the button in the same place when the insight fails and hides', async () => {
  m.tip.mockRejectedValue(new Error('TIMEOUT'))
  mount(true)
  await waitFor(() => expect(m.tip).toHaveBeenCalled())
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: /AI 상담 열기|Open AI chat/ })).toBeInTheDocument()
})

it('shows the first-time hint until the chat has been opened once', () => {
  m.tip.mockReturnValue(new Promise(() => {}))
  const first = mount(true)
  expect(screen.getByText(/기록을 보고 그래프로 설명해 줘요|Explains your records with charts/)).toBeInTheDocument()
  first.unmount()
  markChatHintSeen()
  mount(true)
  expect(screen.queryByText(/기록을 보고 그래프로 설명해 줘요|Explains your records with charts/)).not.toBeInTheDocument()
})
