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

// 목업 05·06: 루틴 변경·기록에서 가져오기 흐름(그리고 다른 상세 화면)은 탭바 없이 ✕/‹ 로 나간다
it('hides the tab bar on full-screen flows', () => {
  for (const path of ['/ai-routines', '/routines/from-history', '/routine/1']) {
    cleanup(); render(<MemoryRouter initialEntries={[path]}><TabBar /></MemoryRouter>)
    expect(screen.queryByRole('navigation')).toBeNull()
  }
  cleanup()
})
