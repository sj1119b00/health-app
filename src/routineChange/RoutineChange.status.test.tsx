import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import RoutineChange from './RoutineChange'

// 회귀(통합 QA 2026-11-04): AI를 못 쓰는 환경에서 "AI 연결하기"가 AI 항목 없는 설정으로 보내던 막다른 길
const m = vi.hoisted(() => ({ status: 'unsupported' as string }))
vi.mock('../home/useAIReady', () => ({ useAIReady: () => m.status === 'ready', useAIStatus: () => m.status }))
afterEach(cleanup)
const mount = () => render(<MemoryRouter initialEntries={['/ai-routines']}><Routes><Route path="/ai-routines" element={<RoutineChange />} /></Routes></MemoryRouter>)

it('unsupported (web): no connect link, only a way back to routines', () => {
  m.status = 'unsupported'; mount()
  expect(screen.queryByRole('link', { name: /AI 연결하기|Connect AI/ })).not.toBeInTheDocument()
  expect(screen.getByText(/안드로이드·iOS|Android\/iOS/)).toBeInTheDocument()
})
it('checking: shows a skeleton, not the connect prompt (no flash)', () => {
  m.status = 'checking'; mount()
  expect(screen.queryByRole('link', { name: /AI 연결하기|Connect AI/ })).not.toBeInTheDocument()
  expect(screen.queryByText(/AI 연결과 데이터 전송 동의|Connect AI and consent/)).not.toBeInTheDocument()
})
it('off (app, not linked): connect link targets the AI section of settings', () => {
  m.status = 'off'; mount()
  expect(screen.getByRole('link', { name: /AI 연결하기|Connect AI/ })).toHaveAttribute('href', '/settings')
})
