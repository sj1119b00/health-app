import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Settings from './Settings'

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
import { isDriveAvailable, isDriveConnected, getDriveAccount, preloadGis } from '../lib/googleAuth'
import { listDriveBackups } from '../lib/driveBackup'

beforeEach(async () => {
  cleanup()
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes>
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Settings 단일 페이지', () => {
  it('운동·프로필·데이터·앱이 한 화면에 다 보인다(허브 없음)', async () => {
    renderSettings()
    expect(await screen.findByText('훈련 목표')).toBeInTheDocument()
    expect(screen.getByText('기본 휴식 시간')).toBeInTheDocument()
    expect(screen.getByText('무게·횟수 추천 받기')).toBeInTheDocument()
    expect(screen.getByText('신체정보')).toBeInTheDocument()
    expect(screen.getByText('데이터 내보내기')).toBeInTheDocument()
    expect(screen.getByText('데이터 불러오기')).toBeInTheDocument()
    expect(screen.getByText('완전 새로고침')).toBeInTheDocument()
  })

  it('기능 진입점(루틴 관리·1RM·체성분 기록·사용 설명서)은 더 이상 없다', async () => {
    renderSettings()
    await screen.findByText('훈련 목표')
    expect(screen.queryByText(/루틴 관리/)).toBeNull()
    expect(screen.queryByText(/AI로 루틴 가져오기/)).toBeNull()
    expect(screen.queryByText(/운동별 1RM/)).toBeNull()
    expect(screen.queryByText(/체성분 기록/)).toBeNull()
    expect(screen.queryByText(/사용 설명서/)).toBeNull()
  })

  it('훈련 목표를 바꾸면 즉시 저장된다', async () => {
    renderSettings()
    fireEvent.click(await screen.findByText('훈련 목표')) // 펼치기
    fireEvent.click(await screen.findByText('근력'))
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.goal).toBe('strength')
    })
  })
})

describe('Settings 무게추천·체성분 토글', () => {
  it('무게 추천 받기를 끄면 suggestWeight=false로 저장된다', async () => {
    renderSettings()
    const btn = (await screen.findByText('무게·횟수 추천 받기')).closest('button')!
    expect(btn).toHaveAttribute('aria-pressed', 'true') // 기본 켜짐(스위치)
    fireEvent.click(btn)
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.suggestWeight).toBe(false)
    })
  })

  it('체성분 입력을 켜면 항목 칩이 보이고 bodyLogEnabled가 저장된다', async () => {
    renderSettings()
    fireEvent.click(await screen.findByText('운동 시작 시 체성분 입력'))
    expect(await screen.findByText('몸무게')).toBeInTheDocument()
    expect(screen.getByText('체지방')).toBeInTheDocument()
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.bodyLogEnabled).toBe(true)
    })
  })
})

describe('Settings 데이터 옮기기 - 복사하기', () => {
  it('복사하기를 누르면 클립보드에 백업 JSON이 쓰이고 마지막 백업 표시가 갱신된다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    vi.spyOn(window, 'alert').mockImplementation(() => {})

    renderSettings()
    // 마지막 백업 상태는 패널을 펼치지 않아도 행 부제로 보인다
    expect(await screen.findByText(/마지막 백업: 아직 안 함/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('데이터 내보내기')) // 패널 펼치기
    fireEvent.click(await screen.findByText('복사하기'))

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

    renderSettings()
    fireEvent.click(await screen.findByText('데이터 불러오기')) // 패널 펼치기
    const ta = await screen.findByPlaceholderText(/백업 JSON 붙여넣기/)
    fireEvent.change(ta, { target: { value: backup } })
    fireEvent.click(screen.getByText('붙여넣기로 가져오기'))

    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const s = (await db.sessions.toArray())[0]
    expect(s.note).toBe('옮김')
  })
})

describe('Settings 자동 저장 상태 행 (안드로이드 전용)', () => {
  it('웹에서는 자동 저장 행이 안 보인다', async () => {
    renderSettings()
    await screen.findByText('데이터 내보내기')
    expect(screen.queryByText('자동 저장')).not.toBeInTheDocument()
  })

  it('안드로이드에서는 자동 저장 상태 행이 보인다', async () => {
    const spy = vi.spyOn(await import('../lib/localSnapshot'), 'isLocalSnapshotSupported').mockReturnValue(true)
    renderSettings()
    expect(await screen.findByText('자동 저장')).toBeInTheDocument()
    expect(screen.getByText(/마지막 자동 저장/)).toBeInTheDocument()
    spy.mockRestore()
  })
})

describe('Settings 구글 드라이브 백업 행', () => {
  it('드라이브 미연동: 연결 버튼이 보인다', async () => {
    vi.mocked(isDriveAvailable).mockReturnValue(true)
    vi.mocked(isDriveConnected).mockReturnValue(false)
    renderSettings()
    fireEvent.click(await screen.findByText('구글 드라이브 백업'))
    expect(screen.getByText('구글 계정 연결')).toBeInTheDocument()
  })

  it('드라이브 패널을 열면 GIS를 미리 불러온다(팝업 차단 방지)', async () => {
    vi.mocked(isDriveAvailable).mockReturnValue(true)
    vi.mocked(isDriveConnected).mockReturnValue(false)
    vi.mocked(preloadGis).mockClear()
    renderSettings()
    expect(preloadGis).not.toHaveBeenCalled() // 패널 열기 전엔 호출 안 함
    fireEvent.click(await screen.findByText('구글 드라이브 백업'))
    expect(preloadGis).toHaveBeenCalled()
  })

  it('드라이브 연동됨: 계정·지금 백업·복원·해제가 보인다', async () => {
    vi.mocked(isDriveAvailable).mockReturnValue(true)
    vi.mocked(isDriveConnected).mockReturnValue(true)
    vi.mocked(getDriveAccount).mockReturnValue('u@gmail.com')
    renderSettings()
    fireEvent.click(await screen.findByText('구글 드라이브 백업'))
    expect(screen.getByText(/u@gmail\.com/)).toBeInTheDocument()
    expect(screen.getByText('지금 백업')).toBeInTheDocument()
    expect(screen.getByText('백업에서 복원')).toBeInTheDocument()
    expect(screen.getByText('연결 해제')).toBeInTheDocument()
  })

  it('백업에서 복원: 백업이 여러 개여도 최신 1개만 보인다', async () => {
    vi.mocked(isDriveAvailable).mockReturnValue(true)
    vi.mocked(isDriveConnected).mockReturnValue(true)
    vi.mocked(getDriveAccount).mockReturnValue('u@gmail.com')
    vi.mocked(listDriveBackups).mockResolvedValue([
      { id: 'c', name: 'fitmate-2026-07-13.json', size: 3000, createdTime: '2026-07-13T00:00:00Z' },
      { id: 'b', name: 'fitmate-2026-07-09.json', size: 2000, createdTime: '2026-07-09T00:00:00Z' },
      { id: 'a', name: 'fitmate-2026-07-01.json', size: 1000, createdTime: '2026-07-01T00:00:00Z' },
    ])
    renderSettings()
    fireEvent.click(await screen.findByText('구글 드라이브 백업'))
    fireEvent.click(screen.getByText('백업에서 복원'))
    expect(await screen.findByText(/· 3KB$/)).toBeInTheDocument() // 최신(첫 번째)만
    expect(screen.queryByText(/· 2KB$/)).toBeNull()
    expect(screen.queryByText(/· 1KB$/)).toBeNull()
  })

  it('웹이 아니거나 클라이언트 ID가 없으면 드라이브 행이 없다', async () => {
    vi.mocked(isDriveAvailable).mockReturnValue(false)
    renderSettings()
    await screen.findByText('데이터 내보내기')
    expect(screen.queryByText('구글 드라이브 백업')).not.toBeInTheDocument()
  })
})
