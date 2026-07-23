// Regression: ISSUE-007 — 첫 운동 당일(점 1개)에도 "운동을 기록하면 그려져요"라고 떠서
// 방금 기록한 사용자에게 문구가 거짓이 되던 문제
// Found by /qa on 2026-07-23
// Report: .gstack/qa-reports/qa-report-localhost-2026-07-23.md
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, addSession } from '../repo'
import Grit from './Grit'

function iso(daysAgo: number): string {
  const d = new Date(); d.setDate(d.getDate() - daysAgo)
  return d.toISOString()
}

async function workoutOn(daysAgo: number) {
  await addSession({ routineId: 1, date: iso(daysAgo), note: '', entries: [], origin: 'workout' })
}

beforeEach(async () => {
  cleanup(); localStorage.clear()
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function renderGrit() {
  return render(
    <MemoryRouter initialEntries={['/grit']}>
      <Grit />
    </MemoryRouter>,
  )
}

describe('Grit 변화 그래프 빈 상태 문구', () => {
  it('기록이 전혀 없으면 "운동을 기록하면" 안내를 보여준다', async () => {
    renderGrit()
    expect(await screen.findByText('운동을 기록하면 여기에 그릿 변화가 그려져요.')).toBeInTheDocument()
  })

  it('첫 운동 당일(점 1개)에는 "내일부터 그려져요"라고 안내한다', async () => {
    await workoutOn(0)
    renderGrit()
    expect(await screen.findByText('내일부터 그릿 변화가 여기에 그려져요.')).toBeInTheDocument()
    expect(screen.queryByText('운동을 기록하면 여기에 그릿 변화가 그려져요.')).not.toBeInTheDocument()
  })

  it('이틀 이상 쌓이면 안내 대신 그래프를 그린다', async () => {
    await workoutOn(1)
    await workoutOn(0)
    renderGrit()
    // 세션 로딩(useLiveQuery)이 끝나면 안내 문구가 사라지고 그래프가 그려진다
    await waitFor(() => expect(screen.queryByText(/여기에 그릿 변화가 그려져요/)).not.toBeInTheDocument())
  })
})
