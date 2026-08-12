import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Recommended from './Recommended'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderRec() {
  return render(
    <MemoryRouter initialEntries={['/recommended']}>
      <Routes>
        <Route path="/recommended" element={<Recommended />} />
        <Route path="/routine/:id" element={<div>루틴편집화면</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('추천 루틴 화면', () => {
  it('추천 루틴을 추가하면 내 루틴에 저장된다', async () => {
    renderRec()
    const addButtons = await screen.findAllByText('＋ 내 루틴에 추가')
    fireEvent.click(addButtons[0])
    await waitFor(async () => expect(await db.routines.count()).toBe(1))
    expect((await db.routines.toArray())[0].name).toBe('아놀드 · 가슴/등')
  })

  it('en 모드: 루틴 이름은 영어로 저장되지만, 운동 이름은 카탈로그 캐논(ko) 그대로 유지된다(중복 운동 생성 방지)', async () => {
    localStorage.setItem('health:lang', 'en')
    renderRec()
    expect(await screen.findByText('Arnold Schwarzenegger')).toBeInTheDocument()
    const addButtons = await screen.findAllByText('+ Add to My Routines')
    fireEvent.click(addButtons[0])
    await waitFor(async () => expect(await db.routines.count()).toBe(1))
    const saved = (await db.routines.toArray())[0]
    expect(saved.name).toBe('Arnold · Chest/Back') // 루틴 이름(사용자 소유 라벨)은 en
    const exIds = saved.exercises.map((e) => e.exerciseId)
    const exs = await db.exercises.bulkGet(exIds)
    const names = exs.map((e) => e!.name)
    expect(names).toContain('벤치프레스') // 운동 이름은 캐논(ko) 그대로
    expect(names.some((n) => n === 'Bench Press')).toBe(false) // 영어 이름으로 중복 생성되지 않음
    // 카탈로그에 영어 이름 운동이 새로 추가되지 않았는지(이름 매칭 성공) 확인
    const allExNames = (await db.exercises.toArray()).map((e) => e.name)
    expect(allExNames.filter((n) => n === '벤치프레스')).toHaveLength(1)
  })
})
