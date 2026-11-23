import { expect, it, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TabBar } from './TabBar'

let supported = true
vi.mock('../home/useAIReady', () => ({ aiSupported: () => supported }))

// 2026-11-22: 하단 바는 홈·식단·채팅·나. 루틴·기록은 홈 메뉴로 옮겨 탭바 없는 상세 화면이 됐다.
it('shows home, meals, chat and me; the meals tab is active on the meals root', () => {
  cleanup(); render(<MemoryRouter initialEntries={['/meals']}><TabBar /></MemoryRouter>)
  const hrefs = screen.getAllByRole('link').map((e) => e.getAttribute('href'))
  expect(hrefs).toEqual(['/', '/meals', '/ai-chat', '/settings'])
  const meals = screen.getAllByRole('link').find(e => e.getAttribute('href') === '/meals')!
  const home = screen.getAllByRole('link').find(e => e.getAttribute('href') === '/')!
  expect(meals).toHaveAttribute('aria-current', 'page')
  expect(home).not.toHaveAttribute('aria-current')
  cleanup()
})

// 페르소나 시뮬 11/22: 웹(AI 미지원)에선 채팅 칸이 'AI 연결 필요'뿐인 막다른 화면이라 뺀다.
it('drops the chat tab where AI cannot run (web)', () => {
  supported = false
  cleanup(); render(<MemoryRouter initialEntries={['/settings']}><TabBar /></MemoryRouter>)
  expect(screen.getAllByRole('link').map((e) => e.getAttribute('href'))).toEqual(['/', '/meals', '/settings'])
  expect(screen.getAllByRole('link').find(e => e.getAttribute('href') === '/settings')).toHaveAttribute('aria-current', 'page')
  supported = true
  cleanup()
})

// 목업 05·06: 루틴 변경·기록에서 가져오기 흐름(그리고 다른 상세 화면)은 탭바 없이 ✕/‹ 로 나간다.
// 채팅은 입력창이 아래를 쓰는 전체 화면이라 탭바가 없다. 루틴·기록도 이제 홈에서 들어가는 상세 화면.
it('hides the tab bar on full-screen flows', () => {
  for (const path of ['/ai-routines', '/routines/from-history', '/routine/1', '/ai-chat', '/routines', '/history']) {
    cleanup(); render(<MemoryRouter initialEntries={[path]}><TabBar /></MemoryRouter>)
    expect(screen.queryByRole('navigation')).toBeNull()
  }
  cleanup()
})
