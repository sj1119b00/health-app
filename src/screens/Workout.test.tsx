import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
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

/** "+ 운동 추가" 클릭(로딩 끝나길 기다린 후) */
async function addExercise() {
  fireEvent.click(await screen.findByText('+ 운동 추가'))
}

describe('Workout 운동 추가/종목 변경 (루틴 편집과 같은 흐름)', () => {
  it('운동 추가를 누르면 카드가 담기고 종목 콤보가 바로 열린다', async () => {
    renderWorkout()
    await addExercise()
    expect(screen.getByText('벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.getByLabelText('종목')).toBeInTheDocument() // 콤보 자동 열림
  })

  it('한 번 더 누르면 같은 부위·장비의 다음 운동이 담긴다', async () => {
    renderWorkout()
    await addExercise()
    await addExercise()
    expect(screen.getByText('인클라인 벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('부위를 바꾸면 그 조합의 첫 운동으로 교체된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.change(screen.getByLabelText('부위'), { target: { value: '등' } })
    expect(screen.getByText('데드리프트', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('종목 콤보로 같은 조합의 다른 운동을 고를 수 있다', async () => {
    renderWorkout()
    await addExercise()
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

  it('직접 추가로 만든 운동이 바로 담긴다', async () => {
    renderWorkout()
    fireEvent.click(await screen.findByText('+ 목록에 없는 운동 직접 추가'))
    fireEvent.change(screen.getByLabelText(/새 운동 이름/), { target: { value: '케이블 플라이' } })
    fireEvent.click(screen.getByText('추가하고 담기'))
    expect(await screen.findByText('케이블 플라이', { selector: '.title-lg' })).toBeInTheDocument()
  })
})
