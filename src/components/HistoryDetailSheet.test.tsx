import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import HistoryDetailSheet from './HistoryDetailSheet'
import type { Session, Exercise } from '../types'

const ex: Exercise[] = [{ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }]
const base: Session = {
  id: 5, routineId: 0, date: '2026-06-16T09:00', note: '좋았음', durationSec: 2730,
  entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [
    { status: 'done', weight: 60, reps: 10 },
    { status: 'skipped', weight: 0, reps: 0 },
  ] }],
}

function setup(over: Partial<React.ComponentProps<typeof HistoryDetailSheet>> = {}) {
  const props = {
    session: base, exercises: ex, routines: [],
    onUpdate: vi.fn(), onDelete: vi.fn(), onClose: vi.fn(),
    ...over,
  }
  render(<HistoryDetailSheet {...props} />)
  return props
}

describe('HistoryDetailSheet', () => {
  it('보기: 운동·건너뜀·총무게·오늘메모', () => {
    setup()
    expect(screen.getAllByText('벤치프레스').length).toBeGreaterThan(0)
    expect(screen.getByText('건너뜀')).toBeInTheDocument()
    expect(screen.getByText('45:30')).toBeInTheDocument()
    expect(screen.getByText('600kg')).toBeInTheDocument()
    expect(screen.getByText('오늘의 메모')).toBeInTheDocument()
  })

  it('수정 버튼은 없다', () => {
    setup()
    expect(screen.queryByLabelText('이 기록 수정')).toBeNull()
  })

  it('세트 칩을 탭하면 그 세트만 인라인 수정·자동저장', async () => {
    const onUpdate = vi.fn()
    setup({ onUpdate })
    fireEvent.click(screen.getByLabelText('1세트 수정'))
    fireEvent.change(await screen.findByLabelText('1세트 무게'), { target: { value: '65' } })
    const last = onUpdate.mock.calls.at(-1)![0]
    expect(last.entries[0].sets[0].weight).toBe(65)
  })

  it('오늘 메모를 탭하면 수정 가능·자동저장', async () => {
    const onUpdate = vi.fn()
    setup({ onUpdate })
    fireEvent.click(screen.getByLabelText('오늘 메모 수정'))
    fireEvent.change(await screen.findByLabelText('오늘 메모'), { target: { value: '최고의 날' } })
    const last = onUpdate.mock.calls.at(-1)![0]
    expect(last.note).toBe('최고의 날')
  })

  it('하단 삭제 버튼이 콜백 호출', () => {
    const { onDelete } = setup()
    fireEvent.click(screen.getByLabelText('이 기록 삭제'))
    expect(onDelete).toHaveBeenCalled()
  })

  it('드롭세트는 무게·횟수 체인을 보여준다', () => {
    const ds: Session = {
      id: 6, routineId: 0, date: '2026-06-16T09:00', note: '',
      entries: [{ exerciseId: 1, targetWeight: 120, targetReps: 5, targetSets: 2, sets: [
        { status: 'done', weight: 120, reps: 5 },
        { status: 'done', weight: 100, reps: 2, drops: [{ weight: 100, reps: 2 }, { weight: 80, reps: 2 }] },
      ] }],
    }
    setup({ session: ds })
    expect(screen.getByText('100·2→80·2')).toBeInTheDocument()
    expect(screen.getByText('드롭')).toBeInTheDocument()
  })
})
