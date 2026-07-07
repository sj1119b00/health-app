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
// 목표별 반복수 범위
const HYP = { lo: 8, hi: 12 } // 근비대
const STR = { lo: 3, hi: 5 } // 근력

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
    expect(learnCeiling(hist, 2.5, HYP).ceiling).toBe(12)
  })
  it('증량 이력 없으면 콜드스타트=목표범위 상한, lowConfidence', () => {
    const hist = [sess('2026-06-07', 60, 8), sess('2026-06-04', 60, 8)]
    const r = learnCeiling(hist, 2.5, HYP)
    expect(r.ceiling).toBe(12) // hi
    expect(r.lowConfidence).toBe(true)
  })
  it('근력 콜드스타트 천장은 5(목표 상한), 7 아님', () => {
    const hist = [sess('2026-06-07', 100, 5), sess('2026-06-04', 100, 5)]
    expect(learnCeiling(hist, 5, STR).ceiling).toBe(5)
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
    expect(decideProgression(h, 2.5, HYP).kind).toBe('build')
  })
  it('bump: 천장 부근 정체 → +증분, 리셋=범위 하한', () => {
    const h = [sess('2026-06-10', 60, 12), sess('2026-06-07', 60, 12)]
    const d = decideProgression(h, 2.5, HYP)
    expect(d.kind).toBe('bump')
    if (d.kind === 'bump') { expect(d.weight).toBe(62.5); expect(d.repsReset).toBe(8) }
  })
  it('deload decline: 반복수 하락', () => {
    const h = [sess('2026-06-10', 60, 6), sess('2026-06-07', 60, 9)]
    const d = decideProgression(h, 2.5, HYP)
    expect(d.kind).toBe('deload')
    if (d.kind === 'deload') expect(d.reason).toBe('decline')
  })
  it('deload stuck: 저반복 정체(너무 무거움)', () => {
    const h = [sess('2026-06-10', 100, 4), sess('2026-06-07', 100, 4)]
    const d = decideProgression(h, 5, HYP)
    expect(d.kind).toBe('deload')
    if (d.kind === 'deload') expect(d.reason).toBe('stuck')
  })
  it('<2 세션이면 build', () => {
    expect(decideProgression([sess('2026-06-10', 60, 12)], 2.5, HYP).kind).toBe('build')
  })
  it('디로드 무게는 항상 ≥1증분 하락', () => {
    const h = [sess('2026-06-10', 100, 4), sess('2026-06-07', 100, 4)]
    const d = decideProgression(h, 5, HYP)
    if (d.kind === 'deload') expect(d.weight).toBeLessThanOrEqual(95)
  })

  // ── 근력 목표(저반복)에서도 정상 동작해야 한다(리뷰 P0/R2 회귀 방지) ──
  it('근력: 5×5를 2세션 채우면 bump(영구 build 아님)', () => {
    const h = [sess('2026-06-10', 100, 5), sess('2026-06-07', 100, 5)]
    const d = decideProgression(h, 5, STR)
    expect(d.kind).toBe('bump')
    if (d.kind === 'bump') { expect(d.weight).toBe(105); expect(d.repsReset).toBe(3) }
  })
  it('근력: 4회 정체는 아직 build(천장 5 미도달 — 조기 bump 방지)', () => {
    const h = [sess('2026-06-10', 100, 4), sess('2026-06-07', 100, 4)]
    expect(decideProgression(h, 5, STR).kind).toBe('build')
  })
  it('근력: 3회 정체는 build(범위 안, 천장 전)', () => {
    const h = [sess('2026-06-10', 100, 3), sess('2026-06-07', 100, 3)]
    expect(decideProgression(h, 5, STR).kind).toBe('build')
  })
  it('근력: 2회 정체는 stuck(범위 하한−1 이하 = 너무 무거움 — R2 사각 해소)', () => {
    const h = [sess('2026-06-10', 100, 2), sess('2026-06-07', 100, 2)]
    const d = decideProgression(h, 5, STR)
    expect(d.kind).toBe('deload')
    if (d.kind === 'deload') expect(d.reason).toBe('stuck')
  })

  // ── P0-4: 사용자의 일관된 reps 패턴이 목표범위 밖이면 범위를 강제하지 않는다 ──
  it('P0-4: 근비대 목표인데 늘 5회(5×5 스타일) → stuck 오판 없이 5회 천장으로 bump', () => {
    // 일관된 5회 ×3세션 → 패턴=5(범위 8~12 밖) → 천장 5로 따라감
    const h = [sess('2026-06-10', 100, 5), sess('2026-06-07', 100, 5), sess('2026-06-04', 100, 5)]
    const d = decideProgression(h, 5, HYP)
    expect(d.kind).toBe('bump') // deload(stuck) 아님
    if (d.kind === 'bump') { expect(d.weight).toBe(105); expect(d.repsReset).toBe(5) }
  })
  it('P0-4: 표본 2세션뿐이면 패턴 미확정 → 기존대로 stuck(콜드스타트 위양성 방지)', () => {
    const h = [sess('2026-06-10', 100, 5), sess('2026-06-07', 100, 5)]
    expect(decideProgression(h, 5, HYP).kind).toBe('deload')
  })
  it('P0-4: 늘 18회 고반복 → 천장을 범위(≤16)로 끌어내리지 않고 18을 따라감', () => {
    const h = [sess('2026-06-10', 30, 18), sess('2026-06-07', 30, 18), sess('2026-06-04', 30, 18)]
    const d = decideProgression(h, 2.5, HYP)
    expect(d.ceiling).toBe(18) // 기존이면 range.hi+4=16으로 클램프됐다
    expect(d.kind).toBe('bump') // 자기 천장(18)을 채운 정체 → 증량
  })
  it('P0-4: 들쭉날쭉한 reps는 패턴 아님 → 목표범위 클램프 유지', () => {
    const h = [sess('2026-06-10', 60, 14), sess('2026-06-07', 60, 6), sess('2026-06-04', 60, 11)]
    const d = decideProgression(h, 2.5, HYP)
    expect(d.ceiling).toBeLessThanOrEqual(16) // range.hi+4 안쪽
  })

  // ── P0-2: 증분이 현재 무게 대비 큰 점프(경량·고립)면 늦게 증량 ──
  it('P0-2: 레터럴 5kg+2.5kg(+50%)는 학습천장(9)이 아니라 범위 상한(12)까지 쌓고 증량', () => {
    // 과거 증량 직전 9회 → 학습천장 9. 하지만 점프가 커서 12까지 요구.
    const h = [
      sess('2026-06-10', 5, 9), sess('2026-06-07', 5, 9), // 9회 정체 — 소증분이면 bump였을 것
      sess('2026-06-04', 5, 9), sess('2026-06-01', 2.5, 9), // 2.5→5 증량 이력(천장 표본 9)
    ]
    const d = decideProgression(h, 2.5, HYP)
    expect(d.kind).toBe('build') // 아직 12 전 → 증량 보류
    expect(d.ceiling).toBe(12)
  })
  it('P0-2: 같은 이력이라도 무게가 무거우면(점프 비율 작음) 학습천장 그대로 bump', () => {
    const h = [
      sess('2026-06-10', 50, 9), sess('2026-06-07', 50, 9),
      sess('2026-06-04', 50, 9), sess('2026-06-01', 47.5, 9),
    ]
    const d = decideProgression(h, 2.5, HYP)
    expect(d.kind).toBe('bump')
    if (d.kind === 'bump') expect(d.weight).toBe(52.5)
  })
})
