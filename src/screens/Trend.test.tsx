import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, addSession } from '../repo'
import { FREE_ROUTINE_ID } from '../types'
import Trend from './Trend'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString() }

describe('Trend 운동별 추이 상세', () => {
  it('운동 이름·최근 탑세트·날짜별 세트를 보여주고, 기간을 좁히면 오래된 기록이 빠진다', async () => {
    const bench = (await listExercises()).find((e) => e.name === '벤치프레스')!
    const add = (ago: number, w: number) => addSession({
      routineId: FREE_ROUTINE_ID, date: daysAgo(ago), note: '',
      entries: [{ exerciseId: bench.id!, targetWeight: w, targetReps: 5, targetSets: 1, sets: [{ status: 'done', weight: w, reps: 5 }] }],
    })
    await add(60, 60)
    await add(1, 70)
    render(
      <MemoryRouter initialEntries={[`/trend/${bench.id}`]}>
        <Routes><Route path="/trend/:exerciseId" element={<Trend />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: '벤치프레스' })).toBeInTheDocument()
    expect(await screen.findByText('2회 기록')).toBeInTheDocument()
    expect(screen.getByText('▲ +10kg')).toBeInTheDocument()
    expect(screen.getByText('70kg×5회')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: '1개월' }))
    expect(await screen.findByText('1회 기록')).toBeInTheDocument()
    expect(screen.queryByText('60kg×5회')).toBeNull()
  })

  it('기록이 없으면 빈 상태 안내', async () => {
    const bench = (await listExercises()).find((e) => e.name === '벤치프레스')!
    render(
      <MemoryRouter initialEntries={[`/trend/${bench.id}`]}>
        <Routes><Route path="/trend/:exerciseId" element={<Trend />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText(/아직 이 운동의 기록이 없어요/)).toBeInTheDocument()
  })
})
