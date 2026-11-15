import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { addEntry, archiveTracker, createTracker, deleteEntry, deleteTracker, deleteTrackerIfEmpty, listEntries, listTrackers, restoreEntry, restoreTrackerSpec, setTrackerHomeHidden, unarchiveTracker, updateEntry, updateTracker } from './store'
import { MAX_TRACKERS, type TrackerSpec } from './types'

const protein: TrackerSpec = { name: '단백질', icon: 'protein', kind: 'nutrition', entryMode: 'multi', fields: [{ key: 'f1', name: '단백질', type: 'number', unit: 'g', min: 0, max: 300, decimals: 0, required: true, summary: 'sum' }, { key: 'f2', name: '음식', type: 'text', required: false }] } // i18n-ok: 테스트 데이터

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open() })

describe('내 기록장 저장소(스펙 17.6)', () => {
  it('creates up to ten active trackers', async () => {
    for (let i = 0; i < MAX_TRACKERS; i++) await createTracker({ ...protein, name: `기록${i}` }) // i18n-ok: 테스트 데이터
    await expect(createTracker(protein)).rejects.toThrow('TRACKERS_FULL')
    const first = (await listTrackers())[0]
    await archiveTracker(first.uid)
    await expect(createTracker(protein)).resolves.toMatchObject({ name: '단백질' }) // i18n-ok: 테스트 데이터
    await expect(unarchiveTracker(first.uid)).rejects.toThrow('TRACKERS_FULL')
  })
  it('entries keep their values when a field is renamed (keys are app-made)', async () => {
    const t = await createTracker(protein, 'chat-1')
    expect(t).toMatchObject({ sourceChatUid: 'chat-1' })
    await addEntry(t.uid, { f1: 30, f2: '닭가슴살' }, new Date('2026-11-08T08:00:00')) // i18n-ok: 테스트 데이터
    const { before } = await updateTracker(t.uid, { ...protein, fields: protein.fields.map((f) => (f.key === 'f1' ? { ...f, name: '단백질 양' } : f)) }) // i18n-ok: 테스트 데이터
    expect(before.fields[0].name).toBe('단백질') // i18n-ok: 테스트 데이터
    const [e] = await listEntries(t.uid)
    expect(e).toMatchObject({ date: '2026-11-08', values: { f1: 30 } })
  })
  it('delete with undo, edit in place', async () => {
    const t = await createTracker(protein)
    const e = await addEntry(t.uid, { f1: 25 })
    await updateEntry(e.uid, { f1: 28 })
    expect((await listEntries(t.uid))[0].values.f1).toBe(28)
    const gone = await deleteEntry(e.uid)
    expect(await listEntries(t.uid)).toEqual([])
    await restoreEntry(gone!)
    expect((await listEntries(t.uid))[0].values.f1).toBe(28)
  })
  it('archive hides from the active list and keeps entries; home hiding is a flag', async () => {
    const t = await createTracker(protein)
    await addEntry(t.uid, { f1: 25 })
    await setTrackerHomeHidden(t.uid, true)
    expect((await listTrackers())[0].homeHidden).toBe(true)
    await archiveTracker(t.uid)
    expect(await listTrackers()).toEqual([])
    expect((await listTrackers({ archived: true })).map((x) => x.uid)).toEqual([t.uid])
    expect(await listEntries(t.uid)).toHaveLength(1)
  })
  it('undo of a chat-made tracker deletes it when empty, archives it once used', async () => {
    const a = await createTracker(protein), b = await createTracker(protein)
    await addEntry(b.uid, { f1: 10 })
    expect(await deleteTrackerIfEmpty(a.uid)).toBe('deleted')
    expect(await deleteTrackerIfEmpty(b.uid)).toBe('archived')
    expect(await db.trackers.count()).toBe(1)
  })
  it('delete removes the tracker and its entries, and leaves other trackers alone', async () => {
    const a = await createTracker(protein), b = await createTracker(protein)
    await addEntry(a.uid, { f1: 10 }); await addEntry(b.uid, { f1: 20 })
    await deleteTracker(a.uid)
    expect((await listTrackers()).map((x) => x.uid)).toEqual([b.uid])
    expect(await db.trackerEntries.count()).toBe(1)
    expect(await listEntries(b.uid)).toHaveLength(1)
  })
  it('restores a previous spec only if nobody changed it since', async () => {
    const t = await createTracker(protein)
    const { after } = await updateTracker(t.uid, { ...protein, name: '단백질2' }) // i18n-ok: 테스트 데이터
    await restoreTrackerSpec(t.uid, protein, after)
    expect((await listTrackers())[0].name).toBe('단백질') // i18n-ok: 테스트 데이터
    const { after: again } = await updateTracker(t.uid, { ...protein, name: '단백질3' }) // i18n-ok: 테스트 데이터
    await updateTracker(t.uid, { ...protein, name: '손댐' }) // i18n-ok: 테스트 데이터
    await expect(restoreTrackerSpec(t.uid, protein, again)).rejects.toThrow('TRACKER_CHANGED')
  })
})
