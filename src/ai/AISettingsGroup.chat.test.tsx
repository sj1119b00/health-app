// 나 › AI 묶음의 AI 상담 기록 줄(스펙 9.3): AI를 꺼도 기억·지난 상담을 보고 지울 수 있다. 모두 지우기는 확인창.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import AISettingsGroup from './AISettingsGroup'
import type { Provider } from './controller'

const m = vi.hoisted(() => ({ confirm: vi.fn(), alert: vi.fn() }))
vi.mock('../lib/dialog', () => ({ appConfirm: m.confirm, appAlert: m.alert }))
const provider = { getChatGPTConnection: vi.fn(async () => ({ supported: true, connected: false, planEnabled: false })), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(), listChatGPTModels: vi.fn(async () => []), requestChatGPT: vi.fn() } as unknown as Provider

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open(); m.confirm.mockReset() })
afterEach(cleanup)
const mount = () => render(
  <MemoryRouter initialEntries={['/settings']}>
    <Routes>
      <Route path="/settings" element={<AISettingsGroup provider={provider} />} />
      <Route path="/ai-chat/memory" element={<p>memory-screen</p>} />
    </Routes>
  </MemoryRouter>,
)

it('shows the AI chat record rows even while AI is off, and opens the memory screen', async () => {
  mount()
  fireEvent.click(await screen.findByText(/^(AI가 기억하는 것|What AI remembers)$/))
  expect(await screen.findByText('memory-screen')).toBeInTheDocument()
})

it('"delete all AI records" asks first and keeps workout data', async () => {
  await db.aiChats.add({ uid: 'c1', startedAt: '2026-11-08T10:00:00.000Z', lang: 'ko', title: 't', lines: ['l'], turns: 1, applied: [], trackers: [], declined: 0, status: 'complete' })
  await db.aiMemory.add({ uid: 'm1', kind: 'goal', text: 'x', createdAt: '', updatedAt: '', sourceChatUid: 'c1' })
  await db.routines.add({ name: 'A', order: 0, exercises: [] })
  m.confirm.mockResolvedValueOnce(false)
  mount()
  fireEvent.click(await screen.findByText(/^(AI 기록 모두 지우기|Delete all AI records)$/))
  await waitFor(() => expect(m.confirm).toHaveBeenCalledTimes(1))
  expect(m.confirm.mock.calls[0][1]).toMatchObject({ danger: true })
  expect(await db.aiChats.count()).toBe(1)
  m.confirm.mockResolvedValueOnce(true)
  fireEvent.click(screen.getByText(/^(AI 기록 모두 지우기|Delete all AI records)$/))
  await waitFor(async () => expect(await db.aiChats.count()).toBe(0))
  expect(await db.aiMemory.count()).toBe(0)
  expect(await db.routines.count()).toBe(1)
})
