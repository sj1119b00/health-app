import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, saveRoutine } from '../repo'
import Workout from './Workout'

beforeEach(async () => {
  cleanup()
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderWorkout() {
  return render(
    <MemoryRouter initialEntries={['/workout']}>
      <Routes><Route path="/workout" element={<Workout />} /></Routes>
    </MemoryRouter>,
  )
}

/** "+ 운동 추가" 클릭 → 고르기 카드에서 첫 종목을 골라 담는다 */
async function addExercise() {
  fireEvent.click(await screen.findByText('+ 운동 추가'))
  const select = screen.getByLabelText('종목') as HTMLSelectElement
  fireEvent.change(select, { target: { value: select.options[1].value } }) // [0]은 "운동을 고르세요"
}

describe('Workout 운동 추가/종목 변경 (루틴 편집과 같은 흐름)', () => {
  it('운동 추가를 누르면 종목이 선택되지 않은 고르기 카드가 열린다', async () => {
    renderWorkout()
    fireEvent.click(await screen.findByText('+ 운동 추가'))
    expect(screen.getByText('운동 고르기')).toBeInTheDocument()
    expect((screen.getByLabelText('종목') as HTMLSelectElement).value).toBe('') // 자동 선택 없음
    expect(screen.queryByText('벤치프레스', { selector: '.title-lg' })).not.toBeInTheDocument()
  })

  it('종목을 고르면 운동이 담기고 고르기 카드는 닫힌다', async () => {
    renderWorkout()
    await addExercise()
    expect(screen.getByText('벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.queryByText('운동 고르기')).not.toBeInTheDocument()
  })

  it('이미 담긴 운동은 고르기 종목 후보에서 빠진다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스
    await addExercise() // 같은 조합의 다음 운동
    expect(screen.getByText('인클라인 벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('카드의 종목 변경에서 부위를 바꾸면 그 조합의 첫 운동으로 교체된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getByText(/종목 변경/))
    fireEvent.change(screen.getByLabelText('부위'), { target: { value: '등' } })
    expect(screen.getByText('데드리프트', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('종목 콤보로 같은 조합의 다른 운동을 고를 수 있다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getByText(/종목 변경/))
    const select = screen.getByLabelText('종목')
    const option = [...(select as HTMLSelectElement).options].find((o) => o.text === '덤벨 플라이')!
    fireEvent.change(select, { target: { value: option.value } })
    expect(screen.getByText('덤벨 플라이', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('세트를 기록하면 그 카드의 종목 변경이 닫히고 더 못 바꾼다', async () => {
    renderWorkout()
    await addExercise()
    expect(screen.getByText(/종목 변경/)).toBeInTheDocument()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    expect(screen.queryByText(/종목 변경/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('종목')).not.toBeInTheDocument()
  })

  it('운동 시작 직후 내 루틴 목록이 보이고, 누르면 그 루틴으로 시작한다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.title-lg' }))
    expect(await screen.findByText('벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.queryByText('내 루틴')).not.toBeInTheDocument() // 시작 후 목록은 사라짐
    expect(screen.queryByText('📋 루틴 가져오기')).not.toBeInTheDocument() // 루틴으로 운동 중이면 가져오기 숨김
  })

  it('루틴 없이 끝내면 그 날짜 이름의 루틴으로 저장되고 세션이 연결된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('운동 종료'))

    await waitFor(async () => {
      expect(await db.routines.count()).toBe(1)
    })
    const d = new Date()
    const routine = (await db.routines.toArray())[0]
    expect(routine.name).toBe(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴`)
    expect(routine.exercises).toHaveLength(1)
    const session = (await db.sessions.toArray())[0]
    expect(session.routineId).toBe(routine.id)
  })

  it('같은 날 두 번째 자유 운동은 이름에 (2)가 붙는다', async () => {
    const d = new Date()
    await saveRoutine({
      name: `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴`, order: 0, exercises: [],
    })
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('운동 종료'))

    await waitFor(async () => {
      expect(await db.routines.count()).toBe(2)
    })
    const names = (await db.routines.toArray()).map((r) => r.name)
    expect(names).toContain(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴 (2)`)
  })

  it('루틴을 골라 시작해 끝내면 새 루틴이 생기지 않는다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.title-lg' }))
    await screen.findByText('벤치프레스', { selector: '.title-lg' })
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('운동 종료'))

    await waitFor(async () => {
      expect(await db.sessions.count()).toBe(1)
    })
    expect(await db.routines.count()).toBe(1) // 가슴 루틴 그대로, 새 루틴 없음
  })

  it('직접 추가로 만든 운동이 바로 담긴다', async () => {
    renderWorkout()
    fireEvent.click(await screen.findByText('+ 목록에 없는 운동 직접 추가'))
    fireEvent.change(screen.getByLabelText(/새 운동 이름/), { target: { value: '케이블 플라이' } })
    fireEvent.click(screen.getByText('추가하고 담기'))
    expect(await screen.findByText('케이블 플라이', { selector: '.title-lg' })).toBeInTheDocument()
  })
})
