import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
}))
vi.mock('./driveApi', () => ({
  getDriveUser: vi.fn(async () => ({ email: 'user@gmail.com' })),
}))
vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id.apps.googleusercontent.com')

import { requestDriveToken, connectDrive, disconnectDrive, isDriveConnected, getDriveAccount } from './googleAuth'

// GIS 전역 모킹: requestAccessToken이 즉시 콜백을 부른다
function stubGis(result: { access_token?: string; expires_in?: number; error?: string }) {
  ;(window as unknown as Record<string, unknown>).google = {
    accounts: { oauth2: {
      initTokenClient: (cfg: { callback: (r: unknown) => void }) => ({
        requestAccessToken: () => cfg.callback(result),
      }),
      revoke: vi.fn(),
    } },
  }
}

describe('googleAuth', () => {
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks() })

  it('토큰 발급 성공 시 캐시하고, 두 번째 호출은 팝업 없이 캐시를 쓴다', async () => {
    stubGis({ access_token: 'tok-1', expires_in: 3600 })
    expect(await requestDriveToken({ silent: true })).toBe('tok-1')
    delete (window as unknown as Record<string, unknown>).google // GIS 없어도
    expect(await requestDriveToken({ silent: true })).toBe('tok-1') // 캐시 히트
  })

  it('발급 실패(에러 콜백)면 null', async () => {
    stubGis({ error: 'interaction_required' })
    expect(await requestDriveToken({ silent: true })).toBeNull()
  })

  it('connectDrive: 토큰+계정 이메일 저장', async () => {
    stubGis({ access_token: 'tok-2', expires_in: 3600 })
    expect(await connectDrive()).toEqual({ email: 'user@gmail.com' })
    expect(isDriveConnected()).toBe(true)
    expect(getDriveAccount()).toBe('user@gmail.com')
  })

  it('disconnectDrive: 로컬 상태 삭제', async () => {
    stubGis({ access_token: 'tok-3', expires_in: 3600 })
    await connectDrive()
    await disconnectDrive()
    expect(isDriveConnected()).toBe(false)
    stubGis({ error: 'x' })
    expect(await requestDriveToken({ silent: true })).toBeNull() // 캐시도 삭제 확인
  })
})
