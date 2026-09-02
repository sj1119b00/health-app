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

  it('새 봉투의 format은 gritset이다', async () => {
    const env = JSON.parse(await sealBackup(PLAIN, KEY))
    expect(ENVELOPE_FORMAT).toBe('gritset-drive-backup')
    expect(env.format).toBe('gritset-drive-backup')
  })

  // 개명 전 사용자의 드라이브 백업은 전부 format:'fitmate-drive-backup'이다.
  // 이게 깨지면 재설치한 아이폰 사용자가 기록을 복원하지 못한다.
  it('구 FitMate 봉투도 그대로 열린다', async () => {
    const env = JSON.parse(await sealBackup(PLAIN, KEY))
    env.format = 'fitmate-drive-backup'
    expect(await openBackup(JSON.stringify(env), KEY)).toBe(PLAIN)
  })

  it('아무 이름이나 받아주지는 않는다', async () => {
    const env = JSON.parse(await sealBackup(PLAIN, KEY))
    env.format = 'someother-drive-backup'
    await expect(openBackup(JSON.stringify(env), KEY)).rejects.toMatchObject({ kind: 'format' })
  })

  it('큰 페이로드(1MB급)도 왕복된다', async () => {
    const big = JSON.stringify({ version: 1, exercises: [], routines: [], settings: [], sessions: Array.from({ length: 3000 }, (_, i) => ({ id: i, note: 'x'.repeat(200) })) })
    const env = await sealBackup(big, KEY)
    expect(await openBackup(env, KEY)).toBe(big)
  })
})
