import { describe, it, expect, vi, afterEach } from 'vitest'
import { requestPersistentStorage } from './persist'

afterEach(() => { vi.unstubAllGlobals() })

describe('requestPersistentStorage', () => {
  it('storage API가 없어도 throw하지 않는다', async () => {
    vi.stubGlobal('navigator', {})
    await expect(requestPersistentStorage()).resolves.toBeUndefined()
  })

  it('이미 영속(persisted=true)이면 persist를 부르지 않는다', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persisted: vi.fn().mockResolvedValue(true), persist } })
    await requestPersistentStorage()
    expect(persist).not.toHaveBeenCalled()
  })

  it('아직 영속이 아니면 persist를 부른다', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persisted: vi.fn().mockResolvedValue(false), persist } })
    await requestPersistentStorage()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('persist가 throw해도 조용히 넘어간다', async () => {
    vi.stubGlobal('navigator', {
      storage: { persisted: vi.fn().mockResolvedValue(false), persist: vi.fn().mockRejectedValue(new Error('x')) },
    })
    await expect(requestPersistentStorage()).resolves.toBeUndefined()
  })
})
