// Regression: ISSUE-001 — 붙여넣기·파일 불러오기가 폰에만 있는 기록을 지웠다
// Found by /qa on 2026-07-18
// Report: .gstack/qa-reports/qa-report-fitmate-2026-07-18.md
//
// 원인: Settings의 붙여넣기 경로가 importAllSafely(전체 clear 후 교체)를 불렀다.
// 드라이브 복원만 mergeBackupSafely(합치기)를 쓰고 있었다.
//
// 기존 테스트('백업 JSON을 붙여넣고 가져오면 전체 교체된다')는 빈 DB에서 시작해
// 교체든 합치기든 결과가 같아 이 버그를 잡지 못했다. 이 테스트는 폰에 이미
// 기록이 있는 상태 — 버그가 실제로 터지던 조건 — 에서 시작한다.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Settings from './Settings'
import AppDialog from '../components/AppDialog'
import { clearDialogs } from '../lib/dialog'

vi.mock('../lib/googleAuth', () => ({
  isDriveAvailable: vi.fn(() => false),
  isDriveConnected: vi.fn(() => false),
  getDriveAccount: vi.fn(() => null as string | null),
  connectDrive: vi.fn(async () => null),
  disconnectDrive: vi.fn(async () => {}),
  preloadGis: vi.fn(),
}))
vi.mock('../lib/driveBackup', () => ({
  uploadDriveBackup: vi.fn(async () => true),
  listDriveBackups: vi.fn(async () => []),
  downloadDriveBackup: vi.fn(async () => '{}'),
}))
vi.mock('../lib/exportFile', () => ({
  downloadBackupFile: vi.fn(async () => 'downloaded' as const),
}))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
  registerPlugin: () => ({}),
}))

beforeEach(async () => {
  cleanup()
  clearDialogs() // 이전 테스트에서 남은 다이얼로그 큐 비우기
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes><Route path="/settings" element={<Settings />} /></Routes>
      <AppDialog />
    </MemoryRouter>,
  )
}

/** 폰에만 있는 기록(백업보다 나중에 한 운동)을 하나 넣어 둔다. */
async function seedPhoneOnlySession() {
  await db.sessions.add({
    routineId: 0,
    date: '2026-07-10T00:00:00.000Z',
    entries: [],
    note: '폰에만 있는 기록',
  } as never)
}

describe('ISSUE-001 회귀: 붙여넣기 불러오기는 폰 기록을 지우지 않는다', () => {
  it('옛 백업을 붙여넣어도 백업에 없는 폰 기록이 남아 있다', async () => {
    await seedPhoneOnlySession()

    // 백업은 폰 기록보다 앞선 시점 것 하나만 담고 있다(= 옛 백업).
    const backup = JSON.stringify({
      version: 1, exercises: [], routines: [],
      sessions: [{ routineId: 0, date: '2026-06-01T00:00:00.000Z', entries: [], note: '백업에만 있는 기록' }],
      settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }],
    })

    renderSettings()
    fireEvent.click(await screen.findByText('데이터 불러오기'))
    const ta = await screen.findByPlaceholderText(/백업 JSON 붙여넣기/)
    fireEvent.change(ta, { target: { value: backup } })
    fireEvent.click(screen.getByText('붙여넣기로 가져오기'))
    fireEvent.click(await screen.findByText('합치기')) // 확인 시트에서 합치기

    // 합치기: 폰 기록 1개 + 백업에만 있던 기록 1개 = 2개.
    // 교체였다면 1개('백업에만 있는 기록')만 남고 폰 기록이 사라진다.
    await waitFor(async () => { expect(await db.sessions.count()).toBe(2) })
    const notes = (await db.sessions.toArray()).map((s) => s.note).sort()
    expect(notes).toEqual(['백업에만 있는 기록', '폰에만 있는 기록'].sort())
  })

  it('같은 백업을 두 번 불러와도 기록이 중복되지 않는다', async () => {
    const backup = JSON.stringify({
      version: 1, exercises: [], routines: [],
      sessions: [{ routineId: 0, date: '2026-06-01T00:00:00.000Z', entries: [], note: '한 번만' }],
      settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }],
    })

    renderSettings()
    fireEvent.click(await screen.findByText('데이터 불러오기'))
    const ta = await screen.findByPlaceholderText(/백업 JSON 붙여넣기/)

    fireEvent.change(ta, { target: { value: backup } })
    fireEvent.click(screen.getByText('붙여넣기로 가져오기'))
    fireEvent.click(await screen.findByText('합치기')) // 확인 시트에서 합치기
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    fireEvent.click(await screen.findByText('확인')) // 완료 알림 닫기

    fireEvent.change(ta, { target: { value: backup } })
    fireEvent.click(screen.getByText('붙여넣기로 가져오기'))
    fireEvent.click(await screen.findByText('합치기'))
    // 합치기 완료(새 기록 없음 알림)까지 기다린 뒤 중복이 없는지 확인
    expect(await screen.findByText('가져올 새 기록이 없어요')).toBeInTheDocument()
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
  })
})
