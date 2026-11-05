import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, saveRoutine } from '../repo'
import type { SetTarget } from '../types'
import Session from './Session'

beforeEach(async () => {
  cleanup(); localStorage.clear()
  localStorage.setItem('health:tour:session', '1')
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

// 벤치프레스 1종, 목표 60kg·10회×2세트짜리 루틴을 만들고 그 id를 돌려준다.
async function seedRoutine(): Promise<number> {
  const exs = await listExercises()
  const bench = exs.find((e) => e.name === '벤치프레스')!
  return saveRoutine({
    name: '테스트 루틴', order: 0,
    exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 2, restSeconds: 90 }],
  })
}

async function seedDropRoutine(setTargets: SetTarget[]): Promise<number> {
  const exs = await listExercises()
  const bench = exs.find((e) => e.name === '벤치프레스')!
  return saveRoutine({
    name: '드롭 루틴', order: 0,
    exercises: [{ exerciseId: bench.id!, targetWeight: setTargets[0].weight, targetReps: setTargets[0].reps, targetSets: setTargets.length, restSeconds: 90, setTargets }],
  })
}

function renderSession(id: number) {
  return render(
    <MemoryRouter initialEntries={[`/session/${id}`]}>
      <Routes><Route path="/session/:routineId" element={<Session />} /></Routes>
    </MemoryRouter>,
  )
}

describe('Session 아코디언 운동 흐름', () => {
  it('운동 시작 → 눌러서 완료로 두 세트 기록 → 종료하면 DB에 저장된다', async () => {
    const id = await seedRoutine()
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))

    // 이번 세트(파란 카드) → 완료
    expect(await screen.findByText('이번 세트')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    // 1세트는 끝낸 세트(제자리 수정 가능) 줄로 내려가고, 2세트가 이번 세트가 된다
    expect(await screen.findByLabelText('1세트 무게')).toBeInTheDocument()
    expect(screen.getByText('이번 세트')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('이 세트 완료'))

    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    const s = (await db.sessions.toArray())[0]
    expect(s.entries[0].sets.filter((x) => x.status !== 'skipped')).toHaveLength(2)
    expect(s.durationSec).toBeGreaterThanOrEqual(0)
  })

  it('전체(세션) 메모를 입력하면 세션 note로 저장된다', async () => {
    const id = await seedRoutine()
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))
    fireEvent.change(screen.getByLabelText('전체 메모'), { target: { value: '오늘 컨디션 좋음' } })
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].note).toBe('오늘 컨디션 좋음')
  })

  it('펼친 카드에 예정 세트들의 계획(무게·횟수)이 모두 보인다', async () => {
    const id = await seedDropRoutine([{ weight: 40, reps: 15 }, { weight: 60, reps: 10 }, { weight: 70, reps: 8 }])
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))
    // 1세트는 활성 입력 박스, 2·3세트는 계획 미리보기로 한눈에 보인다.
    expect(await screen.findByText('이번 세트')).toBeInTheDocument()
    expect(screen.getByText('60kg × 10회')).toBeInTheDocument()
    expect(screen.getByText('70kg × 8회')).toBeInTheDocument()
  })

  it('운동별 메모를 입력하면 기록에 저장된다', async () => {
    const id = await seedRoutine()
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))

    fireEvent.click(await screen.findByText('＋ 메모'))
    fireEvent.change(await screen.findByLabelText('운동 메모'), { target: { value: '어깨 컨디션 좋음' } })
    // 한 세트 완료 후 종료
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByText('끝내기'))

    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].entries[0].note).toBe('어깨 컨디션 좋음')
  })

  it('완료한 세트의 무게를 그 자리에서 수정할 수 있다(되돌리기 대신)', async () => {
    const id = await seedRoutine()
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))
    fireEvent.click(await screen.findByLabelText('이 세트 완료'))

    // 1세트가 완료행으로 바뀌고, 그 무게를 65로 수정
    const w = await screen.findByLabelText('1세트 무게')
    fireEvent.change(w, { target: { value: '65' } })
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByText('끝내기'))

    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].entries[0].sets[0].weight).toBe(65)
    // 되돌리기 버튼은 더 이상 없다
    expect(screen.queryByText('되돌리기')).not.toBeInTheDocument()
  })

  it('루틴 드롭세트를 시작하면 드롭 값이 미리 채워지고 완료 시 drops가 저장된다', async () => {
    const id = await seedDropRoutine([{ weight: 100, reps: 3, drops: [{ weight: 100, reps: 3 }, { weight: 80, reps: 3 }] }])
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))
    expect(await screen.findByText('드롭세트')).toBeInTheDocument()
    expect((screen.getByLabelText('드롭 1 무게') as HTMLInputElement).value).toBe('100')
    expect((screen.getByLabelText('드롭 2 무게') as HTMLInputElement).value).toBe('80')
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].entries[0].sets[0].drops).toEqual([{ weight: 100, reps: 3 }, { weight: 80, reps: 3 }])
  })

  it('운동 중 일반 세트를 드롭세트로 전환해 직접 입력하면 drops가 저장된다(자동채움 없음)', async () => {
    const id = await seedRoutine()
    renderSession(id)
    fireEvent.click(await screen.findByText('운동 시작'))
    fireEvent.click(screen.getByLabelText('세트 메뉴'))
    fireEvent.click(screen.getByText('드롭세트로 만들기'))
    fireEvent.change(screen.getByLabelText('드롭 1 무게'), { target: { value: '90' } })
    fireEvent.change(screen.getByLabelText('드롭 1 횟수'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('드롭 2 무게'), { target: { value: '70' } })
    fireEvent.change(screen.getByLabelText('드롭 2 횟수'), { target: { value: '4' } })
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1세트(드롭) 완료
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 2세트 완료
    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(1))
    expect((await db.sessions.toArray())[0].entries[0].sets[0].drops).toEqual([{ weight: 90, reps: 4 }, { weight: 70, reps: 4 }])
  })
})
