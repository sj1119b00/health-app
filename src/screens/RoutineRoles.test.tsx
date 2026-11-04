import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: false, autoDaily: false, messages: [] }) }))
afterEach(cleanup)
it('routes the routine management entry separately while retaining manual and setup entries', async () => {
 render(<MemoryRouter initialEntries={['/routines']}><App /></MemoryRouter>)
 expect(screen.getByRole('button', { name: /직접 만들기|새 루틴|루틴 만들기|Create routine/ })).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button', { name: /AI 루틴 관리|AI routine management/ }))
 expect(await screen.findByRole('heading', { name: /AI 루틴 관리|AI routine management/ })).toBeInTheDocument()
 expect(screen.getByRole('link', { name: /연결|Connection/ })).toHaveAttribute('href', '/ai-coach')
 expect(screen.getByRole('link', { name: /직접|manually/ })).toHaveAttribute('href', '/routine/new')
 expect(screen.getAllByRole('link', { name: /^(루틴|Routines)$/ }).every(link => link.getAttribute('href') === '/routines')).toBe(true)
 expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})
