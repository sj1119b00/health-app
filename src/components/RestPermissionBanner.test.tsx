import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import RestPermissionBanner from './RestPermissionBanner'

let platform = 'web'
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => platform, isNativePlatform: () => platform !== 'web' },
  registerPlugin: () => ({}),
}))
vi.mock('../lib/restTimerNative', () => ({
  hasExactAlarmPermission: vi.fn(async () => true),
  requestExactAlarmPermission: vi.fn(async () => {}),
}))
vi.mock('../lib/restOverlayNative', () => ({
  hasOverlayPermission: vi.fn(async () => true),
  requestOverlayPermission: vi.fn(async () => {}),
}))
import { hasExactAlarmPermission, requestExactAlarmPermission } from '../lib/restTimerNative'
import { hasOverlayPermission } from '../lib/restOverlayNative'

const ALARM = /휴식 끝나면 제때/
const OVERLAY = /타이머를 화면 위에/

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
  platform = 'android'
  vi.mocked(hasExactAlarmPermission).mockResolvedValue(true)
  vi.mocked(hasOverlayPermission).mockResolvedValue(true)
})

describe('RestPermissionBanner — 한 번에 하나씩', () => {
  it('둘 다 켜져 있으면 아무것도 안 보인다', async () => {
    const { container } = render(<RestPermissionBanner />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  // 둘 다 꺼져 있어도 배너를 두 개 쌓지 않는다 — 더 중요한 알람을 먼저.
  it('둘 다 꺼져 있으면 알람 배너만 보인다', async () => {
    vi.mocked(hasExactAlarmPermission).mockResolvedValue(false)
    vi.mocked(hasOverlayPermission).mockResolvedValue(false)
    render(<RestPermissionBanner />)
    expect(await screen.findByText(ALARM)).toBeInTheDocument()
    expect(screen.queryByText(OVERLAY)).not.toBeInTheDocument()
  })

  // 페르소나 시뮬 11/22: 닫으면 곧바로 다음 안내가 뜨고, 운동할 때마다 다시 떠서 매번 두 번 닫아야 했다.
  it('알람 배너를 닫으면 이번 운동엔 더 안 뜨고, 다음 운동에 오버레이 배너가 하나만 나온다', async () => {
    vi.mocked(hasExactAlarmPermission).mockResolvedValue(false)
    vi.mocked(hasOverlayPermission).mockResolvedValue(false)
    const { container } = render(<RestPermissionBanner />)
    fireEvent.click(await screen.findByLabelText('안내 닫기'))
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    cleanup()
    render(<RestPermissionBanner />) // 다음 운동
    expect(await screen.findByText(OVERLAY)).toBeInTheDocument()
    expect(screen.queryByText(ALARM)).not.toBeInTheDocument()
  })

  it('둘 다 닫으면 14일 동안 다시 안 뜨고, 그 뒤엔 다시 알려준다', async () => {
    vi.mocked(hasExactAlarmPermission).mockResolvedValue(false)
    vi.mocked(hasOverlayPermission).mockResolvedValue(false)
    render(<RestPermissionBanner />)
    fireEvent.click(await screen.findByLabelText('안내 닫기'))
    cleanup()
    render(<RestPermissionBanner />)
    fireEvent.click(await screen.findByLabelText('안내 닫기'))
    cleanup()
    const { container } = render(<RestPermissionBanner />)
    await new Promise((r) => setTimeout(r, 0))
    expect(container).toBeEmptyDOMElement()
    cleanup()
    // 15일 전에 닫은 것으로 되돌리면 다시 알람 안내부터
    const old = String(Date.now() - 15 * 86400000)
    localStorage.setItem('gritset.bannerSnooze.restAlarm.v1', old)
    localStorage.setItem('gritset.bannerSnooze.overlay.v1', old)
    render(<RestPermissionBanner />)
    expect(await screen.findByText(ALARM)).toBeInTheDocument()
  })

  it('알람이 이미 켜져 있으면 오버레이 배너로 바로 넘어간다', async () => {
    vi.mocked(hasOverlayPermission).mockResolvedValue(false)
    render(<RestPermissionBanner />)
    expect(await screen.findByText(OVERLAY)).toBeInTheDocument()
    expect(screen.queryByText(ALARM)).not.toBeInTheDocument()
  })

  it('켜기를 누르면 설정 화면을 띄운다', async () => {
    vi.mocked(hasExactAlarmPermission).mockResolvedValue(false)
    render(<RestPermissionBanner />)
    fireEvent.click(await screen.findByText('켜기'))
    await waitFor(() => expect(requestExactAlarmPermission).toHaveBeenCalled())
  })

  it('웹에선 아무것도 안 보인다', async () => {
    platform = 'web'
    vi.mocked(hasExactAlarmPermission).mockResolvedValue(true) // 웹은 물어볼 게 없음
    vi.mocked(hasOverlayPermission).mockResolvedValue(false)
    const { container } = render(<RestPermissionBanner />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
