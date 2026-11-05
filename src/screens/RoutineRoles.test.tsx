import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
const m = vi.hoisted(() => ({ supported: true }))
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: false, autoDaily: false, messages: [] }) }))
vi.mock('../lib/chatgptNative', () => ({
  getChatGPTConnection: async () => ({ supported: m.supported, connected: false, planEnabled: false }),
  connectChatGPT: async () => ({ supported: m.supported, connected: false, planEnabled: false }),
  disconnectChatGPT: async () => {}, resetChatGPT: async () => {}, listChatGPTModels: async () => [], requestChatGPT: async () => '',
}))
afterEach(cleanup)
it('routes the routine management entry separately while retaining manual and setup entries', async () => {
 m.supported = true // 앱(지원 기기), AI 미연결
 render(<MemoryRouter initialEntries={['/routines']}><App /></MemoryRouter>)
 fireEvent.click(screen.getByRole('button', { name: /^(루틴 추가|Add routine)$/ }))
 expect(screen.getByRole('button', { name: /직접 만들기|새 루틴|루틴 만들기|Build it yourself/ })).toBeInTheDocument()
 // AI 미연결: AI 루틴 코치는 연결 안내만, 직접 관리는 언제나 가능
 fireEvent.click(await screen.findByRole('button', { name: /AI로 루틴 다시 짜기|Rework routines with AI/ }))
 expect(await screen.findByRole('heading', { name: /AI 루틴 코치|AI routine coach/ })).toBeInTheDocument()
 expect(screen.getByRole('link', { name: /AI 연결하기|Connect AI/ })).toHaveAttribute('href', '/settings')
 expect(screen.getAllByRole('link', { name: /^(루틴|Routines)$/ }).every(link => link.getAttribute('href') === '/routines')).toBe(true)
 expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})
// 회귀(통합 QA 2026-11-04): 웹처럼 AI를 못 쓰는 환경에선 "루틴 변경"이 AI 항목 없는 설정으로 보내는 막다른 길이었다
it('hides the routine change entry where AI is unsupported (web)', async () => {
 m.supported = false
 render(<MemoryRouter initialEntries={['/routines']}><App /></MemoryRouter>)
 expect(screen.getByRole('button', { name: /^(루틴 추가|Add routine)$/ })).toBeInTheDocument()
 await new Promise((r) => setTimeout(r, 50))
 expect(screen.queryByRole('button', { name: /AI로 루틴 다시 짜기|Rework routines with AI/ })).not.toBeInTheDocument()
 // 루틴 추가 시트에도 AI 항목은 없고, 직접 만드는 길은 그대로
 fireEvent.click(screen.getByRole('button', { name: /^(루틴 추가|Add routine)$/ }))
 expect(screen.getByRole('button', { name: /직접 만들기|Build it yourself/ })).toBeInTheDocument()
 expect(screen.queryByRole('button', { name: /AI로 만들기|Make with AI/ })).not.toBeInTheDocument()
})
