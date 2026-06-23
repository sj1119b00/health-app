import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import BodyCompPrompt from './BodyCompPrompt'

beforeEach(cleanup)

describe('BodyCompPrompt', () => {
  it('지정한 항목만 보인다(weight만)', () => {
    render(<BodyCompPrompt fields={['weight']} onSave={() => {}} onSkip={() => {}} />)
    expect(screen.getByLabelText('몸무게')).toBeInTheDocument()
    expect(screen.queryByLabelText('체지방')).not.toBeInTheDocument()
  })

  it('값 없이 저장하면 onSkip 처리(빈 저장 X)', () => {
    const onSave = vi.fn()
    const onSkip = vi.fn()
    render(<BodyCompPrompt fields={['weight']} onSave={onSave} onSkip={onSkip} />)
    fireEvent.click(screen.getByText('저장'))
    expect(onSave).not.toHaveBeenCalled()
    expect(onSkip).toHaveBeenCalled()
  })

  it('하나만 입력해 저장하면 그 항목만 onSave', () => {
    const onSave = vi.fn()
    render(<BodyCompPrompt fields={['weight', 'fat']} onSave={onSave} onSkip={() => {}} />)
    fireEvent.change(screen.getByLabelText('몸무게'), { target: { value: '70' } })
    fireEvent.click(screen.getByText('저장'))
    expect(onSave).toHaveBeenCalledWith({ weightKg: 70 })
  })

  it('건너뛰기는 onSkip', () => {
    const onSkip = vi.fn()
    render(<BodyCompPrompt fields={['weight']} onSave={() => {}} onSkip={onSkip} />)
    fireEvent.click(screen.getByText('건너뛰기'))
    expect(onSkip).toHaveBeenCalled()
  })
})
