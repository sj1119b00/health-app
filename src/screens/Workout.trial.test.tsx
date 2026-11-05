import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listAllSessions, listExercises } from '../repo'
import { gritToday } from '../logic/grit'
import { saveActiveWorkout, loadActiveWorkout, type ActiveWorkout } from '../lib/activeWorkout'
import { TRIAL_PATH } from '../lib/demo'
import Workout from './Workout'
import AppDialog from '../components/AppDialog'
import { clearDialogs } from '../lib/dialog'

// 1분 체험 = 실제 운동 화면(/workout?trial=1)의 체험 모드.
beforeEach(async () => {
  cleanup()
  clearDialogs()
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderTrial() {
  return render(
    <MemoryRouter initialEntries={[TRIAL_PATH]}>
      <Routes>
        <Route path="/workout" element={<Workout />} />
        <Route path="/" element={<div>홈화면</div>} />
      </Routes>
      <AppDialog />
    </MemoryRouter>,
  )
}

const asCard = (name: string) => screen.queryByText(name, { selector: 'h2.rdw-exname' })
const complete = () => fireEvent.click(screen.getByLabelText('이 세트 완료'))

/** 진행 중이던 실제 운동(체험 전에 하던 것) */
async function seedRealWorkout(): Promise<ActiveWorkout> {
  const squat = (await listExercises()).find((e) => e.name === '백스쿼트')!
  const real: ActiveWorkout = {
    routineId: 0, routineName: '', restEndsAt: null, startedAt: Date.now() - 600_000, note: '오늘 컨디션 좋음',
    work: [{
      exerciseId: squat.id!, targetWeight: 100, targetReps: 5, restSeconds: 180,
      sets: [{ status: 'done', weight: 100, reps: 5 }, null],
      drafts: [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }],
    }],
  }
  saveActiveWorkout(real)
  return real
}

/** 체험 데이터가 어디에도 남지 않았는지: 기록·루틴·그릿 */
async function expectNothingSaved() {
  expect(await db.sessions.count()).toBe(0)
  expect(await db.routines.count()).toBe(0)
  expect(gritToday(await listAllSessions(), new Date())).toBe(0)
}

describe('1분 체험: 실제 운동 화면의 체험 모드', () => {
  it('준비된 짧은 루틴으로 바로 시작한다(운동 추가·교체 없이 체험 표시)', async () => {
    renderTrial()
    expect(await screen.findByText('1분 체험', { selector: '.rdw-title' })).toBeInTheDocument()
    expect(screen.getByText(/체험이라 저장 안 돼요/)).toBeInTheDocument()
    expect(asCard('벤치프레스')).toBeInTheDocument()
    expect(screen.getByText('랫풀다운', { selector: '.rdw-tab-name' })).toBeInTheDocument()
    expect(screen.getByText('푸쉬업', { selector: '.rdw-tab-name' })).toBeInTheDocument()
    expect(screen.getByText('지난번 40kg × 10회')).toBeInTheDocument() // 체험용 가짜 지난 기록(메모리)
    expect(screen.queryByLabelText('운동 추가')).not.toBeInTheDocument()
    expect(screen.queryByText(/교체/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('운동 메뉴')).not.toBeInTheDocument()
    expect(loadActiveWorkout()).toBeNull() // 진행 중 운동 저장소에 쓰지 않는다
  })

  it('세트를 끝낼 때마다 짧은(10초) 휴식이 시작된다', async () => {
    renderTrial()
    await screen.findByText('1분 체험', { selector: '.rdw-title' })
    complete()
    expect(screen.getByRole('timer')).toHaveTextContent('0:10')
    fireEvent.click(screen.getByText('건너뛰기'))
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    complete() // 두 번째 세트 → 다시 휴식
    expect(screen.getByRole('timer')).toHaveTextContent('0:10')
  })

  it('끝내면 체험 완료 화면(체험 표시·저장 안 됨)을 보여 주고 기록·루틴·그릿에 아무것도 남지 않는다', async () => {
    renderTrial()
    await screen.findByText('1분 체험', { selector: '.rdw-title' })
    complete()
    fireEvent.click(screen.getByText('끝내기'))
    expect(await screen.findByText('체험이라 기록·그릿에 남지 않아요')).toBeInTheDocument()
    expect(screen.getByText('체험', { selector: '.rdw-fin-trial' })).toBeInTheDocument()
    expect(screen.getByText('실제 운동이었다면 이만큼 올라요')).toBeInTheDocument() // 첫 운동이면 오를 그릿을 보여만 준다
    expect(screen.queryByText('기록이 저장됐어요')).not.toBeInTheDocument()
    expect(screen.queryByText('기록에서 보기')).not.toBeInTheDocument()
    await expectNothingSaved()
    fireEvent.click(screen.getByText('홈으로'))
    expect(await screen.findByText('홈화면')).toBeInTheDocument()
    await expectNothingSaved()
  })

  it('세트를 하나도 안 하고 끝내면 그냥 홈으로 나간다', async () => {
    renderTrial()
    await screen.findByText('1분 체험', { selector: '.rdw-title' })
    fireEvent.click(screen.getByText('끝내기'))
    expect(await screen.findByText('홈화면')).toBeInTheDocument()
    await expectNothingSaved()
  })

  it('진행 중이던 실제 운동은 체험을 시작·진행·완료해도 그대로 남는다', async () => {
    const real = await seedRealWorkout()
    renderTrial()
    await screen.findByText('1분 체험', { selector: '.rdw-title' })
    expect(asCard('백스쿼트')).not.toBeInTheDocument() // 실제 운동을 이어 열지 않는다
    complete()
    fireEvent.click(screen.getByLabelText('휴식 30초 늘리기'))
    complete()
    fireEvent.click(screen.getByText('끝내기'))
    expect(await screen.findByText('체험이라 기록·그릿에 남지 않아요')).toBeInTheDocument()
    expect(loadActiveWorkout()).toEqual(real)
    await expectNothingSaved()
  })

  it('중간에 나가면 체험은 버려지고 실제 운동도 그대로다', async () => {
    const real = await seedRealWorkout()
    renderTrial()
    await screen.findByText('1분 체험', { selector: '.rdw-title' })
    complete()
    fireEvent.click(screen.getByLabelText('체험 그만두기, 아무것도 저장되지 않아요'))
    expect(await screen.findByText('홈화면')).toBeInTheDocument()
    expect(loadActiveWorkout()).toEqual(real)
    await expectNothingSaved()
  })
})

describe('1분 체험 코치마크', () => {
  it('조립이 끝나면 안내가 진짜 조작(무게·횟수 → 완료)을 차례로 짚는다', async () => {
    renderTrial()
    expect(await screen.findByText('1분 체험이에요', {}, { timeout: 4000 })).toBeInTheDocument()
    fireEvent.click(screen.getByText('다음'))
    expect(await screen.findByText('무게·횟수 고치기')).toBeInTheDocument()
    expect(document.querySelector('[data-tour="set-weight"]')).not.toBeNull()
    fireEvent.click(screen.getByText('다음'))
    expect(await screen.findByText('세트를 마치면 완료')).toBeInTheDocument()
    expect(document.querySelector('[data-tour="set-check"]')).not.toBeNull()
    fireEvent.click(screen.getByText('완료', { selector: '.coach-foot button' }))
    await waitFor(() => expect(screen.queryByText('세트를 마치면 완료')).not.toBeInTheDocument())
  })

  it('첫 휴식 땐 휴식 바, 두 세트 뒤엔 운동 탭 카드, 다 끝내면 끝내기를 짚는다', async () => {
    renderTrial()
    await screen.findByText('1분 체험이에요', {}, { timeout: 4000 })
    fireEvent.click(screen.getByText('안내 닫기'))

    complete()
    expect(await screen.findByText(/체험은 10초예요/)).toBeInTheDocument()
    expect(document.querySelector('[data-tour="rest-bar"]')).not.toBeNull()
    fireEvent.click(screen.getByText('완료', { selector: '.coach-foot button' }))

    complete()
    expect(await screen.findByText('운동 바꾸기')).toBeInTheDocument()
    expect(document.querySelector('[data-tour="ex-tabs"]')).not.toBeNull()
    fireEvent.click(screen.getByText('완료', { selector: '.coach-foot button' }))

    // 남은 운동을 탭 카드로 골라 모두 끝낸다
    fireEvent.click(screen.getByText('랫풀다운', { selector: '.rdw-tab-name' }))
    complete(); complete()
    fireEvent.click(screen.getByText('푸쉬업', { selector: '.rdw-tab-name' }))
    complete()
    expect(await screen.findByText('다 했으면 끝내기')).toBeInTheDocument()
    expect(document.querySelector('[data-tour="finish"]')).not.toBeNull()
  })
})
