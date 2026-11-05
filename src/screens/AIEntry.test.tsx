import { it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Routines from './Routines'
afterEach(cleanup)
it('keeps manual routines available and hides the AI consultation entry', async () => {
 render(<MemoryRouter initialEntries={['/routines']}><Routes><Route path="/routines" element={<Routines />} /><Route path="/ai-coach" element={<p>Coach route</p>} /></Routes></MemoryRouter>)
 fireEvent.click(screen.getByRole('button', { name: /^(루틴 추가|Add routine)$/ }))
 expect(screen.getByRole('button', { name: /직접 만들기|새 루틴|루틴 만들기/ })).toBeInTheDocument()
 expect(screen.queryByRole('button', { name: /AI 운동 상담|AI coach/i })).not.toBeInTheDocument() // 진입 버튼만 숨김(화면·경로는 유지)
})
