import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import LanguageSelect from './LanguageSelect'

beforeEach(() => { cleanup(); localStorage.clear() })

function renderScreen() {
  return render(
    <MemoryRouter initialEntries={['/language']}>
      <Routes>
        <Route path="/language" element={<LanguageSelect />} />
        <Route path="/guide" element={<div>guide-screen</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('언어 선택 화면', () => {
  it('두 언어 버튼이 보이고, 한국어 폰이면 한국어가 미리 강조된다', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
    renderScreen()
    expect(screen.getByRole('button', { name: /한국어/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /English/ })).toHaveAttribute('aria-pressed', 'false')
    vi.restoreAllMocks()
  })

  it('English 탭 → en 저장 + 가이드로 이동', () => {
    renderScreen()
    fireEvent.click(screen.getByRole('button', { name: /English/ }))
    expect(localStorage.getItem('health:lang')).toBe('en')
    expect(screen.getByText('guide-screen')).toBeInTheDocument()
  })
})
