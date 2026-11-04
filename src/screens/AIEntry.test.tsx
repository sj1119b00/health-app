import { it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Routines from './Routines'
afterEach(cleanup)
it('keeps manual routines available alongside optional AI entry', async () => {
 render(<MemoryRouter initialEntries={['/routines']}><Routes><Route path="/routines" element={<Routines />} /><Route path="/ai-coach" element={<p>Coach route</p>} /></Routes></MemoryRouter>)
 expect(screen.getByRole('button', { name: /직접 만들기|새 루틴|루틴 만들기/ })).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button', { name: 'AI 운동 상담 (선택)' }))
 expect(await screen.findByText('Coach route')).toBeInTheDocument()
})
