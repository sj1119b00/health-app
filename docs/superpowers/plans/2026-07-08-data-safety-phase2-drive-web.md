# 데이터 안전망 2단계: 구글 드라이브 암호화 백업 (웹·아이폰 PWA) — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 구글 계정을 연결한 사용자의 운동 기록을 운동 종료 시 암호화해 본인 드라이브의 앱 전용 숨김 공간(appDataFolder)에 자동 업로드하고, 새 폰에서 계정 연결만으로 복원할 수 있게 한다.

**Architecture:** 1단계의 공통 엔진(`backupRun`)에 드라이브 어댑터를 추가한다. 인증은 GIS(Google Identity Services) 토큰 클라이언트(팝업, 서버 없음), 업로드는 Drive v3 REST(fetch), 암호화는 앱 내장 32B 열쇠로 AES-256-GCM(WebCrypto) + gzip. 복원은 기존 `runImport`(미리보기→confirm→importAllSafely→undo) 경로를 재사용한다.

**Tech Stack:** GIS 토큰 클라이언트, Drive v3 REST (appDataFolder), WebCrypto AES-GCM, CompressionStream, vitest (fetch/GIS 모킹).

**선행 조건:** 1단계 계획(`2026-07-08-data-safety-phase1-local-snapshot.md`) 완료 — `backupPolicy`/`backupStatus`/`backupRun`/`BackupNudge`가 존재해야 한다.
**스펙:** `docs/superpowers/specs/2026-07-08-data-safety-net-design.md`

## Global Constraints

- OAuth 스코프는 **`https://www.googleapis.com/auth/drive.appdata` 단 하나** (비민감 등급). 다른 스코프 추가 금지.
- 서버·백엔드·리프레시 토큰 도입 금지. 토큰은 GIS 팝업(사용자 제스처 안)으로만 발급.
- 기존 `BackupData` v1과 `CURRENT_BACKUP_VERSION` 불변. 암호화는 **바깥 봉투**로만 — 평문 수동 내보내기/불러오기와 상호 호환 유지.
- 드라이브 연결 정보·토큰·이슈 플래그는 전부 localStorage — **백업 JSON에 절대 포함 금지**.
- v1은 웹 전용: `Capacitor.isNativePlatform()`이면 드라이브 UI·로직 전부 비활성 (3단계에서 네이티브 인증 추가).
- **앱 내장 열쇠는 한 번 정하면 절대 변경 금지** (변경 = 기존 백업 전부 복호화 불가).
- 운동 종료 흐름 지연 금지 (fire-and-forget 유지). 조용한 실패 금지 — 실패는 반드시 이슈 플래그로 남겨 배너/설정에 노출.
- UI·문구·테스트·커밋 관례는 1단계와 동일.

## 파일 지도

| 파일 | 역할 |
|---|---|
| `.env.local` + Vercel 환경변수 (신규) | `VITE_GOOGLE_CLIENT_ID` |
| `src/logic/backupKey.ts` (신규) | 앱 내장 32B 열쇠 상수 |
| `src/logic/backupEnvelope.ts` (신규) | 봉투 암호화: seal/open (gzip+AES-GCM), 에러 3종 |
| `src/logic/backupPolicy.ts` (수정) | `driveBackupFileName`, `DriveIssue` 타입, `homeBackupNotice` 드라이브 변형 |
| `src/lib/backupStatus.ts` (수정) | 드라이브 이슈 플래그 키 |
| `src/lib/googleAuth.ts` (신규) | GIS 로드·토큰 캐시·연결/해제/계정 |
| `src/lib/driveApi.ts` (신규) | Drive v3 REST 5종 (fetch) |
| `src/lib/driveBackup.ts` (신규) | 드라이브 어댑터: 업로드+보존3+이슈 매핑, 목록/다운로드 |
| `src/lib/backupRun.ts` (수정) | 드라이브 단계 추가 |
| `src/screens/Settings.tsx` (수정) | '구글 드라이브 백업' 행+패널 (연결/백업/복원/해제) |
| `src/components/BackupNudge.tsx` (수정) | 드라이브 배너 변형 (밀림/재연결/용량) |
| `src/components/icons.tsx` (수정) | CloudIcon 추가 |
| `public/privacy.html` (수정) | 옵트인 드라이브 백업 예외 문구 |

---

### Task 1: 구글 클라우드 콘솔 + 클라이언트 ID 배선 (사용자 액션 포함)

**Files:**
- Create: `.env.local` (gitignore 확인 — 커밋 금지)
- Modify: `src/vite-env.d.ts` (env 타입)

**Interfaces:**
- Produces: `import.meta.env.VITE_GOOGLE_CLIENT_ID: string | undefined` — Task 4가 소비

- [ ] **Step 1: 사용자와 함께 콘솔 설정 (화면 안내)**

사용자의 구글 계정으로 https://console.cloud.google.com 에서:

1. 새 프로젝트 생성: 이름 `FitMate`
2. **API 및 서비스 → 라이브러리** → "Google Drive API" 검색 → **사용 설정**
3. **OAuth 동의 화면**: External(외부), 앱 이름 `FitMate`, 지원 이메일, 앱 도메인 `https://health-app-coral-six.vercel.app`, 개인정보처리방침 URL `https://health-app-coral-six.vercel.app/privacy.html` → 범위 추가에서 `.../auth/drive.appdata` 선택 → 저장 → **앱 게시(프로덕션)** (drive.appdata는 비민감 스코프라 심사 없음, 게시만 하면 100명 제한도 없음)
4. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**: 유형 "웹 애플리케이션", 이름 `FitMate Web`, **승인된 JavaScript 원본**에 `https://health-app-coral-six.vercel.app`과 `http://localhost:5173` 추가 (리디렉션 URI는 불필요 — 토큰 클라이언트는 팝업 방식)
5. 발급된 클라이언트 ID(`xxx.apps.googleusercontent.com`)를 복사

- [ ] **Step 2: 로컬·Vercel 환경변수**

`.env.local` (신규 — `.gitignore`에 `.env*`류가 없으면 추가):

```
VITE_GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
```

Vercel 대시보드 → 프로젝트 → Settings → Environment Variables에 같은 키 추가 (클라이언트 ID는 공개값이라 유출 위험 없음).

- [ ] **Step 3: env 타입 선언**

`src/vite-env.d.ts`에 추가:

```ts
interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
```

- [ ] **Step 4: 커밋**

```bash
git add src/vite-env.d.ts .gitignore
git commit -m "chore(drive): VITE_GOOGLE_CLIENT_ID 배선 — 클라이언트 ID는 env로"
```

---

### Task 2: backupKey + backupEnvelope — 암호화 봉투

**Files:**
- Create: `src/logic/backupKey.ts`, `src/logic/backupEnvelope.ts`
- Test: `src/logic/backupEnvelope.test.ts`

**Interfaces:**
- Consumes: 없음 (순수)
- Produces:
  - `APP_BACKUP_KEY: Uint8Array` (32B)
  - `ENVELOPE_FORMAT = 'fitmate-drive-backup'`, `ENVELOPE_VERSION = 1`
  - `class EnvelopeError extends Error { kind: 'format' | 'newer' | 'decrypt' }`
  - `sealBackup(plainJson: string, key: Uint8Array, now?: Date): Promise<string>` — 봉투 JSON 문자열
  - `openBackup(envelopeJson: string, key: Uint8Array): Promise<string>` — 평문 JSON

- [ ] **Step 1: 앱 내장 열쇠 생성**

Run: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

출력값을 `src/logic/backupKey.ts`에 붙여넣는다:

```ts
// 앱 내장 백업 열쇠 (스펙 확정: 난독화 등급 — 사용자가 아무것도 기억하지 않아도 되는 대신
// 앱을 분석하면 풀 수 있는 수준임을 인지하고 채택).
// ⚠️ 절대 변경 금지: 바꾸는 순간 기존 드라이브 백업 전부를 열 수 없게 된다.
const KEY_B64 = '<Step 1 출력값>'
export const APP_BACKUP_KEY: Uint8Array = Uint8Array.from(atob(KEY_B64), (c) => c.charCodeAt(0))
```

- [ ] **Step 2: 실패하는 테스트 작성**

`src/logic/backupEnvelope.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { sealBackup, openBackup, EnvelopeError, ENVELOPE_FORMAT } from './backupEnvelope'

const KEY = new Uint8Array(32).fill(7)
const OTHER_KEY = new Uint8Array(32).fill(8)
const PLAIN = JSON.stringify({ version: 1, exercises: [], routines: [], sessions: [], settings: [] })

describe('backupEnvelope', () => {
  it('봉투로 싸고 다시 열면 원문과 같다', async () => {
    const env = await sealBackup(PLAIN, KEY, new Date('2026-07-08T00:00:00Z'))
    expect(await openBackup(env, KEY)).toBe(PLAIN)
  })

  it('봉투 메타데이터는 평문으로 읽힌다', async () => {
    const env = JSON.parse(await sealBackup(PLAIN, KEY))
    expect(env.format).toBe(ENVELOPE_FORMAT)
    expect(env.envelopeVersion).toBe(1)
    expect(env.alg).toBe('A256GCM')
    expect(env.appBackupVersion).toBe(1)
    expect(typeof env.iv).toBe('string')
    expect(typeof env.ciphertext).toBe('string')
  })

  it('다른 열쇠로는 decrypt 에러', async () => {
    const env = await sealBackup(PLAIN, KEY)
    await expect(openBackup(env, OTHER_KEY)).rejects.toMatchObject({ kind: 'decrypt' })
  })

  it('암호문 변조 시 decrypt 에러 (GCM 무결성)', async () => {
    const env = JSON.parse(await sealBackup(PLAIN, KEY))
    env.ciphertext = env.ciphertext.slice(0, -4) + 'AAAA'
    await expect(openBackup(JSON.stringify(env), KEY)).rejects.toMatchObject({ kind: 'decrypt' })
  })

  it('알 수 없는 형식은 format 에러', async () => {
    await expect(openBackup('{"hello":1}', KEY)).rejects.toBeInstanceOf(EnvelopeError)
    await expect(openBackup('{"hello":1}', KEY)).rejects.toMatchObject({ kind: 'format' })
    await expect(openBackup('손상된 텍스트', KEY)).rejects.toMatchObject({ kind: 'format' })
  })

  it('더 새 봉투 버전은 newer 에러', async () => {
    const env = JSON.parse(await sealBackup(PLAIN, KEY))
    env.envelopeVersion = 99
    await expect(openBackup(JSON.stringify(env), KEY)).rejects.toMatchObject({ kind: 'newer' })
  })

  it('큰 페이로드(1MB급)도 왕복된다', async () => {
    const big = JSON.stringify({ version: 1, exercises: [], routines: [], settings: [], sessions: Array.from({ length: 3000 }, (_, i) => ({ id: i, note: 'x'.repeat(200) })) })
    const env = await sealBackup(big, KEY)
    expect(await openBackup(env, KEY)).toBe(big)
  })
})
```

- [ ] **Step 3: 실패 확인**

Run: `npx vitest run src/logic/backupEnvelope.test.ts`
Expected: FAIL — "Cannot find module './backupEnvelope'"

- [ ] **Step 4: 구현**

`src/logic/backupEnvelope.ts`:

```ts
import { CURRENT_BACKUP_VERSION } from './backup'

export const ENVELOPE_FORMAT = 'fitmate-drive-backup'
export const ENVELOPE_VERSION = 1

export class EnvelopeError extends Error {
  constructor(public kind: 'format' | 'newer' | 'decrypt', message: string) { super(message) }
}

// base64 ↔ bytes (1MB급도 안전하게 청크 처리 — 스프레드는 스택 초과 위험)
function toB64(u8: Uint8Array): string {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}
function fromB64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

async function pipeBytes(bytes: Uint8Array, stream: { readable: ReadableStream; writable: WritableStream }): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart])
  const out = blob.stream().pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

async function compress(bytes: Uint8Array): Promise<{ data: Uint8Array; method: 'gzip' | 'none' }> {
  if (typeof CompressionStream === 'undefined') return { data: bytes, method: 'none' }
  return { data: await pipeBytes(bytes, new CompressionStream('gzip')), method: 'gzip' }
}
async function decompress(bytes: Uint8Array, method: 'gzip' | 'none'): Promise<Uint8Array> {
  if (method === 'none') return bytes
  return pipeBytes(bytes, new DecompressionStream('gzip'))
}

async function importKey(key: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** 평문 백업 JSON을 gzip → AES-256-GCM으로 싸서 봉투 JSON 문자열로 만든다. */
export async function sealBackup(plainJson: string, key: Uint8Array, now: Date = new Date()): Promise<string> {
  const { data, method } = await compress(new TextEncoder().encode(plainJson))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), data as BufferSource)
  return JSON.stringify({
    format: ENVELOPE_FORMAT,
    envelopeVersion: ENVELOPE_VERSION,
    alg: 'A256GCM',
    compressed: method,
    iv: toB64(iv),
    createdAt: now.toISOString(),
    appBackupVersion: CURRENT_BACKUP_VERSION,
    ciphertext: toB64(new Uint8Array(ct)),
  })
}

/** 봉투 JSON을 열어 평문 백업 JSON을 돌려준다. 실패는 kind로 구분된 EnvelopeError. */
export async function openBackup(envelopeJson: string, key: Uint8Array): Promise<string> {
  let env: Record<string, unknown>
  try { env = JSON.parse(envelopeJson) } catch { throw new EnvelopeError('format', '백업 파일이 아니에요') }
  if (env == null || typeof env !== 'object' || env.format !== ENVELOPE_FORMAT)
    throw new EnvelopeError('format', '백업 파일이 아니에요')
  if (typeof env.envelopeVersion !== 'number' || env.envelopeVersion > ENVELOPE_VERSION)
    throw new EnvelopeError('newer', '더 최신 버전 앱에서 만든 백업이에요. 앱을 업데이트해 주세요.')
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(String(env.iv)) as BufferSource },
      await importKey(key),
      fromB64(String(env.ciphertext)) as BufferSource,
    )
    const bytes = await decompress(new Uint8Array(plain), env.compressed === 'gzip' ? 'gzip' : 'none')
    return new TextDecoder().decode(bytes)
  } catch {
    throw new EnvelopeError('decrypt', '백업 파일을 열 수 없어요 (손상되었거나 형식이 달라요)')
  }
}
```

`CURRENT_BACKUP_VERSION`이 `src/logic/backup.ts`에서 export되어 있지 않으면 export를 붙인다.

- [ ] **Step 5: 통과 확인 + 커밋**

Run: `npx vitest run src/logic/backupEnvelope.test.ts`
Expected: PASS (7 tests)

```bash
git add src/logic/backupKey.ts src/logic/backupEnvelope.ts src/logic/backupEnvelope.test.ts src/logic/backup.ts
git commit -m "feat(drive): 암호화 봉투 — gzip + AES-256-GCM, 에러 3종(format/newer/decrypt)"
```

---

### Task 3: backupPolicy·backupStatus 확장 — 드라이브 파일명·이슈 플래그·배너 판정

**Files:**
- Modify: `src/logic/backupPolicy.ts`, `src/lib/backupStatus.ts`
- Test: `src/logic/backupPolicy.test.ts`, `src/lib/backupStatus.test.ts` (케이스 추가)

**Interfaces:**
- Produces:
  - `driveBackupFileName(now: Date): string` — `fitmate-backup-<ISO 안전문자>.enc`
  - `type DriveIssue = 'pending' | 'reauth' | 'quota'`
  - `homeBackupNotice` 인자에 `driveIssue: DriveIssue | null` 추가, 반환 타입에 `'drive-pending' | 'drive-reauth' | 'drive-quota'` 추가 (우선순위: drive-reauth > drive-quota > drive-pending > first-snapshot > stale)
  - backupStatus: `setDriveIssue(i: DriveIssue)`, `getDriveIssue(): DriveIssue | null`, `clearDriveIssue()`
  - 참고: 스펙의 `health:drivePendingBackup`/`health:driveNeedsReauth` 두 플래그를 단일 키 `health:driveIssue`('pending'|'reauth'|'quota')로 통합한다 — 상태가 상호배타적이라 하나로 충분 (스펙 의도 유지, 키만 정제)

- [ ] **Step 1: 실패하는 테스트 추가**

`src/logic/backupPolicy.test.ts`에 추가:

```ts
import { driveBackupFileName } from './backupPolicy'

describe('driveBackupFileName', () => {
  it('ISO에서 콜론·점을 -로 바꾼 이름 (사전순=시간순)', () => {
    expect(driveBackupFileName(new Date('2026-07-08T12:30:05.123Z')))
      .toBe('fitmate-backup-2026-07-08T12-30-05-123Z.enc')
  })
})

describe('homeBackupNotice 드라이브 변형', () => {
  const now = new Date('2026-07-08T12:00:00Z')
  const base = {
    times: T(null, null, '2026-07-08T00:00:00Z'),
    firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null, noticeShown: true, now,
  }
  it('reauth 이슈가 최우선', () => {
    expect(homeBackupNotice({ ...base, noticeShown: false, driveIssue: 'reauth' })).toBe('drive-reauth')
  })
  it('quota', () => {
    expect(homeBackupNotice({ ...base, driveIssue: 'quota' })).toBe('drive-quota')
  })
  it('pending', () => {
    expect(homeBackupNotice({ ...base, driveIssue: 'pending' })).toBe('drive-pending')
  })
  it('이슈 없으면 기존 판정 유지', () => {
    expect(homeBackupNotice({ ...base, driveIssue: null })).toBeNull()
  })
})
```

기존 homeBackupNotice 테스트들의 인자에 `driveIssue: null`을 추가한다.

`src/lib/backupStatus.test.ts`에 추가:

```ts
import { setDriveIssue, getDriveIssue, clearDriveIssue } from './backupStatus'

it('드라이브 이슈 플래그', () => {
  expect(getDriveIssue()).toBeNull()
  setDriveIssue('pending')
  expect(getDriveIssue()).toBe('pending')
  setDriveIssue('reauth')
  expect(getDriveIssue()).toBe('reauth')
  clearDriveIssue()
  expect(getDriveIssue()).toBeNull()
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/logic/backupPolicy.test.ts src/lib/backupStatus.test.ts`
Expected: FAIL

- [ ] **Step 3: 구현**

`src/logic/backupPolicy.ts`에 추가·수정:

```ts
export type DriveIssue = 'pending' | 'reauth' | 'quota'

/** 드라이브 백업 파일명. ISO에서 파일명 금지 문자를 치환 — 사전순=시간순 유지. */
export function driveBackupFileName(now: Date): string {
  return `fitmate-backup-${now.toISOString().replace(/[:.]/g, '-')}.enc`
}

export type HomeBackupNotice =
  | 'first-snapshot' | 'stale'
  | 'drive-pending' | 'drive-reauth' | 'drive-quota'
  | null

export function homeBackupNotice(a: {
  times: BackupTimes
  firstSessionAt: string | null
  snoozedUntil: string | null
  noticeShown: boolean
  driveIssue: DriveIssue | null
  now: Date
}): HomeBackupNotice {
  // 드라이브 문제는 행동이 필요하므로 최우선 (조용히 죽어있지 않기 — 스펙)
  if (a.driveIssue === 'reauth') return 'drive-reauth'
  if (a.driveIssue === 'quota') return 'drive-quota'
  if (a.driveIssue === 'pending') return 'drive-pending'
  if (a.times.snapshotAt != null && !a.noticeShown) return 'first-snapshot'
  if (a.firstSessionAt == null) return null
  if (a.snoozedUntil != null && a.now.toISOString() < a.snoozedUntil) return null
  const base = latestBackupAt(a.times) ?? a.firstSessionAt
  const days = (a.now.getTime() - new Date(base).getTime()) / 86_400_000
  return days >= NUDGE_AFTER_DAYS ? 'stale' : null
}
```

`src/lib/backupStatus.ts`에 추가:

```ts
import type { BackupTimes, DriveIssue } from '../logic/backupPolicy'

const KEY_DRIVE_ISSUE = 'health:driveIssue'

/** 드라이브 백업 문제 상태 — 배너·설정에 노출해 조용한 실패를 막는다 */
export function setDriveIssue(issue: DriveIssue): void {
  try { localStorage.setItem(KEY_DRIVE_ISSUE, issue) } catch { /* 무시 */ }
}
export function getDriveIssue(): DriveIssue | null {
  try {
    const v = localStorage.getItem(KEY_DRIVE_ISSUE)
    return v === 'pending' || v === 'reauth' || v === 'quota' ? v : null
  } catch { return null }
}
export function clearDriveIssue(): void {
  try { localStorage.removeItem(KEY_DRIVE_ISSUE) } catch { /* 무시 */ }
}
```

`BackupNudge.tsx`의 `homeBackupNotice` 호출에 `driveIssue: getDriveIssue()`를 추가한다(변형 렌더링은 Task 7에서).

- [ ] **Step 4: 전체 테스트 통과 확인 + 커밋**

Run: `npm test`
Expected: PASS

```bash
git add src/logic/backupPolicy.ts src/logic/backupPolicy.test.ts src/lib/backupStatus.ts src/lib/backupStatus.test.ts src/components/BackupNudge.tsx
git commit -m "feat(drive): 드라이브 파일명·이슈 플래그·홈 배너 판정 확장"
```

---

### Task 4: googleAuth — GIS 토큰 클라이언트

**Files:**
- Create: `src/lib/googleAuth.ts`
- Test: `src/lib/googleAuth.test.ts`

**Interfaces:**
- Consumes: `VITE_GOOGLE_CLIENT_ID` (Task 1), `getDriveUser` (Task 5 — 여기서는 타입만, 순환 없음: googleAuth가 driveApi를 import)
- Produces:
  - `isDriveAvailable(): boolean` — 웹 && CLIENT_ID 존재
  - `isDriveConnected(): boolean` / `getDriveAccount(): string | null`
  - `requestDriveToken(o: { silent: boolean }): Promise<string | null>` — 캐시(1h) 우선, 없으면 GIS 팝업(silent=prompt:''), 30초 타임아웃 시 null
  - `connectDrive(): Promise<{ email: string } | null>` — 토큰 발급 + about.get으로 이메일 저장
  - `disconnectDrive(): Promise<void>` — revoke + 로컬 키 삭제(계정·토큰·이슈)

**참고 (Task 5와 순서):** `getDriveUser`는 Task 5의 산출물이다. Task 4와 5는 서로 독립 파일이므로 **Task 5를 먼저 구현해도 된다** — 이 계획은 문서 순서일 뿐, 실행 시 5→4 순서를 권장한다.

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/googleAuth.test.ts`:

```ts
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
    expect(await requestDriveToken({ silent: true })).toBeNull() // 캐시도 삭제 + GIS 재호출은 스텁 재설정 전이라 null 아님 주의 → 이 줄 전에 stubGis({ error: 'x' }) 호출
  })
})
```

(마지막 케이스는 주석대로 `stubGis({ error: 'x' })`를 disconnect 후에 넣어 캐시 삭제를 검증한다)

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/googleAuth.test.ts`
Expected: FAIL — "Cannot find module './googleAuth'"

- [ ] **Step 3: 구현**

`src/lib/googleAuth.ts`:

```ts
import { Capacitor } from '@capacitor/core'
import { getDriveUser } from './driveApi'
import { clearDriveIssue } from './backupStatus'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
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
    s.onerror = () => { gisLoading = null; reject(new Error('GIS 로드 실패')) }
    document.head.appendChild(s)
  })
  return gisLoading
}

/** v1은 웹 전용 — 네이티브(웹뷰)는 GIS가 막혀 있어 3단계에서 플러그인으로 붙인다. */
export function isDriveAvailable(): boolean {
  return !!CLIENT_ID && !Capacitor.isNativePlatform()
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
  if (!CLIENT_ID) return null
  const cached = getCachedToken()
  if (cached) return cached
  try { await loadGis() } catch { return null }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 30_000) // 팝업 무응답 대비
    try {
      const client = window.google!.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: SCOPE,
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
```

- [ ] **Step 4: 통과 확인 + 커밋**

Run: `npx vitest run src/lib/googleAuth.test.ts`
Expected: PASS (4 tests)

```bash
git add src/lib/googleAuth.ts src/lib/googleAuth.test.ts
git commit -m "feat(drive): GIS 토큰 클라이언트 — 캐시·silent 재발급·연결/해제"
```

---

### Task 5: driveApi — Drive v3 REST 클라이언트

**Files:**
- Create: `src/lib/driveApi.ts`
- Test: `src/lib/driveApi.test.ts`

**Interfaces:**
- Consumes: 없음 (fetch만)
- Produces:
  - `interface DriveFile { id: string; name: string; size: number; createdTime: string }`
  - `class DriveApiError extends Error { status: number }`
  - `uploadAppDataFile(token, name, content: string): Promise<string>` (fileId)
  - `listAppDataFiles(token): Promise<DriveFile[]>` (이름 내림차순 = 최신 먼저)
  - `downloadAppDataFile(token, id): Promise<string>`
  - `deleteAppDataFile(token, id): Promise<void>`
  - `getDriveUser(token): Promise<{ email: string }>`

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/driveApi.test.ts`:

```ts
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
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/driveApi.test.ts`
Expected: FAIL — "Cannot find module './driveApi'"

- [ ] **Step 3: 구현**

`src/lib/driveApi.ts`:

```ts
// Drive v3 REST 최소 클라이언트 (appDataFolder 전용, fetch 기반 — SDK 없음)

export interface DriveFile { id: string; name: string; size: number; createdTime: string }

export class DriveApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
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
  return { email: json.user?.emailAddress ?? '(알 수 없음)' }
}
```

- [ ] **Step 4: 통과 확인 + 커밋**

Run: `npx vitest run src/lib/driveApi.test.ts`
Expected: PASS (6 tests)

```bash
git add src/lib/driveApi.ts src/lib/driveApi.test.ts
git commit -m "feat(drive): Drive v3 REST 클라이언트 — appDataFolder 업로드·목록·다운로드·삭제"
```

---

### Task 6: driveBackup 어댑터 + backupRun 연결

**Files:**
- Create: `src/lib/driveBackup.ts`
- Modify: `src/lib/backupRun.ts`
- Test: `src/lib/driveBackup.test.ts`, `src/lib/backupRun.test.ts` (케이스 추가)

**Interfaces:**
- Consumes: `sealBackup`/`openBackup`/`EnvelopeError` (Task 2), `APP_BACKUP_KEY`, `driveBackupFileName`/`pruneNames`/`DRIVE_KEEP` (Task 3), `requestDriveToken`/`isDriveConnected` (Task 4), driveApi 전부 (Task 5), `markDriveBackupDone`/`setDriveIssue`/`clearDriveIssue` (Task 3)
- Produces:
  - `uploadDriveBackup(compactJson: string, now?: Date): Promise<boolean>` — 미연결 false, 성공 true(+시각 기록·이슈 해제·보존 3개), 실패 false(+이슈: 토큰 없음→pending, 401→reauth, 403 quota→quota, 그 외→pending)
  - `listDriveBackups(): Promise<DriveFile[]>` — 토큰 silent→interactive 순으로 확보, 실패 시 throw
  - `downloadDriveBackup(id: string): Promise<string>` — 봉투 열어 **평문 백업 JSON** 반환

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/driveBackup.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const tokenMock = vi.fn(async (_o: { silent: boolean }) => 'tok' as string | null)
const connectedMock = vi.fn(() => true)
vi.mock('./googleAuth', () => ({
  requestDriveToken: (o: { silent: boolean }) => tokenMock(o),
  isDriveConnected: () => connectedMock(),
}))

const uploadMock = vi.fn(async () => 'file-new')
const listMock = vi.fn(async () => [] as { id: string; name: string; size: number; createdTime: string }[])
const deleteMock = vi.fn(async (_id: string) => {})
const downloadMock = vi.fn(async (_id: string) => '')
vi.mock('./driveApi', async (importOriginal) => ({
  ...(await importOriginal()) as object, // DriveApiError는 진짜를 쓴다
  uploadAppDataFile: (_t: string, n: string, c: string) => uploadMock(n, c),
  listAppDataFiles: () => listMock(),
  deleteAppDataFile: (_t: string, id: string) => deleteMock(id),
  downloadAppDataFile: (_t: string, id: string) => downloadMock(id),
}))

import { uploadDriveBackup, downloadDriveBackup } from './driveBackup'
import { DriveApiError } from './driveApi'
import { getDriveBackupAt, getDriveIssue } from './backupStatus'
import { sealBackup } from '../logic/backupEnvelope'
import { APP_BACKUP_KEY } from '../logic/backupKey'

const F = (name: string, id: string) => ({ id, name, size: 1, createdTime: '' })

describe('uploadDriveBackup', () => {
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); connectedMock.mockReturnValue(true); tokenMock.mockResolvedValue('tok') })

  it('미연결이면 아무것도 안 하고 false', async () => {
    connectedMock.mockReturnValue(false)
    expect(await uploadDriveBackup('{}')).toBe(false)
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('성공: 봉투 업로드 + 시각 기록 + 이슈 해제', async () => {
    expect(await uploadDriveBackup('{"version":1}', new Date('2026-07-08T12:00:00Z'))).toBe(true)
    expect(uploadMock).toHaveBeenCalledTimes(1)
    expect(getDriveBackupAt()).not.toBeNull()
    expect(getDriveIssue()).toBeNull()
  })

  it('보존 3개 초과분 삭제', async () => {
    listMock.mockResolvedValueOnce([
      F('fitmate-backup-2026-07-08T00-00-00-000Z.enc', 'd'),
      F('fitmate-backup-2026-07-07T00-00-00-000Z.enc', 'c'),
      F('fitmate-backup-2026-07-06T00-00-00-000Z.enc', 'b'),
      F('fitmate-backup-2026-07-05T00-00-00-000Z.enc', 'a'),
    ])
    await uploadDriveBackup('{}')
    expect(deleteMock).toHaveBeenCalledTimes(1)
    expect(deleteMock).toHaveBeenCalledWith('a')
  })

  it('토큰 못 얻으면 pending', async () => {
    tokenMock.mockResolvedValue(null)
    expect(await uploadDriveBackup('{}')).toBe(false)
    expect(getDriveIssue()).toBe('pending')
  })

  it('401이면 reauth', async () => {
    uploadMock.mockRejectedValueOnce(new DriveApiError(401, 'unauthorized'))
    await uploadDriveBackup('{}')
    expect(getDriveIssue()).toBe('reauth')
  })

  it('403 quota면 quota', async () => {
    uploadMock.mockRejectedValueOnce(new DriveApiError(403, 'storageQuotaExceeded'))
    await uploadDriveBackup('{}')
    expect(getDriveIssue()).toBe('quota')
  })
})

describe('downloadDriveBackup', () => {
  it('봉투를 열어 평문을 돌려준다', async () => {
    tokenMock.mockResolvedValue('tok')
    downloadMock.mockResolvedValueOnce(await sealBackup('{"version":1}', APP_BACKUP_KEY))
    expect(await downloadDriveBackup('file-1')).toBe('{"version":1}')
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/driveBackup.test.ts`
Expected: FAIL — "Cannot find module './driveBackup'"

- [ ] **Step 3: 구현**

`src/lib/driveBackup.ts`:

```ts
import { sealBackup, openBackup } from '../logic/backupEnvelope'
import { APP_BACKUP_KEY } from '../logic/backupKey'
import { driveBackupFileName, pruneNames, DRIVE_KEEP } from '../logic/backupPolicy'
import { requestDriveToken, isDriveConnected } from './googleAuth'
import {
  uploadAppDataFile, listAppDataFiles, deleteAppDataFile, downloadAppDataFile,
  DriveApiError, type DriveFile,
} from './driveApi'
import { markDriveBackupDone, setDriveIssue, clearDriveIssue } from './backupStatus'

/**
 * 백업 JSON을 암호화해 드라이브 appDataFolder에 올린다.
 * 반드시 사용자 제스처 흐름 안에서 호출(토큰 재발급 제약). 실패는 이슈 플래그로 남긴다.
 */
export async function uploadDriveBackup(compactJson: string, now: Date = new Date()): Promise<boolean> {
  if (!isDriveConnected()) return false
  const token = await requestDriveToken({ silent: true })
  if (!token) { setDriveIssue('pending'); return false }
  try {
    const envelope = await sealBackup(compactJson, APP_BACKUP_KEY, now)
    await uploadAppDataFile(token, driveBackupFileName(now), envelope)
    try {
      const files = await listAppDataFiles(token)
      const del = new Set(pruneNames(files.map((f) => f.name), DRIVE_KEEP))
      for (const f of files.filter((x) => del.has(x.name))) await deleteAppDataFile(token, f.id)
    } catch { /* 보존 정리 실패는 업로드 성공에 영향 없음 */ }
    markDriveBackupDone(now)
    clearDriveIssue()
    return true
  } catch (e) {
    if (e instanceof DriveApiError && e.status === 401) setDriveIssue('reauth')
    else if (e instanceof DriveApiError && e.status === 403 && /quota/i.test(e.message)) setDriveIssue('quota')
    else setDriveIssue('pending')
    return false
  }
}

async function requireToken(): Promise<string> {
  const t = (await requestDriveToken({ silent: true })) ?? (await requestDriveToken({ silent: false }))
  if (!t) throw new Error('구글 연결에 실패했어요. 팝업 차단을 확인해 주세요.')
  return t
}

/** 복원 화면용 백업 목록 (최신 먼저 — 설정의 제스처 안에서 호출). */
export async function listDriveBackups(): Promise<DriveFile[]> {
  return listAppDataFiles(await requireToken())
}

/** 봉투를 내려받아 열어 평문 백업 JSON을 돌려준다. EnvelopeError는 호출부에서 메시지 처리. */
export async function downloadDriveBackup(id: string): Promise<string> {
  const envelope = await downloadAppDataFile(await requireToken(), id)
  return openBackup(envelope, APP_BACKUP_KEY)
}
```

- [ ] **Step 4: backupRun에 드라이브 단계 추가**

**먼저 1단계에서 추가된 활성-목적지 가드를 드라이브까지 포함하도록 완화한다.** 1단계 Task 6 fix로 `runAutoBackup` 맨 위에 다음 조기 리턴이 들어가 있다:

```ts
  if (!isLocalSnapshotSupported()) return
```

이를 드라이브 연결도 활성 목적지로 인정하도록 바꾼다(안 그러면 드라이브 연결한 웹/아이폰 사용자가 조기 리턴돼 업로드가 안 됨):

```ts
  if (!isLocalSnapshotSupported() && !isDriveConnected()) return
```

그리고 스냅샷 줄 다음에 드라이브 업로드를 추가:

```ts
    if (isDriveConnected()) await uploadDriveBackup(JSON.stringify(data)) // 드라이브는 compact JSON (스펙)
```

import 추가: `import { isDriveConnected } from './googleAuth'`, `import { uploadDriveBackup } from './driveBackup'` (`isLocalSnapshotSupported`는 1단계에서 이미 import됨)

`src/lib/backupRun.test.ts`의 기존 가드 테스트("폰 저장 미지원이면 건너뛴다")도 갱신: 드라이브 미연결까지 함께여야 건너뛰도록 `isDriveConnected` 모킹을 false로 두고, 드라이브만 연결된 경우엔 export가 일어나는 케이스를 추가한다.

`src/lib/backupRun.test.ts`에 케이스 추가:

```ts
const driveUploadMock = vi.fn(async (_j: string) => true)
let driveConnected = false
vi.mock('./googleAuth', () => ({ isDriveConnected: () => driveConnected }))
vi.mock('./driveBackup', () => ({ uploadDriveBackup: (j: string) => driveUploadMock(j) }))

it('드라이브 연결 시 compact JSON으로 업로드까지 한다', async () => {
  driveConnected = true
  await runAutoBackup()
  expect(driveUploadMock).toHaveBeenCalledTimes(1)
  const json = driveUploadMock.mock.calls[0][0]
  expect(json).not.toContain('\n') // compact — pretty 아님
  expect(JSON.parse(json).version).toBe(1)
})

it('미연결이면 드라이브 단계는 건너뛴다', async () => {
  driveConnected = false
  await runAutoBackup()
  expect(driveUploadMock).not.toHaveBeenCalled()
})
```

- [ ] **Step 5: 통과 확인 + 커밋**

Run: `npm test`
Expected: PASS

```bash
git add src/lib/driveBackup.ts src/lib/driveBackup.test.ts src/lib/backupRun.ts src/lib/backupRun.test.ts
git commit -m "feat(drive): 드라이브 어댑터 — 암호화 업로드·보존 3개·이슈 매핑, 운동 종료에 연결"
```

---

### Task 7: 설정 '구글 드라이브 백업' 패널 + 홈 배너 변형

**Files:**
- Modify: `src/components/icons.tsx` (CloudIcon), `src/screens/Settings.tsx`, `src/components/BackupNudge.tsx`
- Test: `src/screens/Settings.test.tsx`, `src/components/BackupNudge.test.tsx` (케이스 추가)

**Interfaces:**
- Consumes: Task 4·6의 함수 전부, 기존 `runImport`(Settings 내부), `backupAgeLabel`/`getDriveBackupAt`/`getDriveIssue`
- Produces: UI (다른 태스크가 소비하지 않음)

- [ ] **Step 1: 실패하는 테스트 추가**

`src/screens/Settings.test.tsx` 상단에 모킹 블록 추가:

```tsx
vi.mock('../lib/googleAuth', () => ({
  isDriveAvailable: vi.fn(() => false),
  isDriveConnected: vi.fn(() => false),
  getDriveAccount: vi.fn(() => null as string | null),
  connectDrive: vi.fn(async () => null),
  disconnectDrive: vi.fn(async () => {}),
}))
vi.mock('../lib/driveBackup', () => ({
  uploadDriveBackup: vi.fn(async () => true),
  listDriveBackups: vi.fn(async () => []),
  downloadDriveBackup: vi.fn(async () => '{}'),
}))
import { isDriveAvailable, isDriveConnected, getDriveAccount } from '../lib/googleAuth'
```

케이스 추가:

```tsx
it('드라이브 미연동: 연결 버튼이 보인다', async () => {
  vi.mocked(isDriveAvailable).mockReturnValue(true)
  vi.mocked(isDriveConnected).mockReturnValue(false)
  renderSettings()
  fireEvent.click(await screen.findByText('구글 드라이브 백업'))
  expect(screen.getByText('구글 계정 연결')).toBeInTheDocument()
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

it('웹이 아니거나 클라이언트 ID가 없으면 드라이브 행이 없다', async () => {
  vi.mocked(isDriveAvailable).mockReturnValue(false)
  renderSettings()
  await screen.findByText('데이터 내보내기')
  expect(screen.queryByText('구글 드라이브 백업')).not.toBeInTheDocument()
})
```

`src/components/BackupNudge.test.tsx`:

```tsx
it('드라이브 백업이 밀려 있으면 한 탭 배너', () => {
  setDriveIssue('pending')
  render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
  expect(screen.getByText(/드라이브 백업이 밀려 있어요/)).toBeInTheDocument()
  expect(screen.getByText('지금 백업')).toBeInTheDocument()
})

it('재연결 필요 배너', () => {
  setDriveIssue('reauth')
  render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
  expect(screen.getByText(/드라이브 연결이 풀렸어요/)).toBeInTheDocument()
  expect(screen.getByText('다시 연결')).toBeInTheDocument()
})

it('용량 부족 배너', () => {
  setDriveIssue('quota')
  render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
  expect(screen.getByText(/드라이브 용량이 부족해요/)).toBeInTheDocument()
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/screens/Settings.test.tsx src/components/BackupNudge.test.tsx`
Expected: FAIL

- [ ] **Step 3: CloudIcon + Settings 패널 구현**

`src/components/icons.tsx`:

```tsx
export function CloudIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.5 18a4.5 4.5 0 0 0 .4-9 6 6 0 0 0-11.6 1.6A4 4 0 0 0 7 18h10.5z" />
    </svg>
  )
}
```

`src/screens/Settings.tsx`:

1. `dataPanel` 유니언에 `'drive'` 추가
2. 상태 추가:

```tsx
const [driveAccount, setDriveAccountState] = useState<string | null>(getDriveAccount())
const [driveBackups, setDriveBackups] = useState<DriveFile[] | null>(null) // null = 목록 안 불러옴
const [driveBusy, setDriveBusy] = useState(false)
```

3. 핸들러:

```tsx
// 연결: 성공 시 새 폰 복원 제안 (기록이 비어 있고 백업이 있으면 — 자동 노출 철학)
async function doConnectDrive() {
  setDriveBusy(true)
  try {
    const acct = await connectDrive()
    if (!acct) { alert('연결에 실패했어요. 팝업이 차단됐는지 확인해 주세요.'); return }
    setDriveAccountState(acct.email)
    const sessions = await listAllSessions()
    if (sessions.length === 0) {
      const backups = await listDriveBackups().catch(() => [])
      if (backups.length > 0) {
        const when = backups[0].createdTime ? new Date(backups[0].createdTime).toLocaleDateString() : backups[0].name
        if (confirm(`이 계정에 ${when} 백업이 있어요. 복원할까요?`)) {
          const json = await downloadDriveBackup(backups[0].id)
          await runImport(json)
        }
      }
    }
  } finally { setDriveBusy(false) }
}

async function doDriveBackupNow() {
  setDriveBusy(true)
  try {
    const json = JSON.stringify(await exportAll())
    if (await uploadDriveBackup(json)) alert('드라이브에 백업했어요.')
    else alert(driveIssueMessage(getDriveIssue()))
  } finally { setDriveBusy(false) }
}

async function doLoadDriveBackups() {
  setDriveBusy(true)
  try { setDriveBackups(await listDriveBackups()) }
  catch (e) { alert((e as Error).message) }
  finally { setDriveBusy(false) }
}

async function doRestoreDrive(f: DriveFile) {
  setDriveBusy(true)
  try { await runImport(await downloadDriveBackup(f.id)) }
  catch (e) { alert('불러올 수 없어요: ' + (e as Error).message) }
  finally { setDriveBusy(false) }
}

async function doDisconnectDrive() {
  // 스펙: 숨김 데이터 소실 경로(드라이브 설정에서 직접 삭제)를 여기서 한 줄 안내
  if (!confirm('드라이브 연결을 해제할까요?\n드라이브에 있는 기존 백업은 지워지지 않아요.\n(백업 삭제는 구글 드라이브 설정 › 앱 관리에서만 할 수 있어요)')) return
  await disconnectDrive()
  setDriveAccountState(null)
  setDriveBackups(null)
}
```

`driveIssueMessage`는 파일 상단에:

```ts
function driveIssueMessage(issue: ReturnType<typeof getDriveIssue>): string {
  if (issue === 'quota') return '드라이브 용량이 부족해요. 드라이브 공간을 비우고 다시 시도해 주세요.'
  if (issue === 'reauth') return '드라이브 연결이 풀렸어요. 다시 연결해 주세요.'
  return '백업하지 못했어요. 잠시 후 다시 시도해 주세요.'
}
```

4. 데이터 `menu-group` 맨 위(자동 저장 행보다 위)에:

```tsx
        {/* 구글 드라이브 백업 (웹 전용 v1) */}
        {isDriveAvailable() && (
          <>
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'drive' ? null : 'drive'))} aria-expanded={dataPanel === 'drive'}>
              <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><CloudIcon /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="mr-label">구글 드라이브 백업</span>
                <span className="mr-sub" style={{ display: 'block' }}>
                  {driveAccount ? `마지막 백업: ${backupAgeLabel(getDriveBackupAt())}` : '폰을 잃어버려도 기록 지키기'}
                </span>
              </span>
              <span className="mr-chev">{dataPanel === 'drive' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'drive' && (
              <div style={panelBox}>
                {!driveAccount ? (
                  <>
                    <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
                      운동을 끝낼 때마다 기록을 암호화해 내 구글 드라이브에 자동 백업해요.
                      이 앱이 만든 백업만 접근하는 권한이라 드라이브의 다른 파일은 볼 수 없어요.
                    </p>
                    <button className="primary block" disabled={driveBusy} onClick={() => void doConnectDrive()}>구글 계정 연결</button>
                  </>
                ) : (
                  <>
                    <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 11px' }}>
                      연결됨 · {driveAccount}
                      {getDriveIssue() && <><br />⚠ {driveIssueMessage(getDriveIssue())}</>}
                    </p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button disabled={driveBusy} onClick={() => void doDriveBackupNow()}
                        style={{ flex: 1, textAlign: 'center', background: 'var(--ink)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--ink)', minHeight: 0 }}>지금 백업</button>
                      <button disabled={driveBusy} onClick={() => void doLoadDriveBackups()}
                        style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}>백업에서 복원</button>
                    </div>
                    {driveBackups != null && (
                      <div style={{ marginTop: 10 }}>
                        {driveBackups.length === 0 && <p className="small-muted" style={{ margin: 0 }}>아직 백업이 없어요.</p>}
                        {driveBackups.map((f) => (
                          <button key={f.id} className="block" disabled={driveBusy} onClick={() => void doRestoreDrive(f)}
                            style={{ marginTop: 6, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)', textAlign: 'left' }}>
                            {f.createdTime ? new Date(f.createdTime).toLocaleString() : f.name} · {Math.max(1, Math.round(f.size / 1024))}KB
                          </button>
                        ))}
                      </div>
                    )}
                    <button className="block" disabled={driveBusy} onClick={() => void doDisconnectDrive()}
                      style={{ marginTop: 10, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-500)' }}>
                      연결 해제
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
```

import 추가: `isDriveAvailable, isDriveConnected, getDriveAccount, connectDrive, disconnectDrive` (lib/googleAuth), `uploadDriveBackup, listDriveBackups, downloadDriveBackup` (lib/driveBackup), `getDriveBackupAt, getDriveIssue` (lib/backupStatus), `exportAll, listAllSessions` (repo), `CloudIcon` (icons), `type DriveFile` (lib/driveApi)

- [ ] **Step 4: BackupNudge 변형 구현**

`src/components/BackupNudge.tsx`의 notice 분기에 추가 (first-snapshot 분기 앞에):

```tsx
  if (notice === 'drive-pending' || notice === 'drive-reauth' || notice === 'drive-quota') {
    const text = notice === 'drive-pending' ? '드라이브 백업이 밀려 있어요'
      : notice === 'drive-reauth' ? '드라이브 연결이 풀렸어요'
      : '드라이브 용량이 부족해요 — 공간을 비워 주세요'
    const action = async () => {
      if (notice === 'drive-reauth') { if (await connectDrive()) clearDriveIssue() }
      else await runAutoBackup()
      rerender()
    }
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span style={{ fontSize: 18 }}>☁️</span>
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--slate-600)' }}>{text}</span>
        {notice !== 'drive-quota' && (
          <button className="hchip" style={{ background: 'var(--accent)', color: '#fff' }} onClick={() => void action()}>
            {notice === 'drive-reauth' ? '다시 연결' : '지금 백업'}
          </button>
        )}
        <button aria-label="닫기" className="hchip muted-chip" onClick={() => { snoozeNudge(now, 1); rerender() }}>✕</button>
      </div>
    )
  }
```

주의: 드라이브 배너의 ✕는 1일 스누즈(문제 상태라 7일은 과함). `homeBackupNotice`가 스누즈를 드라이브 이슈에 적용하지 않으므로, 컴포넌트에서 `notice`가 drive-계열이고 스누즈 중이면 null 처리하는 분기를 추가한다:

```tsx
  const snoozed = getNudgeSnoozedUntil()
  if (notice?.startsWith('drive-') && snoozed != null && now.getTime() < new Date(snoozed).getTime()) return null
```

import 추가: `connectDrive, isDriveAvailable, isDriveConnected` (lib/googleAuth), `clearDriveIssue, getDriveIssue` (lib/backupStatus), `runAutoBackup` (lib/backupRun). `homeBackupNotice` 호출 인자에 `driveIssue: getDriveIssue()`가 Task 3에서 이미 추가됐는지 확인.

그리고 **stale(7일 경과) 카드에 드라이브 진입점을 추가한다** (스펙: 미연동자에게 [드라이브 연동] 링크). stale 카드의 [지금 내보내기] 버튼 아래에:

```tsx
      {isDriveAvailable() && !isDriveConnected() && (
        <button className="block" onClick={() => navigate('/settings')}
          style={{ marginTop: 6, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}>
          ☁️ 드라이브 연동하면 자동으로 백업돼요
        </button>
      )}
```

`useNavigate`를 react-router-dom에서 import해 컴포넌트 상단에서 `const navigate = useNavigate()`로 쓴다.

- [ ] **Step 5: 전체 테스트 통과 확인 + 커밋**

Run: `npm test`
Expected: PASS

```bash
git add src/components/icons.tsx src/screens/Settings.tsx src/screens/Settings.test.tsx src/components/BackupNudge.tsx src/components/BackupNudge.test.tsx
git commit -m "feat(drive): 설정 드라이브 패널(연결·백업·복원·해제) + 홈 배너 변형(밀림·재연결·용량)"
```

---

### Task 8: privacy.html 옵트인 예외 문구

**Files:**
- Modify: `public/privacy.html` (§2 저장 방식, §3 제3자 제공 — 한국어·영어 두 벌 모두)

- [ ] **Step 1: 문구 수정**

§2("모든 데이터는 기기의 IndexedDB에만 저장… 어떤 서버로도 전송되지 않음")의 절대 문구 뒤에 예외를 추가한다 (한국어판·영어판 각각):

한국어:

> 예외: 사용자가 설정에서 직접 '구글 드라이브 백업'을 연결한 경우에만, 운동 기록 백업본이 암호화된 상태로 **사용자 본인의 구글 드라이브**(앱 전용 숨김 공간)에 업로드됩니다. 이 백업은 사용자의 구글 계정에만 저장되며, 운영자는 접근할 수 없습니다. 연결은 언제든 설정에서 해제할 수 있습니다.

영어:

> Exception: only if you explicitly connect "Google Drive backup" in Settings, an encrypted copy of your workout data is uploaded to **your own Google Drive** (app-private hidden storage). It is stored only in your Google account; the operator cannot access it. You can disconnect at any time in Settings.

§3("제3자 서비스를 일절 사용하지 않음")에도 같은 취지의 한 줄을 추가한다:

한국어:

> 단, 사용자가 직접 연결한 경우 구글 드라이브(Google LLC)가 사용자 본인의 백업 저장처로 사용됩니다. 이는 옵트인이며 기본값은 꺼짐입니다.

영어:

> If you opt in, Google Drive (Google LLC) is used as the storage destination for your own backup. This is opt-in and off by default.

§8(변경 게시)의 개정일도 갱신한다.

- [ ] **Step 2: 커밋**

```bash
git add public/privacy.html
git commit -m "docs(privacy): 구글 드라이브 옵트인 백업 예외 명시 — 절대 문구 정정"
```

---

### Task 9: 실계정 수동 QA + 배포

**Files:** 없음 (검증만)

- [ ] **Step 1: 전체 테스트**

Run: `npm test && npm run build`
Expected: 전부 PASS, 빌드 성공

- [ ] **Step 2: 로컬 수동 QA** (`npm run dev`, http://localhost:5173, 실제 구글 계정)

1. 설정 → 구글 드라이브 백업 → 연결 → 구글 팝업 → 동의 → "연결됨 · 이메일"
2. [지금 백업] → "드라이브에 백업했어요" → [백업에서 복원] → 방금 백업이 목록에 보임
3. 운동 1세트 완료 → 종료 → 그릿 연출 정상 → 설정에서 "마지막 백업: 오늘" 갱신 확인
4. 복원 탭 → 미리보기 confirm → 복원 → "직전 상태로 되돌리기" 동작
5. 시크릿 창(새 폰 시뮬레이션): 연결 → "백업이 있어요. 복원할까요?" 자동 제안 → 복원 성공
6. 드라이브 웹 → 설정 → 앱 관리에서 FitMate가 보이고 숨김 데이터 용량 표시 확인
7. [연결 해제] → 재연결 → 백업 목록 그대로인지 확인
8. 오프라인 상태로 운동 종료 → 홈에 "밀려 있어요" 배너 → 온라인 복귀 후 탭 → 해소

- [ ] **Step 3: 아이폰 PWA 확인 (사용자 실기기)**

홈 화면 추가된 PWA에서 1·2·3 반복 — 팝업 동작과 종료 시 자동 백업 확인.

- [ ] **Step 4: push + Vercel 배포 확인**

```bash
git push origin main
```

배포 후 https://health-app-coral-six.vercel.app 에서 2번 시나리오 재확인 (프로덕션 원본이 콘솔에 등록됐는지 검증).

---

## 3단계 예고 (이 계획 범위 밖)

안드로이드 네이티브 드라이브는 2단계 완료 후 별도 계획으로 작성한다. 그 시점에 확정할 것: 플러그인 선택(`@capawesome/capacitor-google-sign-in` vs `@capgo/capacitor-social-login` — 그때의 유지보수 상태·Capacitor 8 호환 재확인), 콘솔에 안드로이드 클라이언트 ID(SHA-1) 추가, `googleAuth.ts`에 네이티브 분기 추가(`isDriveAvailable`의 네이티브 제외를 해제하고 플랫폼별 토큰 소스 분기). 봉투·REST·UI·엔진은 전부 재사용.
