import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HomeChatRow } from './HomeChatRow'

const mount = (ai: boolean) => render(<MemoryRouter><Routes><Route path="/" element={<HomeChatRow ai={ai} />} /><Route path="/ai-chat" element={<p>chat-screen</p>} /></Routes></MemoryRouter>)

afterEach(cleanup)

it('is not there at all unless AI is ready (no empty gap)', () => {
  const { container } = mount(false)
  expect(container).toBeEmptyDOMElement()
})

it('explains what the AI chat does and opens a new chat', async () => {
  mount(true)
  expect(screen.getByText(/루틴·기록 메뉴도 만들어요|build routines and trackers/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /AI 상담 열기|Open AI chat/ }))
  expect(await screen.findByText('chat-screen')).toBeInTheDocument()
})
