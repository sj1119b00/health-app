// Drive v3 REST 최소 클라이언트 (appDataFolder 전용, fetch 기반 — SDK 없음)

import { t } from '../i18n'

export interface DriveFile { id: string; name: string; size: number; createdTime: string }

export class DriveApiError extends Error {
  // 명시 필드 (파라미터 프로퍼티는 erasableSyntaxOnly에서 금지)
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'

async function checkOk(res: Response): Promise<Response> {
  if (!res.ok) throw new DriveApiError(res.status, await res.text().catch(() => `HTTP ${res.status}`))
  return res
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

/** 암호화 봉투를 appDataFolder에 새 파일로 올린다 (≤5MB multipart — 우리 페이로드는 수백 KB). */
export async function uploadAppDataFile(token: string, name: string, content: string): Promise<string> {
  const boundary = 'fitmate-envelope'
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify({ name, parents: ['appDataFolder'] }),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n')
  const res = await checkOk(await fetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { ...auth(token), 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  }))
  return ((await res.json()) as { id: string }).id
}

export async function listAppDataFiles(token: string): Promise<DriveFile[]> {
  const q = new URLSearchParams({
    spaces: 'appDataFolder',
    fields: 'files(id,name,size,createdTime)',
    orderBy: 'name desc', // 파일명이 시각이라 이름 내림차순 = 최신 먼저
    pageSize: '20',
  })
  const res = await checkOk(await fetch(`${API}/files?${q}`, { headers: auth(token) }))
  const json = (await res.json()) as { files?: { id: string; name: string; size?: string; createdTime?: string }[] }
  return (json.files ?? []).map((f) => ({ id: f.id, name: f.name, size: Number(f.size ?? 0), createdTime: f.createdTime ?? '' }))
}

export async function downloadAppDataFile(token: string, id: string): Promise<string> {
  const res = await checkOk(await fetch(`${API}/files/${id}?alt=media`, { headers: auth(token) }))
  return res.text()
}

export async function deleteAppDataFile(token: string, id: string): Promise<void> {
  await checkOk(await fetch(`${API}/files/${id}`, { method: 'DELETE', headers: auth(token) }))
}

/** 연결된 계정 표시용 — drive.appdata 스코프로도 about.get의 user 필드는 읽힌다. */
export async function getDriveUser(token: string): Promise<{ email: string }> {
  const res = await checkOk(await fetch(`${API}/about?fields=user(emailAddress)`, { headers: auth(token) }))
  const json = (await res.json()) as { user?: { emailAddress?: string } }
  return { email: json.user?.emailAddress ?? t('drive.unknownAccount') }
}
