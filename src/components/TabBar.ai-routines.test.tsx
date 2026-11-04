import { expect, it } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TabBar } from './TabBar'
// 목업 05·06: 루틴 변경·기록에서 가져오기 흐름은 탭바 없이 ✕/‹ 로 나간다
it('hides the tab bar inside the routine change and import-from-history flows', () => {
 for (const path of ['/ai-routines', '/routines/from-history']) {
  cleanup(); render(<MemoryRouter initialEntries={[path]}><TabBar /></MemoryRouter>)
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
 }
 cleanup()
})
it('keeps the routines tab active on the routine list and editor', () => {
 for (const path of ['/routines', '/routine/1']) {
  cleanup(); render(<MemoryRouter initialEntries={[path]}><TabBar /></MemoryRouter>)
  expect(screen.getAllByRole('link').find(e => e.getAttribute('href') === '/routines')).toHaveAttribute('aria-current', 'page')
 }
 cleanup()
})
