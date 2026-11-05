import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, addSession } from '../repo'
import { FREE_ROUTINE_ID } from '../types'
import { clearDialogs } from '../lib/dialog'
import AppDialog from '../components/AppDialog'
import History from './History'

beforeEach(async () => {
  cleanup(); localStorage.clear(); clearDialogs()
  localStorage.setItem('health:tour:history', '1') // 코치마크 끔
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderHistory() {
  return render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes><Route path="/history" element={<History />} /></Routes>
      <AppDialog />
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

describe('History 기록 삭제(상세 시트)', () => {
  it('상세 보기 → 🗑 확인하면 그 기록이 목록과 DB에서 사라진다', async () => {
    await seedOneSession()
    renderHistory()
    fireEvent.click(await screen.findByText('상세 보기'))
    fireEvent.click(await screen.findByLabelText('이 기록 삭제'))
    fireEvent.click(await screen.findByText('삭제'))
    await waitFor(async () => expect(await db.sessions.count()).toBe(0))
    await waitFor(() => expect(screen.queryByText('상세 보기')).not.toBeInTheDocument())
  })

  it('확인을 취소하면 삭제되지 않는다', async () => {
    await seedOneSession()
    renderHistory()
    fireEvent.click(await screen.findByText('상세 보기'))
    fireEvent.click(await screen.findByLabelText('이 기록 삭제'))
    fireEvent.click(await screen.findByText('취소'))
    await waitFor(() => expect(screen.queryByText('취소')).not.toBeInTheDocument())
    expect(await db.sessions.count()).toBe(1)
  })
})

describe('History 총 운동 시간', () => {
  it('durationSec가 있으면 요약 카드에 m:ss가 보인다', async () => {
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
    expect(await screen.findByText('38:00')).toBeInTheDocument()
  })
})

describe('History 운동별 메모', () => {
  it('entry.note가 상세 시트에 보인다', async () => {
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
    fireEvent.click(await screen.findByText('상세 보기'))
    expect(await screen.findByText(/어깨 컨디션 좋음/)).toBeInTheDocument()
  })
})

describe('History 기록 수정(상세 시트)', () => {
  it('상세 보기 → 세트 탭 → 무게 수정 자동저장(#11)', async () => {
    await seedOneSession()
    renderHistory()
    fireEvent.click(await screen.findByText('상세 보기'))
    fireEvent.click(await screen.findByLabelText('1세트 수정'))
    fireEvent.change(await screen.findByLabelText('1세트 무게'), { target: { value: '65' } })
    await waitFor(async () => {
      expect((await db.sessions.toArray())[0].entries[0].sets[0].weight).toBe(65)
    })
  })

  it('상세 보기 → 운동 메모를 추가하면 entry.note가 갱신된다', async () => {
    await seedOneSession()
    renderHistory()
    fireEvent.click(await screen.findByText('상세 보기'))
    fireEvent.click(await screen.findByText('＋ 메모')) // ExerciseMemo 펼치기
    fireEvent.change(await screen.findByLabelText('운동 메모'), { target: { value: '폼 안정적' } })
    await waitFor(async () => {
      expect((await db.sessions.toArray())[0].entries[0].note).toBe('폼 안정적')
    })
  })
})

describe('History 탭 전환', () => {
  it('운동별 탭에 집계 카드가 보인다', async () => {
    await seedOneSession()
    renderHistory()
    fireEvent.click(screen.getByRole('tab', { name: '운동별' }))
    expect(await screen.findByText('1회 기록')).toBeInTheDocument()
  })

  it('부위 탭에 4주 세트 수와 부위 카드가 보인다', async () => {
    await seedOneSession()
    renderHistory()
    fireEvent.click(screen.getByRole('tab', { name: '부위' }))
    // 최근 4주 세트 수 카드의 가슴 행 + 날짜별 부위 카드
    expect(await screen.findByText('최근 4주 세트 수')).toBeInTheDocument()
    expect((await screen.findAllByText('가슴')).length).toBe(2)
  })
})

describe('History 신체(체성분) 탭', () => {
  it('기록하면 목록에 보이고 최신 몸무게가 신체정보(설정)에도 반영된다', async () => {
    renderHistory()
    fireEvent.click(screen.getByRole('tab', { name: '신체' }))
    expect(await screen.findByText(/아직 체성분 기록이 없어요/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('몸무게'), { target: { value: '71.5' } })
    fireEvent.click(screen.getByRole('button', { name: '기록' }))
    await waitFor(async () => expect(await db.bodyMetrics.count()).toBe(1))
    expect(await screen.findByText(/몸무게 71.5kg/)).toBeInTheDocument()
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.bodyWeightKg).toBe(71.5)
    })
  })

  it('🗑 확인하면 체성분 기록이 삭제된다', async () => {
    await db.bodyMetrics.add({ date: new Date().toISOString(), weightKg: 70 })
    renderHistory()
    fireEvent.click(screen.getByRole('tab', { name: '신체' }))
    fireEvent.click(await screen.findByLabelText('기록 삭제'))
    fireEvent.click(await screen.findByText('삭제'))
    await waitFor(async () => expect(await db.bodyMetrics.count()).toBe(0))
  })

  it('?tab=body로 진입하면 신체 탭이 바로 열린다', async () => {
    render(
      <MemoryRouter initialEntries={['/history?tab=body']}>
        <Routes><Route path="/history" element={<History />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText(/아직 체성분 기록이 없어요/)).toBeInTheDocument()
  })
})

describe('History 운동별 검색', () => {
  it('운동 이름으로 카드가 필터된다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    const squat = exs.find((e) => e.name === '백스쿼트') ?? exs.find((e) => e.muscle === '하체')!
    const add = (exId: number, w: number, reps: number) => addSession({
      routineId: FREE_ROUTINE_ID, date: new Date().toISOString(), note: '',
      entries: [{ exerciseId: exId, targetWeight: w, targetReps: reps, targetSets: 1, sets: [{ status: 'done', weight: w, reps }] }],
    })
    await add(bench.id!, 60, 10)
    await add(squat.id!, 90, 8)
    renderHistory()
    fireEvent.click(screen.getByRole('tab', { name: '운동별' }))
    expect(await screen.findByText('벤치프레스')).toBeInTheDocument()
    expect(await screen.findByText(squat.name)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '벤치' } })
    expect(screen.getByText('벤치프레스')).toBeInTheDocument()
    expect(screen.queryByText(squat.name)).toBeNull()
  })
})
