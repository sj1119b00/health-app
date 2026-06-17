import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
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

/** "+ 운동 추가" 클릭 → 고르기 카드 열기 (카탈로그 로드 대기 후) */
async function openPicker() {
  const btn = screen.getByText('+ 운동 추가')
  await waitFor(() => expect(btn).toBeEnabled())
  fireEvent.click(btn)
}

/** 고르기 카드에서 첫 번째 종목을 골라 담는다 */
function pickFirst() {
  const select = screen.getByLabelText('종목') as HTMLSelectElement
  fireEvent.change(select, { target: { value: select.options[1].value } }) // [0]은 "운동을 고르세요"
}

/** 고르기 카드를 열고 (필요하면 장비·부위를 바꾼 뒤) 첫 종목을 담는다 */
async function addExerciseAs(muscle?: string, equipment?: string) {
  await openPicker()
  if (equipment) fireEvent.change(screen.getByLabelText('장비'), { target: { value: equipment } })
  if (muscle) fireEvent.change(screen.getByLabelText('부위'), { target: { value: muscle } })
  pickFirst()
}

describe('RoutineEdit 운동 추가/종목 변경', () => {
  it('운동 추가를 누르면 종목이 선택되지 않은 고르기 카드가 열린다', async () => {
    renderNew()
    await openPicker()
    expect(screen.getByText('운동 고르기')).toBeInTheDocument()
    expect((screen.getByLabelText('종목') as HTMLSelectElement).value).toBe('') // 자동 선택 없음
    expect(screen.queryByText('벤치프레스', { selector: '.title-lg' })).not.toBeInTheDocument()
  })

  it('종목을 고르면 운동이 담기고 고르기 카드는 닫힌다', async () => {
    renderNew()
    await addExerciseAs()
    expect(screen.getByText('벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.queryByText('운동 고르기')).not.toBeInTheDocument()
  })

  it('이미 담긴 운동은 고르기 종목 후보에서 빠진다', async () => {
    renderNew()
    await addExerciseAs() // 벤치프레스
    await openPicker() // 마지막 카드 기준 가슴·프리웨이트
    const names = [...(screen.getByLabelText('종목') as HTMLSelectElement).options].map((o) => o.text)
    expect(names).not.toContain('벤치프레스')
    pickFirst()
    expect(screen.getByText('인클라인 벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('카드의 종목 변경에서 부위를 바꾸면 그 조합의 첫 운동으로 교체된다', async () => {
    renderNew()
    await addExerciseAs()
    fireEvent.click(screen.getByText(/종목 변경/))
    fireEvent.change(screen.getByLabelText('부위'), { target: { value: '등' } })
    expect(screen.getByText('데드리프트', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('카드의 종목 변경에서 장비를 바꾸면 그 조합의 첫 운동으로 교체된다', async () => {
    renderNew()
    await addExerciseAs()
    fireEvent.click(screen.getByText(/종목 변경/))
    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'machine' } })
    expect(screen.getByText('스미스머신 벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('종목 콤보로 같은 조합의 다른 운동을 고를 수 있다', async () => {
    renderNew()
    await addExerciseAs()
    fireEvent.click(screen.getByText(/종목 변경/))
    const select = screen.getByLabelText('종목')
    const option = [...(select as HTMLSelectElement).options].find((o) => o.text === '덤벨 플라이')!
    fireEvent.change(select, { target: { value: option.value } })
    expect(screen.getByText('덤벨 플라이', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('종목 후보에서 다른 카드에 이미 담긴 운동은 빠진다', async () => {
    renderNew()
    await addExerciseAs() // 벤치프레스
    await addExerciseAs() // 인클라인 벤치프레스
    fireEvent.click(screen.getAllByText(/종목 변경/)[0]) // 첫 카드의 콤보 열기

    const names = [...(screen.getByLabelText('종목') as HTMLSelectElement).options].map((o) => o.text)
    expect(names).toContain('벤치프레스') // 자기 자신은 보인다
    expect(names).not.toContain('인클라인 벤치프레스') // 이미 담긴 운동은 제외
  })

  it('맨몸으로 바꾸면 무게가 0으로 초기화된다(숨은 무게가 기록에 남는 것 방지)', async () => {
    renderNew()
    await addExerciseAs() // 벤치프레스
    fireEvent.change(screen.getByLabelText('무게(kg)'), { target: { value: '60' } })

    fireEvent.click(screen.getByText(/종목 변경/))
    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'bodyweight' } })
    expect(screen.getByText('딥스', { selector: '.title-lg' })).toBeInTheDocument()
    expect(screen.queryByLabelText('무게(kg)')).not.toBeInTheDocument() // 맨몸은 무게 필드 없음

    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'freeweight' } })
    expect((screen.getByLabelText('무게(kg)') as HTMLInputElement).value).toBe('') // 0 = 빈칸 표시
  })

  it('고른 조합의 운동이 모두 담겨 있으면 종목 대신 안내가 보인다', async () => {
    renderNew()
    await addExerciseAs('이두', 'machine') // 케이블 컬
    await addExerciseAs() // 머신 컬 (이두·머신 나머지)
    await openPicker() // 마지막 카드 기준 이두·머신 → 모두 담김, 후보 없음
    expect(screen.getByText(/모두 담겨 있어요/)).toBeInTheDocument()
    expect(screen.queryByLabelText('종목')).not.toBeInTheDocument()
  })

  it('해당 조합 운동이 모두 담겨 있으면 교체하지 않고 정확한 안내를 띄운다', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    renderNew()
    await addExerciseAs('이두', 'machine') // 케이블 컬
    await addExerciseAs() // 머신 컬 (이두·머신 나머지) → 이두·머신 모두 담김
    await addExerciseAs(undefined, 'freeweight') // 바벨 컬 (이두·프리웨이트 첫 운동)

    fireEvent.click(screen.getAllByText(/종목 변경/)[2]) // 바벨 컬 카드의 콤보 열기
    fireEvent.change(screen.getByLabelText('장비'), { target: { value: 'machine' } }) // 이두·머신은 이미 모두 담김

    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('이미 모두 이 루틴에 담겨 있어요'))
    expect(screen.getByText('바벨 컬', { selector: '.title-lg' })).toBeInTheDocument() // 교체 안 됨
    alertSpy.mockRestore()
  })

  it('직접 추가 폼은 마지막 카드의 부위·장비를 기본값으로 연다', async () => {
    renderNew()
    await addExerciseAs('하체') // 백스쿼트
    fireEvent.click(screen.getByText('+ 목록에 없는 운동 직접 추가'))

    // 폼의 부위가 마지막 카드(하체)로 시드됨
    const muscleSelects = screen.getAllByLabelText('부위')
    const formMuscle = muscleSelects[muscleSelects.length - 1] as HTMLSelectElement
    expect(formMuscle.value).toBe('하체')
  })
})
