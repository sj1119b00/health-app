import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import GritCelebration from './GritCelebration'

describe('GritCelebration (운동 종료 그릿 상승 연출)', () => {
  it('기존 점수를 정중앙에, 오른 값을 "+N GRIT" 칩으로 보여준다', () => {
    render(<GritCelebration from={106} to={110} onDone={() => {}} />)
    expect(screen.getByText('106')).toBeTruthy()
    expect(screen.getByText('+4 GRIT')).toBeTruthy()
  })

  it('탭하면 즉시 onDone(건너뛰기)', () => {
    const onDone = vi.fn()
    render(<GritCelebration from={106} to={110} onDone={onDone} />)
    fireEvent.click(screen.getByRole('dialog'))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('연출이 끝나면 자동으로 onDone (탭 없이도 진행)', () => {
    vi.useFakeTimers()
    try {
      const onDone = vi.fn()
      render(<GritCelebration from={106} to={110} onDone={onDone} />)
      act(() => { vi.advanceTimersByTime(4000) })
      expect(onDone).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('카운트업이 도착값에 안착하고, 칭호가 오르면 상승을 알린다 (148→153, 꾸준→성실)', () => {
    vi.useFakeTimers()
    try {
      render(<GritCelebration from={148} to={153} onDone={() => {}} />)
      act(() => { vi.advanceTimersByTime(3000) }) // MERGE_AT(850)+COUNT_MS(900) 이후, AUTO_DONE(3400) 이전
      expect(screen.getByText('153')).toBeTruthy()
      expect(screen.getByText(/칭호 상승! 성실/)).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('en 모드에서는 여운 문구가 영어로 표시된다(한글 누수 없음, 회귀 방지)', () => {
    localStorage.setItem('health:lang', 'en')
    try {
      // 200→210: 둘 다 성실 구간(150~299) → 칭호 유지(grit.celebrate.afterLine) 분기
      render(<GritCelebration from={200} to={210} onDone={() => {}} />)
      expect(screen.getByText(/Committed/)).toBeTruthy()
      expect(screen.queryByText(/[가-힣]/)).toBeNull()
    } finally {
      localStorage.removeItem('health:lang')
    }
  })

  it('reduced-motion이면 아무것도 안 그리고 즉시 onDone', () => {
    const orig = window.matchMedia
    // jsdom엔 matchMedia가 없어 스텁으로 reduce 선호를 흉내낸다
    window.matchMedia = ((query: string) => ({ matches: true, media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const onDone = vi.fn()
      render(<GritCelebration from={106} to={110} onDone={onDone} />)
      expect(document.querySelector('.grit-celebrate')).toBeNull()
      expect(onDone).toHaveBeenCalledTimes(1)
    } finally {
      window.matchMedia = orig
    }
  })
})
