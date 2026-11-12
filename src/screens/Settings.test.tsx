import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Settings from './Settings'
import AppDialog from '../components/AppDialog'
import { clearDialogs } from '../lib/dialog'
import * as refresh from '../lib/refresh'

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
  registerPlugin: () => ({}), // localSnapshot 등이 쓴다 — 이 화면 테스트에선 호출되지 않음
}))
import { isDriveAvailable, isDriveConnected, getDriveAccount, preloadGis } from '../lib/googleAuth'
import { listDriveBackups } from '../lib/driveBackup'
import { downloadBackupFile } from '../lib/exportFile'

beforeEach(async () => {
  cleanup()
  clearDialogs() // 이전 테스트에서 남은 다이얼로그 큐 비우기
  platform.native = false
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
      <AppDialog />
    </MemoryRouter>,
  )
}

describe('Settings privacy and support', () => {
  it('opens the bundled policy with a return path even without AI support', async () => {
    renderSettings()
    const entry = await screen.findByRole('button', { name: '개인정보처리방침' })
    fireEvent.click(entry)
    expect(screen.getByTitle('개인정보처리방침')).toHaveAttribute('src', '/privacy.html')
    fireEvent.click(screen.getByRole('button', { name: '설정으로 돌아가기' }))
    expect(screen.queryByTitle('개인정보처리방침')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '개인정보처리방침' })).toHaveFocus()
  })
  it('offers the existing support email without attaching private data', async () => {
    renderSettings()
    fireEvent.click(await screen.findByRole('button', { name: '문의 및 지원' }))
    expect(screen.getByRole('link', { name: 'sj1119b00@gmail.com' })).toHaveAttribute('href', 'mailto:sj1119b00@gmail.com')
    expect(screen.getByTitle('문의 및 지원')).toHaveAttribute('src', '/support.html')
    fireEvent.click(screen.getByRole('button', { name: '설정으로 돌아가기' }))
    expect(screen.queryByTitle('문의 및 지원')).not.toBeInTheDocument()
  })
})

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
    const btn = await screen.findByRole('switch', { name: '무게·횟수 추천 받기' })
    expect(btn).toHaveAttribute('aria-checked', 'true') // 기본 켜짐(스위치)
    fireEvent.click(btn)
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.suggestWeight).toBe(false)
    })
  })

  it('체성분 입력을 켜면 항목 칩이 보이고 bodyLogEnabled가 저장된다', async () => {
    renderSettings()
    fireEvent.click(await screen.findByRole('switch', { name: '운동 시작 시 체성분 입력' }))
    expect(await screen.findByText('몸무게')).toBeInTheDocument()
    expect(screen.getByText('체지방')).toBeInTheDocument()
    await waitFor(async () => {
      const s = await db.settings.get(1)
      expect(s?.bodyLogEnabled).toBe(true)
    })
  })
})

// 화면은 기본값으로 먼저 그려지고 저장값은 비동기로 온다 — 그 사이에 누른 토글이
// 늦게 온 저장값에 덮이거나, 기본값 전체를 저장해 다른 설정을 지우면 안 된다.
describe('Settings 불러오기 전 토글', () => {
  it('저장값을 읽기 전에 눌러도 누른 값이 남고 다른 설정은 그대로다', async () => {
    const stored = await db.settings.get(1)
    await db.settings.put({ ...stored!, id: 1, defaultRestSeconds: 150, goal: 'strength' })
    renderSettings()
    fireEvent.click(screen.getByRole('switch', { name: '운동 시작 시 체성분 입력' })) // 첫 렌더 직후, 불러오기 전
    await waitFor(async () => expect((await db.settings.get(1))?.bodyLogEnabled).toBe(true))
    const saved = await db.settings.get(1)
    expect(saved).toMatchObject({ defaultRestSeconds: 150, goal: 'strength' })
    await new Promise((r) => setTimeout(r, 50)) // 늦게 온 저장값이 화면을 되돌리지 않는지
    expect(screen.getByRole('switch', { name: '운동 시작 시 체성분 입력' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('몸무게')).toBeInTheDocument()
  })
})

// 네이티브는 자산이 앱에 박혀 있어 "네트워크에서 최신 버전"을 받아올 수 없다 —
// 할 수 없는 일을 약속하면 안 된다(할 수 있는 건 화면 다시 불러오기).
describe('Settings 완전 새로고침 문구', () => {
  it('웹에선 업데이트를 받아온다고 안내한다', async () => {
    renderSettings()
    await screen.findByText('완전 새로고침')
    expect(screen.getByText(/업데이트가 바로 안 보일 때/)).toBeInTheDocument()
  })

  it('네이티브에선 업데이트를 받아온다고 하지 않는다', async () => {
    platform.native = true
    renderSettings()
    await screen.findByText('완전 새로고침')
    expect(screen.queryByText(/업데이트가 바로 안 보일 때/)).not.toBeInTheDocument()
    expect(screen.getByText(/화면이 이상할 때/)).toBeInTheDocument()
    expect(screen.getByText(/운동 기록은 유지돼요/)).toBeInTheDocument()
  })
})

describe('Settings 데이터 옮기기 - 복사하기', () => {
  it('복사하기를 누르면 클립보드에 백업 JSON이 쓰이고 마지막 백업 표시가 갱신된다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })

    renderSettings()
    // 마지막 백업 상태는 패널을 펼치지 않아도 행의 값 칸에 보인다
    const row = (await screen.findByText('데이터 내보내기')).closest('button')!
    expect(within(row).getByText('아직 안 함')).toBeInTheDocument()
    fireEvent.click(row) // 패널 펼치기
    fireEvent.click(await screen.findByText('복사하기'))

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const json = writeText.mock.calls[0][0] as string
    expect(JSON.parse(json)).toHaveProperty('routines')
    // 완료 알림 시트를 확인하고 닫는다
    expect(await screen.findByText('기록을 복사했어요')).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    await waitFor(() => expect(within(row).getByText('오늘')).toBeInTheDocument())
    vi.unstubAllGlobals()
  })

  // 내보내기가 조용히 죽으면 사용자는 백업했다고 믿는다 — 실패는 반드시 알린다.
  it('파일 내보내기가 실패하면 알려준다', async () => {
    vi.mocked(downloadBackupFile).mockResolvedValueOnce('failed')

    renderSettings()
    fireEvent.click(await screen.findByText('데이터 내보내기'))
    fireEvent.click(await screen.findByText('파일 내보내기'))

    expect(await screen.findByText('내보내기를 못 했어요')).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인')) // 알림 시트 닫기
    expect(within(screen.getByText('데이터 내보내기').closest('button')!).getByText('아직 안 함')).toBeInTheDocument()
  })

  it('공유 시트를 그냥 닫으면(취소) 아무 말도 하지 않는다', async () => {
    vi.mocked(downloadBackupFile).mockResolvedValueOnce('canceled')

    renderSettings()
    fireEvent.click(await screen.findByText('데이터 내보내기'))
    fireEvent.click(await screen.findByText('파일 내보내기'))

    await waitFor(() => expect(downloadBackupFile).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0)) // 결과 처리 마이크로태스크 소진
    expect(document.querySelector('.sheet')).toBeNull() // 알림 시트가 뜨지 않는다
  })

  it('백업 JSON을 붙여넣고 가져오면 백업이 합쳐진다', async () => {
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
    fireEvent.click(await screen.findByText('합치기')) // 확인 시트에서 합치기

    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const s = (await db.sessions.toArray())[0]
    expect(s.note).toBe('옮김')
    fireEvent.click(await screen.findByText('확인')) // 완료 알림 닫기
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
    const row = (await screen.findByText('자동 저장')).closest('button')!
    expect(within(row).getByText('아직 안 함')).toBeInTheDocument() // 값 칸 = 마지막 자동 저장
    fireEvent.click(row)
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

// 언어·단위 변경: 확인창 승인 시에만 저장 + 새로고침(취소는 아무 일도 안 함)
describe('Settings 앱 섹션 - 언어·단위', () => {
  it('언어 행: 펼쳐서 English 선택 → 확인창 승인 → en 저장 + 새로고침', async () => {
    const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
    reload.mockClear() // 이전 테스트의 호출 기록이 같은 spy에 남아있을 수 있어 비운다
    renderSettings()
    fireEvent.click(await screen.findByText('언어 / Language'))
    fireEvent.click(await screen.findByRole('tab', { name: 'English' }))
    fireEvent.click(await screen.findByText('바꾸기'))
    await waitFor(() => expect(localStorage.getItem('health:lang')).toBe('en'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('언어 행: 같은 값(시스템 기본값) 다시 선택 → 확인창 없이 아무 일도 없음', async () => {
    const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
    reload.mockClear()
    renderSettings()
    fireEvent.click(await screen.findByText('언어 / Language'))
    fireEvent.click(await screen.findByRole('tab', { name: '시스템 기본값' }))
    expect(screen.queryByText('바꾸기')).toBeNull()
    expect(localStorage.getItem('health:lang')).toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })

  it('단위 행: 확인창 승인 → lb 저장 + 새로고침', async () => {
    const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
    reload.mockClear()
    renderSettings()
    fireEvent.click(await screen.findByText('무게 단위'))
    fireEvent.click(await screen.findByText('바꾸기'))
    await waitFor(() => expect(localStorage.getItem('health:unit')).toBe('lb'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('확인창 취소 → 저장·새로고침 없음', async () => {
    const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
    reload.mockClear()
    renderSettings()
    fireEvent.click(await screen.findByText('언어 / Language'))
    fireEvent.click(await screen.findByRole('tab', { name: 'English' }))
    fireEvent.click(await screen.findByText('취소'))
    await waitFor(() => expect(screen.queryByText('바꾸기')).toBeNull())
    expect(localStorage.getItem('health:lang')).toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })
})
