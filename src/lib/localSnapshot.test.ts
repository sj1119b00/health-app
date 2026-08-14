import { describe, it, expect, vi, beforeEach } from 'vitest'

// vi.mock 팩토리는 호이스팅되어 다른 top-level 코드보다 먼저 실행되므로,
// 팩토리가 참조하는 mock 함수는 vi.hoisted로 감싸야 TDZ 에러가 안 난다.
const { writeMock, listMock, removeMock } = vi.hoisted(() => ({
  writeMock: vi.fn(async () => ({ uri: 'content://x' })),
  listMock: vi.fn(async () => ({ files: [] as string[] })),
  removeMock: vi.fn(async () => {}),
}))
let platform = 'web'

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => platform, isNativePlatform: () => platform !== 'web' },
  registerPlugin: () => ({ write: writeMock, list: listMock, remove: removeMock }),
}))

import { saveLocalSnapshot, isLocalSnapshotSupported } from './localSnapshot'
import { getSnapshotAt } from './backupStatus'

describe('saveLocalSnapshot', () => {
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); platform = 'android' })

  it('웹에서는 아무것도 안 하고 false', async () => {
    platform = 'web'
    expect(await saveLocalSnapshot('{}')).toBe(false)
    expect(writeMock).not.toHaveBeenCalled()
    expect(isLocalSnapshotSupported()).toBe(false)
  })

  it('안드로이드: 날짜 파일명으로 쓰고 성공 시각을 기록한다', async () => {
    const ok = await saveLocalSnapshot('{"version":1}', new Date(2026, 6, 8))
    expect(ok).toBe(true)
    expect(writeMock).toHaveBeenCalledWith({ fileName: 'GritSet-백업-2026-07-08.json', data: '{"version":1}' })
    expect(getSnapshotAt()).not.toBeNull()
  })

  it('보존 5개 초과분을 지운다', async () => {
    listMock.mockResolvedValueOnce({
      files: ['GritSet-백업-2026-07-01.json', 'GritSet-백업-2026-07-02.json', 'GritSet-백업-2026-07-03.json',
              'GritSet-백업-2026-07-04.json', 'GritSet-백업-2026-07-05.json', 'GritSet-백업-2026-07-08.json'],
    })
    await saveLocalSnapshot('{}', new Date(2026, 6, 8))
    expect(removeMock).toHaveBeenCalledTimes(1)
    expect(removeMock).toHaveBeenCalledWith({ fileName: 'GritSet-백업-2026-07-01.json' })
  })

  it('쓰기 실패는 조용히 false (시각 미기록)', async () => {
    writeMock.mockRejectedValueOnce(new Error('unsupported'))
    expect(await saveLocalSnapshot('{}')).toBe(false)
    expect(getSnapshotAt()).toBeNull()
  })
})
