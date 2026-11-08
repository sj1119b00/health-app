import { db } from '../db'
import { addForgotten, loadForgotten, memoryHash, removeForgotten } from './memory'
import type { AIChatRecord, AIMemoryItem, MemoryCandidate } from './types'

/**
 * AI 상담 요약·AI 기억 저장(폰에만, 스펙 9.2). 대화 원문은 저장하지 않는다.
 * 끝낼 때 모델을 부르지 않도록 매 턴 요약을 partial로 저장하고, 끝나면 complete로만 바꾼다.
 */
export const MEMORY_LIMIT = 30

export async function saveChat(rec: AIChatRecord): Promise<void> {
  await db.transaction('rw', db.aiChats, async () => {
    const cur = await db.aiChats.where('uid').equals(rec.uid).first()
    const { id: _id, ...rest } = rec
    if (cur) await db.aiChats.put({ ...rest, id: cur.id })
    else await db.aiChats.add({ ...rest })
  })
}
export async function finishChat(uid: string, at = new Date()): Promise<void> {
  await db.aiChats.where('uid').equals(uid).modify({ status: 'complete', endedAt: at.toISOString() })
}
/** 앱이 죽어 partial로 남은 대화를 끝난 것으로(지금 열려 있는 대화는 빼고). 끝낸 개수. */
export async function completeStaleChats(exceptUid?: string, at = new Date()): Promise<number> {
  return db.aiChats.filter((c) => c.status === 'partial' && c.uid !== exceptUid).modify({ status: 'complete', endedAt: at.toISOString() })
}
/** 최신순(시작 시각) */
export async function listChats(): Promise<AIChatRecord[]> {
  return (await db.aiChats.toArray()).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

export async function listMemory(): Promise<AIMemoryItem[]> {
  return (await db.aiMemory.toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
/**
 * 검사를 통과한 후보를 기억에 넣는다. 지운 기억과 같으면 버리고, 이미 있는 것과 같으면 갱신 시각만 바꾼다.
 * 가득 차면(30개) 더 넣지 않는다 — 사용자가 말한 것을 몰래 지우지 않고, 화면에서 지우라고 알린다.
 */
export async function rememberAll(cands: MemoryCandidate[], ctx: { chatUid: string; userTexts: string[] }, at = new Date()): Promise<AIMemoryItem[]> {
  const forgotten = new Set(loadForgotten())
  const added: AIMemoryItem[] = []
  const now = at.toISOString()
  await db.transaction('rw', db.aiMemory, async () => {
    const all = await db.aiMemory.toArray()
    for (const c of cands) {
      const h = memoryHash(c.text)
      if (forgotten.has(h)) continue
      const same = all.find((m) => memoryHash(m.text) === h)
      if (same) { await db.aiMemory.update(same.id!, { updatedAt: now }); continue }
      if (all.length >= MEMORY_LIMIT) continue
      const item: AIMemoryItem = { uid: crypto.randomUUID(), kind: c.kind, text: c.text, createdAt: now, updatedAt: now, sourceChatUid: ctx.chatUid }
      item.id = await db.aiMemory.add({ ...item })
      all.push(item); added.push(item)
    }
  })
  return added
}
/** 기억 지우기(확인창 없이 — 되돌리기 토스트가 있다). 같은 글은 다시 쓰지 않게 해시를 남긴다. */
export async function forgetMemory(uid: string): Promise<AIMemoryItem | undefined> {
  const item = await db.aiMemory.where('uid').equals(uid).first()
  if (!item) return undefined
  await db.aiMemory.delete(item.id!)
  addForgotten(memoryHash(item.text))
  return item
}
export async function restoreMemory(item: AIMemoryItem): Promise<void> {
  removeForgotten(memoryHash(item.text))
  const { id: _id, ...rest } = item
  if (!(await db.aiMemory.where('uid').equals(item.uid).first())) await db.aiMemory.add(rest)
}
/** 나 › AI "AI 기록 모두 지우기": 상담 요약과 기억(운동 기록·내 기록장은 그대로) */
export async function clearAIRecords(): Promise<void> {
  await db.transaction('rw', db.aiChats, db.aiMemory, async () => { await db.aiChats.clear(); await db.aiMemory.clear() })
}
