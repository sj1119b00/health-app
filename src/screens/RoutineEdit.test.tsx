import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import RoutineEdit from './RoutineEdit'

beforeEach(async () => {
  cleanup()
  localStorage.clear()
  localStorage.setItem('health:tour:routine-edit', '1') // 코치마크 끄고 테스트
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/routine/new']}>
      <Routes><Route path="/routine/new" element={<RoutineEdit />} /></Routes>
    </MemoryRouter>,
  )
}

describe('RoutineEdit 종목 변경', () => {
  it('부위를 바꾸면 그 조합의 첫 운동으로 교체된다', async () => {
    renderNew()
    fireEvent.click(await screen.findByText('벤치프레스')) // 목록에서 담기
    fireEvent.click(screen.getByText(/종목 변경/)) // 종목명 탭 → 콤보 열기

    fireEvent.change(screen.getByLabelText('부위'), { target: { value: '등' } })

    expect(screen.getByText('데드리프트', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.getByText(/등 · 프리웨이트/)).toBeInTheDocument()
  })

  it('장비를 바꾸면 그 조합의 첫 운동으로 교체된다', async () => {
    renderNew()
    fireEvent.click(await screen.findByText('벤치프레스'))
    fireEvent.click(screen.getByText(/종목 변경/))

    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'machine' } })

    expect(screen.getByText('체스트 프레스 머신', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('종목 콤보로 같은 조합의 다른 운동을 고를 수 있다', async () => {
    renderNew()
    fireEvent.click(await screen.findByText('벤치프레스'))
    fireEvent.click(screen.getByText(/종목 변경/))

    const select = screen.getByLabelText('종목')
    const option = [...(select as HTMLSelectElement).options].find((o) => o.text === '덤벨 플라이')!
    fireEvent.change(select, { target: { value: option.value } })

    expect(screen.getByText('덤벨 플라이', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('종목 후보에서 다른 카드에 이미 담긴 운동은 빠진다', async () => {
    renderNew()
    fireEvent.click(await screen.findByText('벤치프레스'))
    fireEvent.click(await screen.findByText('덤벨 플라이')) // 두 번째 카드
    fireEvent.click(screen.getAllByText(/종목 변경/)[0]) // 첫 카드의 콤보 열기

    const names = [...(screen.getByLabelText('종목') as HTMLSelectElement).options].map((o) => o.text)
    expect(names).toContain('벤치프레스') // 자기 자신은 보인다
    expect(names).not.toContain('덤벨 플라이') // 이미 담긴 운동은 제외
  })

  it('맨몸으로 바꾸면 무게가 0으로 초기화된다(숨은 무게가 기록에 남는 것 방지)', async () => {
    renderNew()
    fireEvent.click(await screen.findByText('벤치프레스'))
    fireEvent.change(screen.getByLabelText('무게(kg)'), { target: { value: '60' } })
    fireEvent.click(screen.getByText(/종목 변경/))

    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'bodyweight' } })
    expect(screen.getByText('딥스', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.queryByLabelText('무게(kg)')).not.toBeInTheDocument() // 맨몸은 무게 필드 없음

    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'freeweight' } })
    expect((screen.getByLabelText('무게(kg)') as HTMLInputElement).value).toBe('') // 0 = 빈칸 표시
  })

  it('해당 조합 운동이 모두 담겨 있으면 교체하지 않고 정확한 안내를 띄운다', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    renderNew()
    fireEvent.click(await screen.findByText('이두')) // 부위 칩 전환
    fireEvent.click(await screen.findByText('케이블 컬')) // 이두·머신 유일 운동을 담음
    fireEvent.click(await screen.findByText('바벨 컬')) // 두 번째 카드

    fireEvent.click(screen.getAllByText(/종목 변경/)[1]) // 바벨 컬 카드의 콤보 열기
    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'machine' } })

    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('이미 모두 이 루틴에 담겨 있어요'))
    expect(screen.getByText('바벨 컬', { selector: '.title-lg' })).toBeInTheDocument() // 교체 안 됨
    alertSpy.mockRestore()
  })
})
