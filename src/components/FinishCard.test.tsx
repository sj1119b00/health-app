import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import FinishCard from './FinishCard'

describe('FinishCard 그릿 연출', () => {
  const base = { title: '가슴', doneSets: 3, totalVolume: 1000, onHome: () => {}, onHistory: () => {} }

  it('gritGain>0이면 +6 GRIT을 보여준다', () => {
    render(<FinishCard {...base} gritGain={6} gritScore={172} />)
    expect(screen.getByText(/\+6/)).toBeTruthy()
    // UI가 "172 GRIT"(총점)과 "+6 GRIT"(델타) 두 곳에 GRIT을 표시한다.
    expect(screen.getAllByText(/GRIT/).length).toBeGreaterThan(0)
  })
  it('gritGain=0이면 그릿 연출을 감춘다', () => {
    render(<FinishCard {...base} gritGain={0} gritScore={172} />)
    expect(screen.queryByText(/GRIT/)).toBeNull()
  })
  it('그릿 정보가 없으면(옛 흐름) 아무 것도 안 띄운다', () => {
    render(<FinishCard {...base} />)
    expect(screen.queryByText(/GRIT/)).toBeNull()
  })

  it('en 모드에서는 칭호가 영어로 표시된다(한글 누수 없음, 회귀 방지)', () => {
    localStorage.setItem('health:lang', 'en')
    try {
      // 150(성실 진입)·gain 6 → 이전 144(꾸준) → 칭호 상승(grit.tierUp) 분기
      render(<FinishCard {...base} title="Chest" gritGain={6} gritScore={150} />)
      expect(screen.getByText(/Committed/)).toBeTruthy()
      expect(screen.queryByText(/[가-힣]/)).toBeNull()
    } finally {
      localStorage.removeItem('health:lang')
    }
  })
})
