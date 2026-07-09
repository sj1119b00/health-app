import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  uploadAppDataFile, listAppDataFiles, downloadAppDataFile, deleteAppDataFile,
  getDriveUser, DriveApiError,
} from './driveApi'

const fetchMock = vi.fn()
beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset() })
afterEach(() => vi.unstubAllGlobals())

const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))

describe('driveApi', () => {
  it('업로드: multipart POST, appDataFolder 부모, fileId 반환', async () => {
    fetchMock.mockReturnValueOnce(ok({ id: 'file-1' }))
    const id = await uploadAppDataFile('tok', 'fitmate-backup-x.enc', '{"e":1}')
    expect(id).toBe('file-1')
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/upload/drive/v3/files?uploadType=multipart')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer tok')
    expect(String(init.headers['Content-Type'])).toContain('multipart/related')
    expect(String(init.body)).toContain('"parents":["appDataFolder"]')
    expect(String(init.body)).toContain('{"e":1}')
  })

  it('목록: spaces=appDataFolder, 이름 내림차순', async () => {
    fetchMock.mockReturnValueOnce(ok({ files: [{ id: 'a', name: 'n1', size: '120', createdTime: 't' }] }))
    const files = await listAppDataFiles('tok')
    expect(files).toEqual([{ id: 'a', name: 'n1', size: 120, createdTime: 't' }])
    const [url] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('spaces=appDataFolder')
    expect(String(url)).toContain('orderBy=name+desc')
  })

  it('다운로드: alt=media 텍스트', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response('내용', { status: 200 })))
    expect(await downloadAppDataFile('tok', 'a')).toBe('내용')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/files/a?alt=media')
  })

  it('삭제: DELETE', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response(null, { status: 204 })))
    await deleteAppDataFile('tok', 'a')
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
  })

  it('계정 조회: about.get', async () => {
    fetchMock.mockReturnValueOnce(ok({ user: { emailAddress: 'u@gmail.com' } }))
    expect(await getDriveUser('tok')).toEqual({ email: 'u@gmail.com' })
  })

  it('실패 응답은 status를 담은 DriveApiError', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response('The user has exceeded their Drive storageQuotaExceeded', { status: 403 })))
    await expect(listAppDataFiles('tok')).rejects.toMatchObject({ status: 403 })
    await expect(async () => { fetchMock.mockReturnValueOnce(Promise.resolve(new Response('x', { status: 401 }))); await listAppDataFiles('tok') })
      .rejects.toBeInstanceOf(DriveApiError)
  })
})
