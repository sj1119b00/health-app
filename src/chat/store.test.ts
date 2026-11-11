import { beforeEach, describe, expect, it } from 'vitest'
import Dexie from 'dexie'
import { db } from '../db'
import { clearAIRecords, completeStaleChats, finishChat, forgetMemory, listChats, listMemory, rememberAll, restoreMemory, saveChat, MEMORY_LIMIT } from './store'
import { loadForgotten, memoryHash } from './memory'
import type { AIChatRecord } from './types'

const chat = (uid: string, over: Partial<AIChatRecord> = {}): AIChatRecord => ({ uid, startedAt: '2026-11-08T10:00:00.000Z', lang: 'ko', title: '벤치가 안 느는 이유', lines: ['요약'], turns: 1, applied: [], trackers: [], declined: 0, status: 'partial', ...over }) // i18n-ok: 테스트 데이터

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open() })

describe('Dexie v4 — AI 상담·기억·기록장 테이블(스펙 9.2·17.6)', () => {
  it('v4 opens an existing v3 database with every old row intact', async () => {
    db.close(); await Dexie.delete('health-routine-db')
    const old = new Dexie('health-routine-db')
    old.version(3).stores({ exercises: '++id, name, muscle, equipment', routines: '++id, order', sessions: '++id, routineId, date', settings: 'id', bodyMetrics: '++id, date' })
    await old.table('routines').add({ name: 'A', order: 0, exercises: [] })
    await old.table('bodyMetrics').add({ date: '2026-11-01', weightKg: 72 })
    old.close()
    await db.open()
    expect(await db.routines.count()).toBe(1)
    expect(await db.bodyMetrics.count()).toBe(1)
    expect(await db.aiChats.count()).toBe(0)
    expect(await db.trackers.count()).toBe(0)
  })
})

describe('지난 상담 요약', () => {
  it('saveChat upserts by uid (each turn rewrites the same partial record)', async () => {
    await saveChat(chat('c1'))
    await saveChat(chat('c1', { turns: 2, lines: ['하나', '둘'] })) // i18n-ok: 테스트 데이터
    expect(await db.aiChats.count()).toBe(1)
    expect((await listChats())[0]).toMatchObject({ uid: 'c1', turns: 2, status: 'partial' })
  })
  it('finishChat closes locally; stale partial chats close on the next launch except the open one', async () => {
    await saveChat(chat('done')); await finishChat('done', new Date('2026-11-08T11:00:00Z'))
    await saveChat(chat('crashed', { startedAt: '2026-11-07T10:00:00.000Z' }))
    await saveChat(chat('open', { startedAt: '2026-11-08T12:00:00.000Z' }))
    expect(await completeStaleChats('open')).toBe(1)
    const byUid = Object.fromEntries((await listChats()).map((c) => [c.uid, c]))
    expect(byUid.done).toMatchObject({ status: 'complete', endedAt: '2026-11-08T11:00:00.000Z' })
    expect(byUid.crashed.status).toBe('complete')
    expect(byUid.open.status).toBe('partial')
    expect((await listChats()).map((c) => c.uid)).toEqual(['open', 'done', 'crashed']) // 최신순
  })
})

describe('AI 기억', () => {
  const said = ['왼쪽 어깨가 아파서 머리 위로 미는 건 피하고 싶어', '버피는 싫어'] // i18n-ok: 테스트 데이터
  it('stores new candidates once, refreshing the same memory instead of duplicating it', async () => {
    const first = await rememberAll([{ kind: 'condition', text: '왼쪽 어깨 통증 — 머리 위로 미는 동작 조심' }, { kind: 'dislike', text: '버피' }], { chatUid: 'c1', userTexts: said }) // i18n-ok: 테스트 데이터
    expect(first.map((m) => m.kind)).toEqual(['condition', 'dislike'])
    const again = await rememberAll([{ kind: 'dislike', text: ' 버피 ' }], { chatUid: 'c2', userTexts: said }) // i18n-ok: 테스트 데이터
    expect(again).toEqual([])
    expect(await db.aiMemory.count()).toBe(2)
  })
  it('a forgotten memory is never written again, and undo brings it back', async () => {
    const [m] = await rememberAll([{ kind: 'dislike', text: '버피' }], { chatUid: 'c1', userTexts: said }) // i18n-ok: 테스트 데이터
    const removed = await forgetMemory(m.uid)
    expect(removed?.uid).toBe(m.uid)
    expect(loadForgotten()).toContain(memoryHash('버피')) // i18n-ok: 테스트 데이터
    expect(await rememberAll([{ kind: 'dislike', text: '버피' }], { chatUid: 'c2', userTexts: said })).toEqual([]) // i18n-ok: 테스트 데이터
    await restoreMemory(removed!)
    expect((await listMemory()).map((x) => x.uid)).toEqual([m.uid])
    expect(loadForgotten()).not.toContain(memoryHash('버피')) // i18n-ok: 테스트 데이터
  })
  it('stops adding at the limit instead of silently deleting what the user told', async () => {
    const many = Array.from({ length: MEMORY_LIMIT + 3 }, (_, i) => ({ kind: 'preference' as const, text: `선호 ${'가나다라마바사아자차카타파하'[i % 14]}${'가나다'[Math.floor(i / 14)]}` })) // i18n-ok: 테스트 데이터
    await rememberAll(many, { chatUid: 'c1', userTexts: [] })
    expect(await db.aiMemory.count()).toBe(MEMORY_LIMIT)
  })
  it('clearAIRecords wipes chats and memory but keeps workout data', async () => {
    await db.routines.add({ name: 'A', order: 0, exercises: [] })
    await saveChat(chat('c1')); await rememberAll([{ kind: 'goal', text: '근육 늘리기' }], { chatUid: 'c1', userTexts: [] }) // i18n-ok: 테스트 데이터
    await clearAIRecords()
    expect(await db.aiChats.count()).toBe(0)
    expect(await db.aiMemory.count()).toBe(0)
    expect(await db.routines.count()).toBe(1)
  })
})
