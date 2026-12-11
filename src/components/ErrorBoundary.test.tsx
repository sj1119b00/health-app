import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'

let boom = true
function Flaky() {
  if (boom) throw new Error('boom')
  return <p>정상 화면</p>
}

describe('ErrorBoundary', () => {
  it('화면이 오류를 내면 흰 화면 대신 안내를 보이고, 다시 시도로 회복한다', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    boom = true
    render(<ErrorBoundary><Flaky /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('화면을 여는 중 문제가 생겼어요')
    boom = false
    fireEvent.click(screen.getByText('다시 시도'))
    expect(screen.getByText('정상 화면')).toBeInTheDocument()
    spy.mockRestore()
  })

  it('다른 화면으로 가면(resetKey 변경) 오류가 풀린다', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    boom = true
    const { rerender } = render(<ErrorBoundary resetKey="a"><Flaky /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    boom = false
    rerender(<ErrorBoundary resetKey="b"><Flaky /></ErrorBoundary>)
    expect(screen.getByText('정상 화면')).toBeInTheDocument()
    spy.mockRestore()
  })
})
