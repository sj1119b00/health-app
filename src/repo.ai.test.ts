import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { exportAll, importAll, mergeBackup } from './repo'
import type { BackupData } from './logic/backup'

const chat = { uid: 'c1', startedAt: '2026-11-08T10:00:00.000Z', endedAt: '2026-11-08T10:10:00.000Z', lang: 'ko' as const, title: '단백질', lines: ['하루 단백질 안내'], turns: 1, applied: [], trackers: [], declined: 0, status: 'complete' as const } // i18n-ok: 테스트 데이터
const memory = { uid: 'm1', kind: 'goal' as const, text: '근육 늘리기', createdAt: '2026-11-08T10:00:00.000Z', updatedAt: '2026-11-08T10:00:00.000Z', sourceChatUid: 'c1' } // i18n-ok: 테스트 데이터
const tracker = { uid: 't1', name: '물', icon: 'water' as const, kind: 'water' as const, entryMode: 'multi' as const, fields: [{ key: 'f1', name: '물', type: 'number' as const, unit: 'ml', required: true, summary: 'sum' as const }], createdAt: '2026-11-08T10:00:00.000Z', updatedAt: '2026-11-08T10:00:00.000Z' } // i18n-ok: 테스트 데이터
const entry = { uid: 'e1', trackerUid: 't1', date: '2026-11-08', at: '2026-11-08T11:00:00.000Z', values: { f1: 500 } }
const base = (): BackupData => ({ version: 1, exercises: [], routines: [], sessions: [], settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }] })

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open() })

describe('백업에 AI 상담·기억·내 기록장 포함(스펙 9.2·17.6)', () => {
  it('export includes AI records and trackers', async () => {
    await db.aiChats.add(chat); await db.aiMemory.add(memory); await db.trackers.add(tracker); await db.trackerEntries.add(entry)
    const out = await exportAll()
    expect(out.version).toBe(1)
    expect(out.aiChats?.map((c) => c.uid)).toEqual(['c1'])
    expect(out.aiMemory?.map((m) => m.uid)).toEqual(['m1'])
    expect(out.trackers?.map((t) => t.uid)).toEqual(['t1'])
    expect(out.trackerEntries?.map((e) => e.uid)).toEqual(['e1'])
  })
  it('a full restore brings them back; an old backup without them empties them (matches the file)', async () => {
    await importAll({ ...base(), aiChats: [chat], aiMemory: [memory], trackers: [tracker], trackerEntries: [entry] })
    expect(await db.trackerEntries.count()).toBe(1)
    await importAll(base())
    expect(await db.aiChats.count()).toBe(0)
    expect(await db.trackers.count()).toBe(0)
  })
  it('merge keeps the phone first and adds only unknown uids', async () => {
    await db.trackers.add({ ...tracker, name: '폰 쪽 이름' }) // i18n-ok: 테스트 데이터
    const r = await mergeBackup({ ...base(), aiChats: [chat], aiMemory: [memory], trackers: [tracker, { ...tracker, uid: 't2' }], trackerEntries: [entry, { ...entry, uid: 'e2' }] })
    expect(r).toMatchObject({ trackers: 1, trackerEntries: 2 })
    expect((await db.trackers.where('uid').equals('t1').first())?.name).toBe('폰 쪽 이름') // i18n-ok: 테스트 데이터
    expect(await db.aiChats.count()).toBe(1)
    expect(await db.aiMemory.count()).toBe(1)
    await mergeBackup({ ...base(), aiChats: [chat], aiMemory: [memory] })
    expect(await db.aiChats.count()).toBe(1)
  })
})
