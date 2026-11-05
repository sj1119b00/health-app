import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, saveRoutine, addSession } from '../repo'
import { saveActiveWorkout, loadActiveWorkout } from '../lib/activeWorkout'
import type { Provider } from '../ai/controller'
import Routines from './Routines'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function Search() { const l = useLocation(); return <p>{`workout${l.search}`}</p> }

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
    fireEvent.click(await screen.findByText('가슴 루틴'))
    expect(await screen.findByText('루틴편집화면')).toBeInTheDocument()
  })

  it('행에 운동 수·마지막 날짜를 보이고, ▶는 그 루틴으로 운동을 시작한다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    const id = await saveRoutine({ name: '가슴 루틴', order: 0, exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }] })
    await addSession({ routineId: id, date: new Date(2026, 10, 3, 10).toISOString(), entries: [], note: '' })
    render(<MemoryRouter initialEntries={['/routines']}><Routes><Route path="/routines" element={<Routines />} /><Route path="/workout" element={<Search />} /></Routes></MemoryRouter>)
    expect(await screen.findByText('1개 운동 · 마지막 11월 3일')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '가슴 루틴 시작' }))
    expect(await screen.findByText(`workout?routine=${id}`)).toBeInTheDocument()
  })

  it('진행 중인 운동이 있으면 ▶가 바로 시작하지 않고 이어하기/새로 시작을 묻는다', async () => {
    const id = await saveRoutine({ name: '등 루틴', order: 0, exercises: [] })
    saveActiveWorkout({ routineId: 1, routineName: 'x', work: [{ exerciseId: 1, sets: [] } as never], restEndsAt: null })
    render(<MemoryRouter initialEntries={['/routines']}><Routes><Route path="/routines" element={<Routines />} /><Route path="/workout" element={<Search />} /></Routes></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: '등 루틴 시작' }))
    expect(await screen.findByRole('dialog', { name: '진행 중인 운동이 있습니다' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /지우고 새로 시작/ }))
    expect(await screen.findByText(`workout?routine=${id}`)).toBeInTheDocument()
    expect(loadActiveWorkout()).toBeNull()
  })

  it('"루틴 추가" 시트에서 만드는 길로 이동한다(웹에선 AI 항목 없음)', async () => {
    renderRoutines()
    fireEvent.click(screen.getByRole('button', { name: '루틴 추가' }))
    expect(screen.getByRole('dialog', { name: '루틴 추가' })).toBeInTheDocument()
    expect(screen.queryByText('AI로 만들기')).not.toBeInTheDocument()
    expect(screen.getByText(/잘 알려진 분할 \d+개/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /추천 루틴에서/ }))
    expect(await screen.findByText('추천화면')).toBeInTheDocument()
  })

  it('AI가 되는 기기에선 시트 맨 위 "AI로 만들기"와 AI 배너가 AI 루틴 코치로 간다', async () => {
    const provider = { getChatGPTConnection: async () => ({ supported: true, connected: false, planEnabled: false }) } as unknown as Provider
    render(<MemoryRouter initialEntries={['/routines']}><Routes><Route path="/routines" element={<Routines provider={provider} />} /><Route path="/ai-routines" element={<div>코치화면</div>} /></Routes></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /AI로 루틴 다시 짜기/ }))
    expect(await screen.findByText('코치화면')).toBeInTheDocument()
  })
})
