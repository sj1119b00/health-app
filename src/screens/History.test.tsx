import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, addSession } from '../repo'
import { FREE_ROUTINE_ID } from '../types'
import History from './History'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  localStorage.setItem('health:tour:history', '1')
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderHistory() {
  return render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes><Route path="/history" element={<History />} /></Routes>
    </MemoryRouter>,
  )
}

async function seedOneSession() {
  const exs = await listExercises()
  const bench = exs.find((e) => e.name === '벤치프레스')!
  await addSession({
    routineId: FREE_ROUTINE_ID, date: new Date().toISOString(), note: '',
    entries: [{
      exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 1,
      sets: [{ status: 'done', weight: 60, reps: 10 }],
    }],
  })
}

describe('History 기록 삭제', () => {
  it('🗑 → 확인하면 그 기록이 목록과 DB에서 사라진다', async () => {
    await seedOneSession()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderHistory()
    expect(await screen.findByText('자유 운동', { selector: '.title-lg' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('이 기록 삭제'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(0))
    await waitFor(() => expect(screen.queryByText('자유 운동', { selector: '.title-lg' })).not.toBeInTheDocument())
  })

  it('확인을 취소하면 삭제되지 않는다', async () => {
    await seedOneSession()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderHistory()
    await screen.findByText('자유 운동', { selector: '.title-lg' })
    fireEvent.click(screen.getByLabelText('이 기록 삭제'))
    expect(await db.sessions.count()).toBe(1)
  })
})

describe('History ⏱ 총 운동 시간', () => {
  it('durationSec가 있으면 상세에 "⏱ m:ss"가 보인다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await addSession({
      routineId: FREE_ROUTINE_ID, date: new Date().toISOString(), note: '', durationSec: 2280,
      entries: [{
        exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 1,
        sets: [{ status: 'done', weight: 60, reps: 10 }],
      }],
    })
    renderHistory()
    expect(await screen.findByText('⏱ 38:00')).toBeInTheDocument()
  })
})

describe('History 운동별 메모', () => {
  it('entry.note가 상세에 📝로 보인다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await addSession({
      routineId: FREE_ROUTINE_ID, date: new Date().toISOString(), note: '',
      entries: [{
        exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 1,
        sets: [{ status: 'done', weight: 60, reps: 10 }], note: '어깨 컨디션 좋음',
      }],
    })
    renderHistory()
    expect(await screen.findByText('📝 어깨 컨디션 좋음')).toBeInTheDocument()
  })
})

describe('History 기록 수정', () => {
  it('✎ → 무게 수정 후 저장하면 DB가 갱신된다(#11)', async () => {
    await seedOneSession()
    renderHistory()
    await screen.findByText('자유 운동', { selector: '.title-lg' })
    fireEvent.click(screen.getByLabelText('이 기록 수정'))
    fireEvent.change(await screen.findByLabelText('1세트 무게'), { target: { value: '65' } })
    // 자동저장: 완료를 누르지 않아도 DB에 반영된다
    await waitFor(async () => {
      expect((await db.sessions.toArray())[0].entries[0].sets[0].weight).toBe(65)
    })
    fireEvent.click(screen.getByText('완료'))
  })

  it('✎ → 운동별 메모를 고쳐 저장하면 entry.note가 갱신된다', async () => {
    await seedOneSession()
    renderHistory()
    await screen.findByText('자유 운동', { selector: '.title-lg' })
    fireEvent.click(screen.getByLabelText('이 기록 수정'))
    fireEvent.click(await screen.findByText('＋ 메모')) // ExerciseMemo 펼치기
    fireEvent.change(await screen.findByLabelText('운동 메모'), { target: { value: '폼 안정적' } })
    // 자동저장
    await waitFor(async () => {
      expect((await db.sessions.toArray())[0].entries[0].note).toBe('폼 안정적')
    })
  })
})
