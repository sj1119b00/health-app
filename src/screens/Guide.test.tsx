import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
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
        <Route path="/workout" element={<div>운동화면</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function renderGuide() {
  return render(
    <MemoryRouter initialEntries={['/guide']}>
      <Routes>
        <Route path="/guide" element={<Guide />} />
        <Route path="/workout" element={<WorkoutProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

function WorkoutProbe() {
  const { search } = useLocation()
  return <div>{`운동화면${search}`}</div>
}

const next = () => fireEvent.click(screen.getByText('다음'))

describe('첫 실행 사용 설명서 (카루셀)', () => {
  it('app-guide 미열람이면 홈에서 /guide로 보낸다', async () => {
    localStorage.setItem('health:lang', 'ko') // 이 테스트는 가이드 게이트만 검증 — 언어 게이트(Task 3)는 우회
    renderApp('/')
    expect(await screen.findByText('건너뛰기')).toBeInTheDocument()
  })

  it('한 번 본 뒤에는 홈이 그대로 보이고 안내는 자동으로 안 뜬다', async () => {
    localStorage.setItem('health:tour:app-guide', '1')
    renderApp('/')
    expect(await screen.findByText('운동 시작')).toBeInTheDocument()
    expect(screen.queryByText('건너뛰기')).not.toBeInTheDocument()
  })

  it('건너뛰기를 누르면 본 것으로 기록하고 홈으로 간다', async () => {
    renderApp('/guide')
    fireEvent.click(screen.getByText('건너뛰기'))
    expect(isTourSeen('app-guide')).toBe(true)
    expect(await screen.findByText('운동 시작')).toBeInTheDocument()
  })
})

describe('사용 설명서 카루셀 진행', () => {
  it('다음을 누르면 단계가 넘어간다', () => {
    renderGuide()
    expect(screen.queryByText('세 번이면 끝나요')).not.toBeInTheDocument()
    next()
    expect(screen.getByText('세 번이면 끝나요')).toBeInTheDocument()
  })

  it('마지막 단계에서 시작하기 → 홈, app-guide 기록', async () => {
    renderApp('/guide')
    next(); next(); next() // 0→1→2→3
    fireEvent.click(screen.getByText('시작하기'))
    expect(isTourSeen('app-guide')).toBe(true)
    expect(await screen.findByText('운동 시작')).toBeInTheDocument()
  })

  it('마지막 단계의 1분 체험은 실제 운동 화면의 체험 모드로 바로 가고, 아무것도 만들지 않는다', async () => {
    renderGuide()
    next(); next(); next()
    fireEvent.click(screen.getByText('또는 1분 체험으로 먼저 해보기'))
    expect(await screen.findByText('운동화면?trial=1')).toBeInTheDocument()
    expect(isTourSeen('app-guide')).toBe(true)
    expect(await db.routines.count()).toBe(0)
    expect(await db.sessions.count()).toBe(0)
  })

  it('초기 설정(4단계)에서 무게 추천을 끄면 저장된다', async () => {
    renderGuide()
    next(); next(); next()
    fireEvent.click(await screen.findByText('무게·횟수 추천 받기'))
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.suggestWeight).toBe(false)
    })
  })
})
