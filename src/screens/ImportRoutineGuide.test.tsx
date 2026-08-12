import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ImportRoutineGuide from './ImportRoutineGuide'

beforeEach(() => { cleanup(); localStorage.clear() })

function renderGuide() {
  return render(
    <MemoryRouter initialEntries={['/import/guide']}>
      <ImportRoutineGuide />
    </MemoryRouter>,
  )
}

describe('가져오기 설명서 스크린샷 경로 (guideImg)', () => {
  it('ko 모드: 앱 화면 스크린샷 2장 모두 ko 경로', () => {
    renderGuide()
    const srcs = screen.getAllByRole('img').map((img) => img.getAttribute('src'))
    expect(srcs).toContain('/images/guide/import-copy.png')
    expect(srcs).toContain('/images/guide/import-paste.png')
  })

  it('en 모드: en 파일이 있는 두 스크린샷은 -en 경로로 바뀐다', () => {
    localStorage.setItem('health:lang', 'en')
    renderGuide()
    const srcs = screen.getAllByRole('img').map((img) => img.getAttribute('src'))
    expect(srcs).toContain('/images/guide/import-copy-en.png')
    expect(srcs).toContain('/images/guide/import-paste-en.png')
  })
})
