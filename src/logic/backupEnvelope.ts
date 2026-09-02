import { CURRENT_BACKUP_VERSION } from './backup'
import { t } from '../i18n'

export const ENVELOPE_FORMAT = 'gritset-drive-backup'
/**
 * 구 FitMate 시절에 만든 봉투의 format 값. 새로 쓸 땐 ENVELOPE_FORMAT만 쓰고,
 * 읽을 땐 이것도 받아준다 — 개명 전 사용자의 드라이브 백업이 전부 이 값이라
 * 목록에서 고르면 복원이 되어야 한다.
 */
export const LEGACY_ENVELOPE_FORMATS: readonly string[] = ['fitmate-drive-backup']
export const ENVELOPE_VERSION = 1

/** 우리가 만든 봉투인가 (신·구 이름 모두 허용). */
export function isKnownEnvelopeFormat(format: unknown): boolean {
  return format === ENVELOPE_FORMAT
    || (typeof format === 'string' && LEGACY_ENVELOPE_FORMATS.includes(format))
}

export class EnvelopeError extends Error {
  // 명시 필드 (파라미터 프로퍼티는 erasableSyntaxOnly에서 금지)
  kind: 'format' | 'newer' | 'decrypt'
  constructor(kind: 'format' | 'newer' | 'decrypt', message: string) {
    super(message)
    this.kind = kind
  }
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
  // Blob.stream()이 아니라 ReadableStream을 직접 만든다: jsdom의 Blob 폴리필은 stream()을 구현하지 않는다
  // (crypto.subtle/CompressionStream/Response는 Node 전역이라 정상 동작하지만 Blob만 jsdom이 가로챈다).
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
  const out = readable.pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>)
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
  try { env = JSON.parse(envelopeJson) } catch { throw new EnvelopeError('format', t('backup.envelope.notBackupFile')) }
  if (env == null || typeof env !== 'object' || !isKnownEnvelopeFormat(env.format))
    throw new EnvelopeError('format', t('backup.envelope.notBackupFile'))
  if (typeof env.envelopeVersion !== 'number' || env.envelopeVersion > ENVELOPE_VERSION)
    throw new EnvelopeError('newer', t('backup.envelope.tooNew'))
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(String(env.iv)) as BufferSource },
      await importKey(key),
      fromB64(String(env.ciphertext)) as BufferSource,
    )
    const bytes = await decompress(new Uint8Array(plain), env.compressed === 'gzip' ? 'gzip' : 'none')
    return new TextDecoder().decode(bytes)
  } catch {
    throw new EnvelopeError('decrypt', t('backup.envelope.decryptFail'))
  }
}
