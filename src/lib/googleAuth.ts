import { Capacitor } from '@capacitor/core'
import { getDriveUser } from './driveApi'
import { clearDriveIssue } from './backupStatus'
import { t } from '../i18n'

// 구글 드라이브 백업용 OAuth 웹 클라이언트 ID.
// 공개값이고 승인된 도메인(health-app-coral-six.vercel.app / localhost)에서만 동작하도록
// 콘솔에서 잠겨 있어, 빌드에 그대로 박아도 안전하다. 배포 시 Vercel 환경변수 없이도 켜진다.
const DEFAULT_CLIENT_ID = '932747218484-u326efhs06bj7d21fuo9ljbt9uuhve14.apps.googleusercontent.com'
// 함수로 읽는다(모듈 최상단 상수 X): 테스트에서 vi.stubEnv가 모듈 임포트 호이스팅보다
// 나중에 실행돼, 최상단에서 한 번만 읽으면 undefined로 굳어버린다.
function getClientId(): string | undefined {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID ?? DEFAULT_CLIENT_ID
}
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const KEY_ACCOUNT = 'health:driveAccount'
const KEY_TOKEN = 'health:driveToken' // { token, exp(ms) } — 기기 로컬, 백업 미포함

interface TokenResponse { access_token?: string; expires_in?: number; error?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
interface GisOauth2 {
  initTokenClient(c: { client_id: string; scope: string; callback: (r: TokenResponse) => void }): TokenClient
  revoke(token: string, cb?: () => void): void
}
declare global { interface Window { google?: { accounts: { oauth2: GisOauth2 } } } }

let gisLoading: Promise<void> | null = null
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => { gisLoading = null; reject(new Error(t('drive.gisLoadError'))) }
    document.head.appendChild(s)
  })
  return gisLoading
}

/** v1은 웹 전용 — 네이티브(웹뷰)는 GIS가 막혀 있어 3단계에서 플러그인으로 붙인다. */
export function isDriveAvailable(): boolean {
  return !!getClientId() && !Capacitor.isNativePlatform()
}

/**
 * 연결 팝업이 사용자 탭 제스처 안에서 열리도록 GIS를 미리 불러둔다(드라이브 화면 진입 시 호출).
 * 미리 안 불러두면 첫 연결에서 loadGis 네트워크 대기 뒤에 팝업이 떠, 제스처가 소진돼
 * 브라우저가 팝업을 차단한다 — 특히 iOS 홈화면 PWA. 실패는 무시(실제 연결 때 재시도).
 */
export function preloadGis(): void {
  if (!isDriveAvailable()) return
  void loadGis().catch(() => { /* 무시 */ })
}
export function getDriveAccount(): string | null {
  try { return localStorage.getItem(KEY_ACCOUNT) } catch { return null }
}
export function isDriveConnected(): boolean { return getDriveAccount() != null }

function getCachedToken(now: Date = new Date()): string | null {
  try {
    const raw = localStorage.getItem(KEY_TOKEN)
    if (!raw) return null
    const { token, exp } = JSON.parse(raw) as { token?: string; exp?: number }
    return typeof token === 'string' && typeof exp === 'number' && now.getTime() < exp ? token : null
  } catch { return null }
}
function cacheToken(token: string, expiresInSec: number, now: Date = new Date()): void {
  try { localStorage.setItem(KEY_TOKEN, JSON.stringify({ token, exp: now.getTime() + (expiresInSec - 60) * 1000 })) } catch { /* 무시 */ }
}

/**
 * 유효한 접근 토큰 하나를 확보한다. 캐시(≈1시간) 우선.
 * silent=true는 동의창 없이 시도(prompt: '') — 반드시 사용자 제스처 안에서 호출해야 팝업이 안 막힌다.
 */
export async function requestDriveToken(opts: { silent: boolean }): Promise<string | null> {
  const clientId = getClientId()
  if (!clientId) return null
  const cached = getCachedToken()
  if (cached) return cached
  try { await loadGis() } catch { return null }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 30_000) // 팝업 무응답 대비
    try {
      const client = window.google!.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: SCOPE,
        callback: (r) => {
          clearTimeout(timer)
          if (r.access_token) { cacheToken(r.access_token, r.expires_in ?? 3600); resolve(r.access_token) }
          else resolve(null)
        },
      })
      client.requestAccessToken(opts.silent ? { prompt: '' } : {})
    } catch { clearTimeout(timer); resolve(null) }
  })
}

/** 연결: 동의 팝업 → 계정 이메일 확인·저장. 실패 시 null. */
export async function connectDrive(): Promise<{ email: string } | null> {
  const token = await requestDriveToken({ silent: false })
  if (!token) return null
  try {
    const { email } = await getDriveUser(token)
    localStorage.setItem(KEY_ACCOUNT, email)
    clearDriveIssue()
    return { email }
  } catch { return null }
}

/** 연결 해제: 토큰 revoke + 로컬 상태 삭제. 드라이브의 기존 백업은 지우지 않는다. */
export async function disconnectDrive(): Promise<void> {
  const t = getCachedToken()
  try { if (t) window.google?.accounts.oauth2.revoke(t) } catch { /* 무시 */ }
  try { localStorage.removeItem(KEY_ACCOUNT); localStorage.removeItem(KEY_TOKEN) } catch { /* 무시 */ }
  clearDriveIssue()
}
