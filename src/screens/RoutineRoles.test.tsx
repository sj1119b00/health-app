import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: false, autoDaily: false, messages: [] }) }))
afterEach(cleanup)
it('routes the routine management entry separately while retaining manual and setup entries', async () => {
 render(<MemoryRouter initialEntries={['/routines']}><App /></MemoryRouter>)
 expect(screen.getByRole('button', { name: /직접 만들기|새 루틴|루틴 만들기|Create routine/ })).toBeInTheDocument()
 // AI 미연결: 루틴 변경은 연결 안내만, 직접 관리는 언제나 가능
 fireEvent.click(screen.getByRole('button', { name: /^(루틴 변경|Change routines)$/ }))
 expect(await screen.findByRole('heading', { name: /루틴 변경|Change routines/ })).toBeInTheDocument()
 expect(screen.getByRole('link', { name: /AI 연결하기|Connect AI/ })).toHaveAttribute('href', '/ai-coach')
 expect(screen.getAllByRole('link', { name: /^(루틴|Routines)$/ }).every(link => link.getAttribute('href') === '/routines')).toBe(true)
 expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})
