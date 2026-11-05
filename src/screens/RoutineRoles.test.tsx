import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: false, autoDaily: false, messages: [] }) }))
// AI가 되는 기기(네이티브 앱)지만 아직 연결 전
vi.mock('../lib/chatgptNative', () => ({ getChatGPTConnection: async () => ({ supported: true, connected: false, planEnabled: false }), connectChatGPT: async () => ({ supported: true, connected: false, planEnabled: false }), disconnectChatGPT: async () => {}, resetChatGPT: async () => {}, listChatGPTModels: async () => [], requestChatGPT: async () => '' }))
afterEach(cleanup)
it('routes the routine management entry separately while retaining manual and setup entries', async () => {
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
