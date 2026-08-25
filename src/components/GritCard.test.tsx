import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import GritCard from './GritCard'
import type { Session } from '../types'

const NOW = new Date(2026, 6, 4, 12, 0, 0)
function wk(daysAgo: number): Session {
  const d = new Date(NOW); d.setDate(NOW.getDate() - daysAgo)
  return { routineId: 1, date: d.toISOString(), note: '', entries: [], origin: 'workout' }
}

describe('GritCard', () => {
  it('이력이 없어도 항상 렌더된다(0 GRIT · 시동)', () => {
    render(<GritCard sessions={[]} now={NOW} onOpen={() => {}} />)
    // "GRIT · 시동"이 한 span에 담긴다.
    expect(screen.getByText(/GRIT/)).toBeTruthy()
    expect(screen.getByText(/시동/)).toBeTruthy()
  })
  it('현재 그릿 점수를 보여준다', async () => {
    render(<GritCard sessions={[wk(0)]} now={NOW} onOpen={() => {}} />)
    // 앱 첫 표시에선 카운트업으로 굴러오므로 도착값을 기다린다
    expect(await screen.findByText('6', undefined, { timeout: 3000 })).toBeTruthy()
  })
  it('오늘 운동했으면 불꽃을 보여준다', () => {
    render(<GritCard sessions={[wk(0)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeTruthy()
  })
  it('유예 마지막 날(3일째)까지 불꽃을 유지한다', () => {
    render(<GritCard sessions={[wk(3)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeTruthy()
  })
  it('감소 구간(4일~)이면 불꽃을 없앤다', () => {
    render(<GritCard sessions={[wk(4)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeNull()
  })
  it('이력이 없으면 불꽃이 없다', () => {
    render(<GritCard sessions={[]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeNull()
  })
  it('이력이 2일 이상이면 추이를 그린다', () => {
    render(<GritCard sessions={[wk(3), wk(0)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-trend')).toBeTruthy()
  })
  it('이력이 없으면 추이가 없다', () => {
    render(<GritCard sessions={[]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-trend')).toBeNull()
  })
})
