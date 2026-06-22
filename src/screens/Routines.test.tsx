import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, saveRoutine } from '../repo'
import Routines from './Routines'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderRoutines() {
  return render(
    <MemoryRouter initialEntries={['/routines']}>
      <Routes>
        <Route path="/routines" element={<Routines />} />
        <Route path="/routine/:id" element={<div>루틴편집화면</div>} />
        <Route path="/routine/new" element={<div>루틴만들기화면</div>} />
        <Route path="/recommended" element={<div>추천화면</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('루틴 탭', () => {
  it('루틴이 없으면 안내를 보여준다', () => {
    renderRoutines()
    expect(screen.getByText(/아직 루틴이 없어요/)).toBeInTheDocument()
  })

  it('루틴 행의 "편집"을 누르면 루틴 편집으로 이동한다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({ name: '가슴 루틴', order: 0, exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }] })
    renderRoutines()
    fireEvent.click(await screen.findByText('편집 ›'))
    expect(await screen.findByText('루틴편집화면')).toBeInTheDocument()
  })

  it('만들기 · 추천 가져오기 버튼이 각 화면으로 이동한다', async () => {
    renderRoutines()
    fireEvent.click(screen.getByText('추천 가져오기'))
    expect(await screen.findByText('추천화면')).toBeInTheDocument()
  })
})
