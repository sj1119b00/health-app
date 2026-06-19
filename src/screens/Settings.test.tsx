import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Settings from './Settings'

beforeEach(async () => {
  cleanup()
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderSettings(initial = '/settings') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route path="/settings" element={<Settings />} />
        <Route path="/settings/:section" element={<Settings />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Settings 섹션 메뉴', () => {
  it('첫 화면은 세 섹션 메뉴를 보여주고, 누르면 그 섹션으로 들어간다', async () => {
    renderSettings()
    expect(await screen.findByText(/개인 설정/)).toBeInTheDocument()
    expect(screen.getByText(/^💾 데이터$/)).toBeInTheDocument()
    fireEvent.click(screen.getByText(/^💾 데이터$/))
    // 데이터 섹션 안의 항목이 보인다
    expect(await screen.findByText(/데이터 내보내기/)).toBeInTheDocument()
    expect(await screen.findByText(/데이터 불러오기/)).toBeInTheDocument()
  })

  it('AI로 루틴 가져오기는 개인 설정(루틴 관리 옆)에 있다', async () => {
    renderSettings('/settings/personal')
    expect(await screen.findByText('🤖 AI로 루틴 가져오기')).toBeInTheDocument()
  })
})

describe('Settings 데이터 옮기기 - 복사하기', () => {
  it('복사하기를 누르면 클립보드에 백업 JSON이 쓰이고 마지막 백업 표시가 갱신된다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    vi.spyOn(window, 'alert').mockImplementation(() => {})

    renderSettings('/settings/data')
    fireEvent.click(await screen.findByText(/데이터 내보내기/)) // 패널 펼치기
    expect(await screen.findByText(/마지막 백업: 아직 안 함/)).toBeInTheDocument()

    fireEvent.click(screen.getByText('복사하기'))

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const json = writeText.mock.calls[0][0] as string
    expect(JSON.parse(json)).toHaveProperty('routines')
    await waitFor(() => expect(screen.getByText(/마지막 백업: 오늘/)).toBeInTheDocument())
    vi.unstubAllGlobals()
  })

  it('백업 JSON을 붙여넣고 가져오면 전체 교체된다', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    const backup = JSON.stringify({
      version: 1, exercises: [], routines: [],
      sessions: [{ routineId: 0, date: '2026-06-01T00:00:00.000Z', entries: [], note: '옮김' }],
      settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }],
    })

    renderSettings('/settings/data')
    fireEvent.click(await screen.findByText(/데이터 불러오기/)) // 패널 펼치기
    const ta = await screen.findByPlaceholderText(/백업 JSON 붙여넣기/)
    fireEvent.change(ta, { target: { value: backup } })
    fireEvent.click(screen.getByText('붙여넣기로 가져오기'))

    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const s = (await db.sessions.toArray())[0]
    expect(s.note).toBe('옮김')
  })
})
