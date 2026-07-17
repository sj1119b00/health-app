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

  it('알람 배너를 닫으면 그때 오버레이 배너가 나온다', async () => {
    vi.mocked(hasExactAlarmPermission).mockResolvedValue(false)
    vi.mocked(hasOverlayPermission).mockResolvedValue(false)
    render(<RestPermissionBanner />)
    fireEvent.click(await screen.findByLabelText('안내 닫기'))
    expect(await screen.findByText(OVERLAY)).toBeInTheDocument()
    expect(screen.queryByText(ALARM)).not.toBeInTheDocument()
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
