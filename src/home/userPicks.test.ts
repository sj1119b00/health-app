import { describe, expect, it } from 'vitest'
import type { AgentContext } from '../agent/types'
import type { Exercise, Session } from '../types'
import { DEFAULT_ORDER, emptyLayout, fillOf, homeItems, mergeLayout, moveCard, readLayout, setUserPick, type HomeLayout } from './blueprint'
import { makeBlueprintPrompt } from './composePrompt'
import { composeInput, exerciseChoices, type HomeData } from './widgets'

// 사용자가 카드 상세에서 고른 것(대상 운동·흐름·순서)은 AI가 다시 짜도 덮어쓰지 않는다.
const ANALYSIS = '벤치프레스가 꾸준히 올라가요' // i18n-ok: 테스트 데이터
const NOW = new Date(2026, 10, 4)
const AI: HomeLayout = { ...emptyLayout(), fills: { lineEx: { exerciseId: 1, analysis: ANALYSIS }, flow: { flow: { nodes: ['A', 'B'], cycle: true }, analysis: ANALYSIS } }, composedAt: NOW.toISOString() }

describe('user picks over AI fills', () => {
  it('a user exercise replaces the AI exercise and drops the AI analysis written about the other one', () => {
    const l = setUserPick(AI, 'lineEx', { exerciseId: 2 })
    expect(fillOf(l, 'lineEx')).toEqual({ exerciseId: 2 })
    expect(homeItems(l).find((i) => i.type === 'lineEx')).toMatchObject({ exerciseId: 2 })
  })
  it('keeps the analysis when AI already wrote it for the exercise the user picked', () => {
    expect(fillOf(setUserPick(AI, 'lineEx', { exerciseId: 1 }), 'lineEx')).toEqual({ exerciseId: 1, analysis: ANALYSIS })
  })
  it('"my routine rotation" replaces the AI flow (and its analysis)', () => {
    expect(fillOf(setUserPick(AI, 'flow', { flow: 'routine' }), 'flow')).toEqual({})
  })
  it('clearing the pick goes back to the AI choice', () => {
    const l = setUserPick(setUserPick(AI, 'lineEx', { exerciseId: 2 }), 'lineEx', undefined)
    expect(fillOf(l, 'lineEx')).toEqual({ exerciseId: 1, analysis: ANALYSIS })
  })
  it('a new AI composition keeps the user pick (AI fill is stored but the user pick wins)', () => {
    const merged = mergeLayout(setUserPick(AI, 'lineEx', { exerciseId: 2 }), { order: [...DEFAULT_ORDER].reverse(), fills: { lineEx: { exerciseId: 3, analysis: ANALYSIS } } }, NOW)
    expect(merged.user).toEqual({ lineEx: { exerciseId: 2 } })
    expect(merged.fills.lineEx?.exerciseId).toBe(3)
    expect(fillOf(merged, 'lineEx')).toEqual({ exerciseId: 2 })
  })
  it('saved picks survive reading; malformed ones are dropped', () => {
    const raw = JSON.parse(JSON.stringify({ ...AI, user: { lineEx: { exerciseId: 2 }, beforeAfter: { exerciseId: -1 }, partSets: { exerciseId: 2 }, flow: { flow: 'routine' }, nope: { exerciseId: 1 } } }))
    expect(readLayout(raw)?.user).toEqual({ lineEx: { exerciseId: 2 }, flow: { flow: 'routine' } })
    expect(readLayout({ ...AI, user: 'x' })?.user).toBeUndefined()
  })
})

describe('user order (move up/down)', () => {
  const shown = (l: HomeLayout) => homeItems(l).map((i) => i.type)
  it('moves a card one place in the visible order and pins it there', () => {
    const before = shown(emptyLayout())
    const l = moveCard(emptyLayout(), 'lineEx', -1)
    const i = before.indexOf('lineEx')
    expect(shown(l).indexOf('lineEx')).toBe(i - 1)
    expect(l.pinned).toEqual(['lineEx'])
  })
  it('does nothing past either end', () => {
    const first = shown(emptyLayout())[0], last = shown(emptyLayout()).at(-1)!
    expect(moveCard(emptyLayout(), first, -1)).toEqual(emptyLayout())
    expect(moveCard(emptyLayout(), last, 1)).toEqual(emptyLayout())
  })
  it('keeps hidden cards hidden and in the order', () => {
    const l = moveCard({ ...emptyLayout(), hidden: ['partSets'] }, 'tablePR', -1)
    expect(l.order).toHaveLength(DEFAULT_ORDER.length)
    expect(l.order).toContain('partSets')
    expect(shown(l)).not.toContain('partSets')
  })
  it('the AI reorder never moves a card the user moved', () => {
    const l = moveCard(moveCard(emptyLayout(), 'rankBars', -1), 'rankBars', -1)
    const at = shown(l).indexOf('rankBars')
    const merged = mergeLayout(l, { order: [...DEFAULT_ORDER].reverse(), fills: {} }, NOW)
    expect(shown(merged).indexOf('rankBars')).toBe(at)
  })
})

describe('AI request carries the user picks', () => {
  const EX: Exercise[] = [1, 2, 3].map((id) => ({ id, name: `E${id}`, muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 })) // i18n-ok: 테스트 데이터
  const sessions: Session[] = []
  for (let w = 0; w < 8; w++) for (const id of [1, 2]) sessions.push({ id: sessions.length + 1, routineId: id, date: new Date(2026, 10, 2 - w * 7, 19).toISOString(), note: '', entries: [{ exerciseId: id, targetWeight: 60, targetReps: 8, targetSets: 1, sets: [{ status: 'done', weight: 60 + w, reps: 8 }] }] })
  const data: HomeData = { sessions, exercises: EX, body: [], now: NOW, exName: (id) => `E${id}`, routineName: (id) => `R${id}` }
  it('choices = exercises with enough records for that card', () => {
    expect(exerciseChoices('lineEx', data).sort()).toEqual([1, 2])
    expect(exerciseChoices('beforeAfter', data)).toEqual([])
  })
  it('composeInput and the prompt tell AI which exercise the user chose', () => {
    const input = composeInput(data, [1, 2], setUserPick(emptyLayout(), 'lineEx', { exerciseId: 2 }))
    expect(input.chosen).toEqual({ lineEx: 2 })
    const p = JSON.parse(makeBlueprintPrompt({ date: '2026-11-04', facts: [], catalog: [], routines: [], sessions: [], consultation: [] } as unknown as AgentContext, [], input))
    expect(p.data.chosen).toEqual({ lineEx: 2 })
    expect(p.instruction).toContain('data.chosen')
  })
  it('a picked exercise the card can no longer draw is not sent as chosen (AI would have to use an id the parser rejects)', () => {
    // 3번 운동은 기록이 없어 lineEx 선택지(exerciseIds)에 없다 — chosen에 넣으면 "그 id를 그대로 써라"와 파서 거부가 부딪혀 홈 구성 전체가 실패한다
    const input = composeInput(data, [3, 1, 2], setUserPick(emptyLayout(), 'lineEx', { exerciseId: 3 }))
    expect(input.exercises.lineEx).not.toContain(3)
    expect(input.chosen).toEqual({})
  })
})
