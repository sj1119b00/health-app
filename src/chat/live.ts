import { useEffect, useReducer } from 'react'
import type { Provider } from '../ai/controller'
import { ChatSession } from './session'

/**
 * 지금 이어 가는 상담 하나(앱이 켜져 있는 동안). 채팅 화면을 떠나도(뒤로·다른 탭·떠 있는 채팅 버튼) 대화는 끝나지 않고,
 * 다시 열면 그대로 이어진다 — 기다리던 답도 그사이 도착한다. 끝내기는 채팅 화면의 [끝내기]·[새 상담]뿐.
 * 앱을 닫으면 메모리에서 사라지고, 저장된 "진행 중" 대화는 다음 상담을 열 때 completeStaleChats가 정리한다.
 */
export interface LiveChat {
  session: ChatSession
  provider: Provider
  /** 입력창에 적다 만 글(화면을 다시 열어도 남게) */
  draft: string
}

let live: LiveChat | null = null
const subs = new Set<() => void>()
const notify = () => subs.forEach((f) => f())

/** 이어 갈 대화(없거나 끝났으면 새로 만든다) */
export function liveChat(provider: Provider): LiveChat {
  if (!live || live.provider !== provider || live.session.closed) live = { session: new ChatSession({ provider }, notify), provider, draft: '' }
  return live
}
/** [새 상담]: 지금 대화를 버리고 새 대화 */
export function freshChat(provider: Provider): LiveChat {
  live?.session.dispose()
  live = null
  const next = liveChat(provider)
  notify()
  return next
}
/** 입력창에 적다 만 글을 그 대화에 남긴다(다시 열면 그대로) */
export function keepDraft(session: ChatSession, draft: string): void {
  if (live?.session === session) live.draft = draft
}
/** 대화가 바뀔 때마다(질문·답·끝) 부른다. 돌려준 함수로 그만 듣는다. */
export function subscribeChat(fn: () => void): () => void {
  subs.add(fn)
  return () => { subs.delete(fn) }
}
/** 이어 갈 대화가 있으면 그 상태(떠 있는 채팅 버튼 표시용) */
export function chatPeek(): { turns: number; busy: boolean } | null {
  if (!live || live.session.closed || !live.session.turns.length) return null
  return { turns: live.session.turns.length, busy: live.session.busy }
}
/** 대화가 바뀌면 다시 그린다 */
export function useChatChanges(): void {
  const [, bump] = useReducer((x: number) => x + 1, 0)
  useEffect(() => subscribeChat(bump), [])
}
/** 테스트용: 이어 가던 대화를 버린다 */
export function resetLiveChat(): void {
  live?.session.dispose()
  live = null
}
