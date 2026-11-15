import type { ChatBlock, Rich } from './types'

/**
 * 읽는 속도에 맞춘 공개(스펙 6.2): 다음 블록은 앞 블록의 조립 모션이 끝나고 읽을 시간이 지난 뒤.
 * 글 = min(1.6초, 0.25초 + 글자 수 × 0.02초), 시각 자료 = 0.7초, 그 밖 0.3초. 탭·아래로 스크롤·[모두 보기]면 남은 걸 바로 다 펼친다.
 * 날아오는 방향(스펙 6.3 표): 선·숫자 왼쪽 위, 표 오른쪽 위, 순서도 왼쪽 아래, 막대 오른쪽, 루틴 비교 아래에서 크게, 루틴 카드 오른쪽 아래,
 * 몸 지도 왼쪽, 한 주 계획 위, 칩 톡, 위젯 오른쪽, 글 아래에서 살짝.
 */
const VISUAL = new Set<ChatBlock['t']>(['stat', 'line', 'bars', 'table', 'flow', 'bodyMap', 'weekPlan', 'widget', 'knowledge', 'routineDiff', 'routineCard', 'trackerProposal', 'trackerChange', 'trackerDelete'])
const textLen = (r: Rich) => r.reduce((n, s) => n + ('s' in s ? [...s.s].length : 4), 0)

export function readMs(b: ChatBlock): number {
  if (b.t === 'text') return Math.min(1600, 250 + textLen(b.text) * 20)
  return VISUAL.has(b.t) ? 700 : 300
}
type From = { ax: string; ay: string; ar: string } | 'up' | 'pop'
const fly = (ax: number, ay: number, ar = 0): From => ({ ax: `${ax}px`, ay: `${ay}px`, ar: `${ar}deg` })
export const BLOCK_FROM: Record<ChatBlock['t'], From> = {
  text: 'up', stat: fly(-190, -150, -6), line: fly(-190, -150, -6), knowledge: fly(-170, -130, -5),
  table: fly(190, -150, 6), flow: fly(-170, 140, 4), bars: fly(200, 20, -3),
  routineDiff: fly(0, 220), trackerProposal: fly(0, 220), trackerChange: fly(0, 220), trackerDelete: fly(0, 220),
  routineCard: fly(160, 140, -4), bodyMap: fly(-160, 0, 3), weekPlan: fly(0, -160), widget: fly(160, 60, 4),
  chips: 'pop', offTopic: 'up', safety: 'up', notice: 'up',
}
/** 그 블록의 등장 모션 길이(조립 0.6초, 글 0.4초, 톡 0.42초) */
export function motionMs(b: ChatBlock): number {
  const f = BLOCK_FROM[b.t]
  return f === 'up' ? 400 : f === 'pop' ? 420 : 600
}
export function revealDelay(prev: ChatBlock): number { return motionMs(prev) + readMs(prev) }
