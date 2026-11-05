import { expect, it } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TabBar } from './TabBar'

// 2026-11 리디자인: 탭바는 탭 네 개의 첫 화면에서만 보이고, 상세·AI 화면은 전체 화면이라 숨긴다.
it('shows the routines tab active on the routines root', () => {
  cleanup(); render(<MemoryRouter initialEntries={['/routines']}><TabBar /></MemoryRouter>)
  const routines = screen.getAllByRole('link').find(e => e.getAttribute('href') === '/routines')!
  const home = screen.getAllByRole('link').find(e => e.getAttribute('href') === '/')!
  expect(routines).toHaveAttribute('aria-current', 'page')
  expect(home).not.toHaveAttribute('aria-current')
  cleanup()
})

it('hides the tab bar on full-screen pages like AI routines', () => {
  cleanup(); render(<MemoryRouter initialEntries={['/ai-routines']}><TabBar /></MemoryRouter>)
  expect(screen.queryByRole('navigation')).toBeNull()
  cleanup()
})
