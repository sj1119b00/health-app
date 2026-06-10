import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import CoachMarks, { type CoachStep } from './CoachMarks'
import { resetAllTours } from '../lib/tour'

const STEPS: CoachStep[] = [
  { title: '환영', body: '환영 본문' },
  { target: 'a', title: 'A단계', body: 'A 본문' },
  { target: 'missing', title: '없는 단계', body: '건너뛰어야 함' },
  { target: 'b', title: 'B단계', body: 'B 본문' },
]

function renderTour() {
  return render(
    <div>
      <button data-tour="a">A</button>
      <button data-tour="b">B</button>
      <CoachMarks tourId="test" steps={STEPS} />
    </div>,
  )
}

beforeEach(() => {
  cleanup()
  localStorage.clear()
})

describe('CoachMarks', () => {
  it('처음에는 환영 단계부터 보여준다', () => {
    renderTour()
    expect(screen.getByText('환영')).toBeInTheDocument()
  })

  it('다음을 누르면 진행하고, 대상이 없는 단계는 자동으로 건너뛴다', async () => {
    renderTour()
    fireEvent.click(screen.getByText('다음')) // 환영 → A
    expect(screen.getByText('A단계')).toBeInTheDocument()
    fireEvent.click(screen.getByText('다음')) // A → missing(자동 스킵) → B
    expect(await screen.findByText('B단계')).toBeInTheDocument()
    expect(screen.queryByText('없는 단계')).not.toBeInTheDocument()
  })

  it('마지막 단계에서 완료하면 닫히고 다시 보이지 않는다', async () => {
    renderTour()
    fireEvent.click(screen.getByText('다음'))
    fireEvent.click(screen.getByText('다음'))
    await screen.findByText('B단계')
    fireEvent.click(screen.getByText('완료'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('health:tour:test')).toBe('1')

    cleanup()
    renderTour() // 새로 마운트해도 안 나온다
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('안내 닫기를 누르면 즉시 닫히고 본 것으로 기록된다', () => {
    renderTour()
    fireEvent.click(screen.getByText('안내 닫기'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('health:tour:test')).toBe('1')
  })

  it('resetAllTours로 기록을 지우면 다시 보인다', () => {
    renderTour()
    fireEvent.click(screen.getByText('안내 닫기'))
    resetAllTours()
    cleanup()
    renderTour()
    expect(screen.getByText('환영')).toBeInTheDocument()
  })

  it('always 모드: 이미 본 투어도 다시 보인다', () => {
    localStorage.setItem('health:tour:test', '1')
    render(<CoachMarks tourId="test" steps={[{ title: '환영', body: 'b' }]} always />)
    expect(screen.getByText('환영')).toBeInTheDocument()
  })

  it('always 모드: 완료 시 onFinish가 호출되고 본 기록은 남기지 않는다', () => {
    const onFinish = vi.fn()
    render(<CoachMarks tourId="test" steps={[{ title: '환영', body: 'b' }]} always onFinish={onFinish} />)
    fireEvent.click(screen.getByText('완료'))
    expect(onFinish).toHaveBeenCalledOnce()
    expect(localStorage.getItem('health:tour:test')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
