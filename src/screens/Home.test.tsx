import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Home from './Home'

const ACTIVE = JSON.stringify({
  routineId: 0, routineName: '가슴 루틴', restEndsAt: null,
  work: [{
    exerciseId: 1, targetWeight: 60, targetReps: 10, restSeconds: 90,
    sets: [{ status: 'done', weight: 60, reps: 10 }, null, null],
  }],
})

beforeEach(async () => {
  cleanup(); localStorage.clear()
  localStorage.setItem('health:tour:home', '1') // 코치마크 끄기
  localStorage.setItem('health:tour:app-guide', '1') // 첫 실행 안내 자동 표시 끄기
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/workout" element={<div>운동화면</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Home 진행 중 운동', () => {
  it('진행 중인 운동이 없으면 카드가 없다', () => {
    renderHome()
    expect(screen.queryByText('진행 중인 운동')).not.toBeInTheDocument()
  })

  it('진행 중이면 카드가 뜨고 요약을 보여준다', async () => {
    localStorage.setItem('health:freeWorkout', ACTIVE)
    renderHome()
    expect(await screen.findByText('진행 중인 운동')).toBeInTheDocument()
    expect(screen.getByText(/가슴 루틴 · 1\/3 세트/)).toBeInTheDocument()
  })

  it('진행 중일 때 운동 시작을 누르면 2지선다 모달이 뜬다', async () => {
    localStorage.setItem('health:freeWorkout', ACTIVE)
    renderHome()
    fireEvent.click(screen.getByText('운동 시작'))
    expect(await screen.findByText('진행 중인 운동이 있습니다')).toBeInTheDocument()
    expect(screen.getByText('이어하기')).toBeInTheDocument()
    expect(screen.getByText('진행 중 운동 삭제 후 새로 시작')).toBeInTheDocument()
  })

  it('삭제 후 새로 시작을 누르면 진행상태가 지워진다', async () => {
    localStorage.setItem('health:freeWorkout', ACTIVE)
    renderHome()
    fireEvent.click(screen.getByText('운동 시작'))
    fireEvent.click(await screen.findByText('진행 중 운동 삭제 후 새로 시작'))
    expect(localStorage.getItem('health:freeWorkout')).toBeNull()
  })
})

function renderHomeWithGates() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/language" element={<div>lang-screen</div>} />
        <Route path="/guide" element={<div>guide-screen</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Home 언어/가이드 게이트', () => {
  it('신규 설치(언어 미선택+가이드 미열람) → /language로 보낸다', () => {
    localStorage.clear() // beforeEach가 미리 켜둔 가이드 열람 플래그를 지워 진짜 신규 설치 상태로
    renderHomeWithGates()
    expect(screen.getByText('lang-screen')).toBeInTheDocument()
  })

  it('기존 사용자(가이드 열람+언어 미선택) → 홈 그대로(한국어)', () => {
    localStorage.setItem('health:tour:app-guide', '1')
    renderHomeWithGates()
    expect(screen.queryByText('lang-screen')).toBeNull()
    expect(screen.queryByText('guide-screen')).toBeNull()
  })

  it('언어 선택 완료+가이드 미열람 → /guide로 보낸다', () => {
    localStorage.clear() // 가이드 열람 플래그를 지워 '가이드 미열람' 상태로
    localStorage.setItem('health:lang', 'en')
    renderHomeWithGates()
    expect(screen.getByText('guide-screen')).toBeInTheDocument()
  })
})

// '내 루틴 행 → 편집' 동작은 루틴 탭(Routines)으로 이동했다 → Routines.test.tsx에서 검증.
