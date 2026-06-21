import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, saveRoutine } from '../repo'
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

describe('Home 내 루틴 행', () => {
  it('루틴 행은 "편집"이고 누르면 루틴 편집으로 이동한다(시작은 큰 버튼으로 일원화)', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({ name: '가슴 루틴', order: 0, exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }] })
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/routine/:id" element={<div>루틴편집화면</div>} />
          <Route path="/workout" element={<div>운동화면</div>} />
        </Routes>
      </MemoryRouter>,
    )
    const edit = await screen.findByText('✎ 편집')
    fireEvent.click(edit)
    expect(await screen.findByText('루틴편집화면')).toBeInTheDocument()
  })
})
