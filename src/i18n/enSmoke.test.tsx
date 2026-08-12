import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import { clearDialogs } from '../lib/dialog'
import AppDialog from '../components/AppDialog'
import Settings from '../screens/Settings'
import Routines from '../screens/Routines'
import Home from '../screens/Home'
import History from '../screens/History'

// Settings 화면이 마운트 시 건드리는 모듈들 — Settings.test.tsx와 동일한 목(mock).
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
const platform = vi.hoisted(() => ({ native: false }))
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => platform.native,
    getPlatform: () => (platform.native ? 'android' : 'web'),
  },
  registerPlugin: () => ({}),
}))

// 대표 화면을 영어로 렌더해 "한국어가 눈에 보이는" 회귀를 잡는 스모크.
// (정적 스캔이 소스를 지키고, 이건 렌더 결과를 지킨다 — 이중 방어)
async function assertNoKorean(container: HTMLElement) {
  await new Promise((r) => setTimeout(r, 50)) // getSettings 등 초기 비동기 로드 대기
  expect(container.textContent!.length).toBeGreaterThan(20) // 빈 렌더 공허 통과 방지 하한
  expect(container.textContent).not.toMatch(/[가-힣]/)
}

describe('영어 모드 스모크', () => {
  beforeEach(async () => {
    cleanup()
    clearDialogs()
    platform.native = false
    localStorage.clear()
    localStorage.setItem('health:lang', 'en')
    localStorage.setItem('health:tour:app-guide', '1') // Home 가이드 게이트 통과
    localStorage.setItem('health:tour:home', '1')
    localStorage.setItem('health:tour:history', '1')
    await db.delete(); await db.open()
    await ensureSettings(); await ensureDefaultExercises()
  })

  it('설정 화면', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes><Route path="/settings" element={<Settings />} /></Routes>
        <AppDialog />
      </MemoryRouter>,
    )
    await assertNoKorean(container)
  })

  it('루틴 화면(빈 상태)', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/routines']}>
        <Routes>
          <Route path="/routines" element={<Routines />} />
          <Route path="/routine/:id" element={<div>edit</div>} />
          <Route path="/routine/new" element={<div>new</div>} />
          <Route path="/recommended" element={<div>rec</div>} />
        </Routes>
      </MemoryRouter>,
    )
    await assertNoKorean(container)
  })

  it('홈 화면(빈 상태)', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/language" element={<div>lang-screen</div>} />
          <Route path="/guide" element={<div>guide-screen</div>} />
        </Routes>
      </MemoryRouter>,
    )
    await assertNoKorean(container)
  })

  it('기록 화면(빈 상태)', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/history']}>
        <Routes><Route path="/history" element={<History />} /></Routes>
        <AppDialog />
      </MemoryRouter>,
    )
    await assertNoKorean(container)
  })
})
