import { describe, it, expect } from 'vitest'
import {
  representativeWeight, metTarget, shouldRaise,
  workingWeight, sessionReps, learnCeiling, sameWeightRun, decideProgression,
} from './progression'
import type { SessionEntry, SetRecord } from '../types'

const set = (status: SetRecord['status'], weight: number, reps: number): SetRecord => ({ status, weight, reps })

const entry = (sets: SetRecord[], over: Partial<SessionEntry> = {}): SessionEntry =>
  ({ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets, ...over })

describe('representativeWeight', () => {
  it('가장 많이 든 무게(동률이면 높은 쪽)', () => {
    expect(representativeWeight([set('done', 60, 10), set('done', 50, 8), set('done', 60, 9)])).toBe(60)
  })
})

describe('metTarget', () => {
  it('모든 세트가 목표 무게·횟수 이상, 스킵 없음 → true', () => {
    expect(metTarget(entry([set('done', 60, 10), set('done', 60, 11)]))).toBe(true)
  })
  it('세트 수 부족 → false', () => {
    expect(metTarget(entry([set('done', 60, 10)], { targetSets: 3 }))).toBe(false)
  })
  it('스킵 있으면 false', () => {
    expect(metTarget(entry([set('done', 60, 10), set('skipped', 0, 0)]))).toBe(false)
  })
  it('횟수 미달이면 false', () => {
    expect(metTarget(entry([set('done', 60, 8), set('done', 60, 10)]))).toBe(false)
  })
})

describe('shouldRaise (2-for-2)', () => {
  const ok = entry([set('done', 60, 10), set('done', 60, 10)])
  const bad = entry([set('done', 60, 8), set('done', 60, 10)])
  it('최근 2회 연속 달성 → true', () => expect(shouldRaise([ok, ok])).toBe(true))
  it('1회뿐이면 false', () => expect(shouldRaise([ok])).toBe(false))
  it('직전이 미달이면 false', () => expect(shouldRaise([bad, ok])).toBe(false)) // [newest, prev]
})

// ── 기록 기반 자가학습 ──────────────────────────────────────
// 세션(날짜 + 균일 세트) 헬퍼. n개 세트가 모두 weight×reps.
const sess = (date: string, weight: number, reps: number, n = 3) =>
  ({ date, entry: entry(Array.from({ length: n }, () => set('done', weight, reps))) })

describe('workingWeight', () => {
  it('최빈(≥2), 동률은 높은 쪽', () => {
    expect(workingWeight([set('done', 100, 5), set('done', 100, 5), set('done', 60, 8)])).toBe(100)
  })
  it('전부 다른 무게면 총 반복수 최다(헤비싱글 무시)', () => {
    // 동률(전부 5회)이면 높은 쪽 → 100
    expect(workingWeight([set('done', 100, 5), set('done', 80, 5), set('done', 60, 5)])).toBe(100)
    // 60×10이 80×3보다 반복수 많음 → 60 (단발 헤비싱글 납치 방지)
    expect(workingWeight([set('done', 60, 10), set('done', 80, 3)])).toBe(60)
  })
  it('skipped 제외', () => {
    expect(workingWeight([set('skipped', 50, 0), set('done', 60, 5), set('done', 60, 5)])).toBe(60)
  })
})

describe('sessionReps', () => {
  it('작업무게 부근 reps 중앙값(MIN 아님), skipped 제외', () => {
    expect(sessionReps(entry([set('done', 60, 10), set('done', 60, 10), set('done', 60, 6)]), 2.5)).toBe(10)
    expect(sessionReps(entry([set('done', 60, 8)]), 2.5)).toBe(8)
  })
})

describe('learnCeiling', () => {
  it('과거 증량 시점의 직전 무게 reps를 학습', () => {
    // newest-first: 62.5로 올린 직전 60kg에서 12회 → 천장 12
    const hist = [sess('2026-06-10', 62.5, 8), sess('2026-06-07', 60, 12), sess('2026-06-04', 60, 10)]
    expect(learnCeiling(hist, 2.5, 10).ceiling).toBe(12)
  })
  it('증량 이력 없으면 콜드스타트 goalTop+2, lowConfidence', () => {
    const hist = [sess('2026-06-07', 60, 8), sess('2026-06-04', 60, 8)]
    const r = learnCeiling(hist, 2.5, 10)
    expect(r.ceiling).toBe(12)
    expect(r.lowConfidence).toBe(true)
  })
})

describe('sameWeightRun', () => {
  it('최신부터 같은 작업무게 구간 reps', () => {
    const hist = [sess('2026-06-10', 60, 12), sess('2026-06-07', 60, 11), sess('2026-06-04', 57.5, 10)]
    expect(sameWeightRun(hist, 2.5)).toEqual([12, 11])
  })
})

describe('decideProgression', () => {
  it('build: 반복수 상승 중', () => {
    const h = [sess('2026-06-10', 60, 10), sess('2026-06-07', 60, 9)]
    expect(decideProgression(h, 2.5, 10).kind).toBe('build')
  })
  it('bump: 천장 부근 정체 → +증분', () => {
    const h = [sess('2026-06-10', 60, 12), sess('2026-06-07', 60, 12)]
    const d = decideProgression(h, 2.5, 10)
    expect(d.kind).toBe('bump')
    if (d.kind === 'bump') expect(d.weight).toBe(62.5)
  })
  it('deload decline: 반복수 하락', () => {
    const h = [sess('2026-06-10', 60, 6), sess('2026-06-07', 60, 9)]
    const d = decideProgression(h, 2.5, 10)
    expect(d.kind).toBe('deload')
    if (d.kind === 'deload') expect(d.reason).toBe('decline')
  })
  it('deload stuck: 저반복 정체(너무 무거움)', () => {
    const h = [sess('2026-06-10', 100, 4), sess('2026-06-07', 100, 4)]
    const d = decideProgression(h, 5, 10)
    expect(d.kind).toBe('deload')
    if (d.kind === 'deload') expect(d.reason).toBe('stuck')
  })
  it('<2 세션이면 build', () => {
    expect(decideProgression([sess('2026-06-10', 60, 12)], 2.5, 10).kind).toBe('build')
  })
  it('디로드 무게는 항상 ≥1증분 하락', () => {
    const h = [sess('2026-06-10', 100, 4), sess('2026-06-07', 100, 4)]
    const d = decideProgression(h, 5, 10)
    if (d.kind === 'deload') expect(d.weight).toBeLessThanOrEqual(95)
  })
})
