import { describe, it, expect } from 'vitest'
import { onRecAccept, onRecDecline, REC_DECLINE_LIMIT } from './recDecline'
import { DEFAULT_SETTINGS } from '../types'

const base = { ...DEFAULT_SETTINGS }

describe('recDecline', () => {
  it('거절 한도는 3', () => {
    expect(REC_DECLINE_LIMIT).toBe(3)
  })

  it('거절: 0→1, 팝업 없음', () => {
    expect(onRecDecline({ ...base })).toEqual({ next: { ...base, recDeclineStreak: 1 }, ask: false })
  })

  it('거절: 1→2, 팝업 없음', () => {
    const r = onRecDecline({ ...base, recDeclineStreak: 1 })
    expect(r).toEqual({ next: { ...base, recDeclineStreak: 2 }, ask: false })
  })

  it('거절: 2→한도 도달이면 팝업 + streak 0 리셋', () => {
    const r = onRecDecline({ ...base, recDeclineStreak: 2 })
    expect(r.ask).toBe(true)
    expect(r.next.recDeclineStreak).toBe(0)
  })

  it('영구 면제면 거절해도 무변경·팝업 없음', () => {
    const s = { ...base, recDeclineStreak: 2, recNeverAskDisable: true }
    expect(onRecDecline(s)).toEqual({ next: s, ask: false })
  })

  it('수락: streak를 0으로 리셋', () => {
    expect(onRecAccept({ ...base, recDeclineStreak: 2 }).recDeclineStreak).toBe(0)
  })

  it('수락: 이미 0이면 동일 객체(불필요한 저장 방지)', () => {
    const s = { ...base }
    expect(onRecAccept(s)).toBe(s)
  })
})
