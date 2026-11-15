import { db } from '../db'
import { dateKey as localDate } from '../logic/calendar'
import { MAX_TRACKERS, type EntryValue, type Tracker, type TrackerEntry, type TrackerSpec } from './types'

/** 내 기록장 저장소(폰에만, 스펙 17.6). 보관(기록은 남는다)과 완전 삭제(기록도 지움) 둘 다 있다. */
const byUid = (uid: string) => db.trackers.where('uid').equals(uid).first()
const specKey = (s: TrackerSpec) => JSON.stringify([s.name, s.icon, s.kind, s.entryMode, s.fields, s.goal ?? null])
/** 기록장에서 설계도만 꺼낸다(비교·되돌리기용) */
export const specOf = (s: TrackerSpec): TrackerSpec => ({ name: s.name, icon: s.icon, kind: s.kind, entryMode: s.entryMode, fields: s.fields, ...(s.goal ? { goal: s.goal } : {}) })

/** 보관하지 않은 기록장(만든 순). archived: true면 보관함. */
export async function listTrackers(opts: { archived?: boolean } = {}): Promise<Tracker[]> {
  const all = await db.trackers.toArray()
  return all.filter((t) => !!t.archived === !!opts.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id ?? 0) - (b.id ?? 0))
}
export async function getTracker(uid: string): Promise<Tracker | undefined> { return byUid(uid) }
const activeCount = async () => (await db.trackers.toArray()).filter((t) => !t.archived).length

export async function createTracker(spec: TrackerSpec, sourceChatUid?: string, at = new Date()): Promise<Tracker> {
  return db.transaction('rw', db.trackers, async () => {
    if ((await activeCount()) >= MAX_TRACKERS) throw new Error('TRACKERS_FULL')
    const now = at.toISOString()
    const t: Tracker = { ...specOf(spec), uid: crypto.randomUUID(), createdAt: now, updatedAt: now, ...(sourceChatUid ? { sourceChatUid } : {}) }
    t.id = await db.trackers.add({ ...t })
    return t
  })
}
/** 설계도 바꾸기(이름·칸·목표). 칸 key는 그대로라 기록이 이어진다. 바꾸기 전·후를 돌려준다(되돌리기용). */
export async function updateTracker(uid: string, next: TrackerSpec): Promise<{ before: Tracker; after: Tracker }> {
  return db.transaction('rw', db.trackers, async () => {
    const before = await byUid(uid)
    if (!before) throw new Error('TRACKER_NOT_FOUND')
    const { goal: _goal, ...rest } = before
    const after: Tracker = { ...rest, ...specOf(next), updatedAt: new Date().toISOString() }
    await db.trackers.put(after)
    return { before, after }
  })
}
/** 채팅 제안 적용(스펙 17.2-5): 제안을 받은 뒤 기록장이 그대로일 때만(expected = 제안 때 설계도). 보관한 기록장은 바꾸지 않는다. */
export async function applyTrackerChange(uid: string, expected: TrackerSpec, next: TrackerSpec): Promise<Tracker> {
  return db.transaction('rw', db.trackers, async () => {
    const cur = await byUid(uid)
    if (!cur) throw new Error('TRACKER_NOT_FOUND')
    if (cur.archived || specKey(cur) !== specKey(expected)) throw new Error('TRACKER_CHANGED')
    const { goal: _goal, ...rest } = cur
    const after: Tracker = { ...rest, ...specOf(next), updatedAt: new Date().toISOString() }
    await db.trackers.put(after)
    return after
  })
}
/** 채팅에서 한 변경 되돌리기: 그 뒤로 아무도 안 바꿨을 때만(expected = 변경 직후 설계도) */
export async function restoreTrackerSpec(uid: string, prev: TrackerSpec, expected: TrackerSpec): Promise<void> {
  await db.transaction('rw', db.trackers, async () => {
    const cur = await byUid(uid)
    if (!cur || specKey(cur) !== specKey(expected)) throw new Error('TRACKER_CHANGED')
    const { goal: _goal, ...rest } = cur
    await db.trackers.put({ ...rest, ...specOf(prev), updatedAt: new Date().toISOString() })
  })
}
export async function archiveTracker(uid: string): Promise<void> {
  await db.trackers.where('uid').equals(uid).modify({ archived: true, archivedAt: new Date().toISOString() })
}
export async function unarchiveTracker(uid: string): Promise<void> {
  await db.transaction('rw', db.trackers, async () => {
    if ((await activeCount()) >= MAX_TRACKERS) throw new Error('TRACKERS_FULL')
    await db.trackers.where('uid').equals(uid).modify((t) => { delete t.archived; delete t.archivedAt })
  })
}
export async function setTrackerHomeHidden(uid: string, hidden: boolean): Promise<void> {
  await db.trackers.where('uid').equals(uid).modify((t) => { if (hidden) t.homeHidden = true; else delete t.homeHidden })
}
/** 채팅에서 만든 기록장 되돌리기: 아직 적은 게 없으면 지우고, 적은 게 있으면 보관(기록 보존) */
export async function deleteTrackerIfEmpty(uid: string): Promise<'deleted' | 'archived'> {
  return db.transaction('rw', db.trackers, db.trackerEntries, async () => {
    if (await db.trackerEntries.where('trackerUid').equals(uid).count()) { await archiveTracker(uid); return 'archived' as const }
    await db.trackers.where('uid').equals(uid).delete()
    return 'deleted' as const
  })
}
/** 완전히 지우기: 기록장과 적은 기록 모두(되돌릴 수 없음 — 부르기 전에 사용자 확인) */
export async function deleteTracker(uid: string): Promise<void> {
  await db.transaction('rw', db.trackers, db.trackerEntries, async () => {
    await db.trackerEntries.where('trackerUid').equals(uid).delete()
    await db.trackers.where('uid').equals(uid).delete()
  })
}

export async function addEntry(trackerUid: string, values: Record<string, EntryValue>, at = new Date()): Promise<TrackerEntry> {
  const e: TrackerEntry = { uid: crypto.randomUUID(), trackerUid, date: localDate(at), at: at.toISOString(), values }
  e.id = await db.trackerEntries.add({ ...e })
  return e
}
export async function updateEntry(uid: string, values: Record<string, EntryValue>): Promise<void> {
  await db.trackerEntries.where('uid').equals(uid).modify({ values })
}
export async function deleteEntry(uid: string): Promise<TrackerEntry | undefined> {
  const e = await db.trackerEntries.where('uid').equals(uid).first()
  if (e) await db.trackerEntries.delete(e.id!)
  return e
}
export async function restoreEntry(e: TrackerEntry): Promise<void> {
  const { id: _id, ...rest } = e
  if (!(await db.trackerEntries.where('uid').equals(e.uid).first())) await db.trackerEntries.add(rest)
}
/** 기록(시간순). sinceDate(YYYY-MM-DD)부터. */
export async function listEntries(trackerUid: string, sinceDate?: string): Promise<TrackerEntry[]> {
  const all = await db.trackerEntries.where('trackerUid').equals(trackerUid).toArray()
  return all.filter((e) => !sinceDate || e.date >= sinceDate).sort((a, b) => a.at.localeCompare(b.at))
}
