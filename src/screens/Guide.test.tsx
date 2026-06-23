import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import { isTourSeen } from '../lib/tour'
import Home from './Home'
import Guide from './Guide'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderApp(initial = '/') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/session/:routineId" element={<div>세션화면</div>} />
        <Route path="/workout" element={<div>운동화면</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('첫 실행 사용 설명서', () => {
  it('app-guide 미열람이면 홈에서 /guide로 보낸다', async () => {
    renderApp('/')
    expect(await screen.findByText('사용 설명서')).toBeInTheDocument()
  })

  it('한 번 본 뒤에는 홈이 그대로 보이고 안내는 자동으로 안 뜬다', async () => {
    localStorage.setItem('health:tour:app-guide', '1')
    renderApp('/')
    expect(await screen.findByText('운동 시작')).toBeInTheDocument()
    expect(screen.queryByText('사용 설명서')).not.toBeInTheDocument()
  })

  it('닫기를 누르면 본 것으로 기록하고 홈으로 간다(다시 자동으로 안 뜸)', async () => {
    renderApp('/guide')
    fireEvent.click(screen.getByText('✕ 닫기'))
    expect(isTourSeen('app-guide')).toBe(true)
    // 닫은 뒤 홈으로 이동 → 다시 /guide로 튕기지 않고 홈이 보인다
    expect(await screen.findByText('운동 시작')).toBeInTheDocument()
  })
})

describe('사용 설명서 목차/펼침', () => {
  function renderGuide() {
    return render(
      <MemoryRouter initialEntries={['/guide']}>
        <Routes>
          <Route path="/guide" element={<Guide />} />
          <Route path="/session/:routineId" element={<div>세션화면</div>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('기본은 목차만 보이고, 항목을 누르면 그 설명만 펼쳐진다', () => {
    renderGuide()
    expect(screen.queryByText(/이번 주 운동 요약/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByText(/🏠 홈 화면/))
    expect(screen.getByText(/이번 주 운동 요약/)).toBeInTheDocument()
  })

  it('"처음부터 모두 보기"를 누르면 모든 설명이 펼쳐진다', () => {
    renderGuide()
    fireEvent.click(screen.getByText('처음부터 모두 보기'))
    expect(screen.getByText(/근비대·근력·근지구력/)).toBeInTheDocument()
    expect(screen.getByText('모두 접기')).toBeInTheDocument()
  })

  it('1분 데모 버튼은 체험을 시작하고 세션으로 이동한다', async () => {
    renderGuide()
    fireEvent.click(screen.getByText('🧪 1분 데모로 직접 해보기'))
    expect(await screen.findByText('세션화면')).toBeInTheDocument()
    expect(isTourSeen('app-guide')).toBe(true)
  })

  it('초기 설정 카드에서 무게 추천을 끄면 저장된다', async () => {
    renderGuide()
    expect(await screen.findByText('초기 설정')).toBeInTheDocument()
    fireEvent.click(await screen.findByText('🏋️ 무게·횟수 추천 받기'))
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.suggestWeight).toBe(false)
    })
  })
})
