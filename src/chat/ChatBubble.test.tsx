import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ChatBubble } from './ChatBubble'

const st = vi.hoisted(() => ({ status: 'ready' }))
vi.mock('../home/useAIReady', () => ({ useAIStatus: () => st.status }))

beforeEach(() => { cleanup(); localStorage.clear(); st.status = 'ready' })
afterEach(cleanup)
const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <ChatBubble />
    <Routes><Route path="/ai-chat" element={<p>chat-screen</p>} /><Route path="*" element={<p>other</p>} /></Routes>
  </MemoryRouter>,
)

it('floats on every screen (workout too) and opens the chat', () => {
  at('/workout')
  fireEvent.click(screen.getByRole('button', { name: 'AI 채팅 열기' }))
  expect(screen.getByText('chat-screen')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'AI 채팅 열기' })).toBeNull() // 채팅 화면에선 숨는다
})

it('is hidden without AI', () => {
  st.status = 'needLink'
  at('/')
  expect(screen.queryByRole('button', { name: 'AI 채팅 열기' })).toBeNull()
})

it('dragging moves it to the nearest side instead of opening the chat', () => {
  at('/')
  const b = screen.getByRole('button', { name: 'AI 채팅 열기' })
  fireEvent.pointerDown(b, { clientX: 400, clientY: 500, pointerId: 1 })
  fireEvent.pointerMove(b, { clientX: 60, clientY: 300, pointerId: 1 })
  fireEvent.pointerUp(b, { clientX: 60, clientY: 300, pointerId: 1 })
  fireEvent.click(b)
  expect(screen.getByText('other')).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('gritset.chatBubble.pos.v1')!).side).toBe('l')
})
