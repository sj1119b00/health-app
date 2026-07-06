import { describe, it, expect } from 'vitest'
import { gritTier, GRIT_TIERS, gritSeries, gritToday, daysSinceLastWorkout, gritStateLine, gritGainForDuration, GRIT_DURATION_FROM } from './grit'
import type { Session } from '../types'

// 시간제 적립 시행일(2026-07-06) 전 날짜 — 이 블록들은 옛 규칙(+6 고정)을 검증한다.
const TODAY = new Date(2026, 6, 4, 12, 0, 0) // 2026-07-04 정오(로컬)
function isoDaysAgo(n: number): string {
  const d = new Date(TODAY); d.setDate(TODAY.getDate() - n); return d.toISOString()
}
// origin='workout'인 최소 세션(그릿은 무게·횟수 무관이라 entries 내용은 상관없음)
function wk(daysAgo: number): Session {
  return { routineId: 1, date: isoDaysAgo(daysAgo), note: '', entries: [], origin: 'workout' }
}

// 시행일 이후 검증용: 2026-07-10 기준, 분 단위 운동 시간을 가진 세션
const T2 = new Date(2026, 6, 10, 12, 0, 0)
function wkT2(daysAgo: number, min?: number): Session {
  const d = new Date(T2); d.setDate(T2.getDate() - daysAgo)
  return {
    routineId: 1, date: d.toISOString(), note: '', entries: [], origin: 'workout',
    ...(min != null ? { durationSec: Math.round(min * 60) } : {}),
  }
}

describe('gritTier', () => {
  it('0점은 시동, 다음 칭호는 꾸준(50)', () => {
    const t = gritTier(0)
    expect(t.name).toBe('시동')
    expect(t.next).toEqual({ name: '꾸준', min: 50 })
  })
  it('경계값은 해당 칭호로 진입한다 (150 = 성실)', () => {
    expect(gritTier(150).name).toBe('성실')
    expect(gritTier(149).name).toBe('꾸준')
  })
  it('최고 구간은 next가 null (1000+ 괴물)', () => {
    const t = gritTier(1200)
    expect(t.name).toBe('괴물')
    expect(t.next).toBeNull()
  })
  it('구간 순서는 오름차순', () => {
    for (let i = 1; i < GRIT_TIERS.length; i++) {
      expect(GRIT_TIERS[i].min).toBeGreaterThan(GRIT_TIERS[i - 1].min)
    }
  })
})

describe('gritToday', () => {
  it('운동 이력이 없으면 0', () => {
    expect(gritToday([], TODAY)).toBe(0)
  })
  it('origin 없는(옛/import) 세션은 적립 안 함 → 0', () => {
    const old: Session = { routineId: 1, date: isoDaysAgo(1), note: '', entries: [] }
    expect(gritToday([old], TODAY)).toBe(0)
  })
  it('오늘 운동 한 번 = +6', () => {
    expect(gritToday([wk(0)], TODAY)).toBe(6)
  })
  it('같은 날 두 번 운동해도 하루 +6 한 번', () => {
    expect(gritToday([wk(0), wk(0)], TODAY)).toBe(6)
  })
  it('3일 유예: 사흘 전 운동, 오늘까지 감소 없음 (6 유지)', () => {
    // d-3 운동 → d-2(유예1), d-1(유예2), d0(유예3) 감소 없음
    expect(gritToday([wk(3)], TODAY)).toBe(6)
  })
  it('4일째부터 −4: 4일 전 운동이면 오늘 2', () => {
    // d-4 +6 → d-3,d-2,d-1 유예(3일) → d0 = 4번째 쉰 날 −4 → 2
    expect(gritToday([wk(4)], TODAY)).toBe(2)
  })
  it('최소 0에서 멈춘다(음수 없음)', () => {
    // 한 번(+6) 후 아주 오래 쉼 → 0 바닥
    expect(gritToday([wk(60)], TODAY)).toBe(0)
  })
  it('3주 초과 구간은 −8로 가속', () => {
    // d-1에 운동(+? 누적) 대신, 큰 누적을 만든 뒤 장기 휴식을 검증
    const many = Array.from({ length: 10 }, (_, i) => wk(30 + i)) // d-39..d-30 매일 → +60 누적
    // 이후 d-29..d0(30일) 휴식. 3주(21일)까지는 −4, 그 뒤 −8.
    // 유예3 + (21-3)=18일 −4 = −72 → 이미 60 밑돌아 0 바닥, 이후로도 0
    expect(gritToday(many, TODAY)).toBe(0)
  })
})

describe('gritSeries', () => {
  it('첫 운동일부터 오늘까지 하루 한 점', () => {
    const s = gritSeries([wk(4)], TODAY)
    expect(s).toHaveLength(5) // d-4, d-3, d-2, d-1, d0
    expect(s[0].score).toBe(6)   // 운동한 날
    expect(s[s.length - 1].score).toBe(2) // 오늘 (4번째 쉰 날 −4)
  })
  it('이력 없으면 빈 배열', () => {
    expect(gritSeries([], TODAY)).toEqual([])
  })
  it('여러 번 운동하면 계단식으로 오른다', () => {
    const s = gritSeries([wk(2), wk(0)], TODAY)
    // d-2 +6 → d-1 유예(6) → d0 운동 +6 = 12
    expect(s[s.length - 1].score).toBe(12)
  })
})

describe('daysSinceLastWorkout', () => {
  it('이력 없으면 null', () => {
    expect(daysSinceLastWorkout([], TODAY)).toBeNull()
  })
  it('오늘 운동했으면 0', () => {
    expect(daysSinceLastWorkout([wk(0)], TODAY)).toBe(0)
  })
  it('3일 전이 마지막이면 3', () => {
    expect(daysSinceLastWorkout([wk(5), wk(3)], TODAY)).toBe(3)
  })
})

describe('gritStateLine', () => {
  it('오늘 운동했으면 유지 안내', () => {
    expect(gritStateLine([wk(0)], TODAY)).toContain('오늘 운동 완료')
  })
  it('이력 없으면 시작 유도', () => {
    expect(gritStateLine([], TODAY)).toContain('운동하면')
  })
  it('유예 초반(1~2일)은 감소 없음 안내', () => {
    expect(gritStateLine([wk(1)], TODAY)).toContain('아직')
  })
  it('유예 마지막 날(3일째)은 오늘 운동 경고를 띄운다', () => {
    expect(gritStateLine([wk(3)], TODAY)).toContain('오늘 꼭 운동하세요')
  })
  it('감소 구간(4일~)은 내려가는 중 안내', () => {
    expect(gritStateLine([wk(4)], TODAY)).toContain('내려가')
  })
  it('3주 초과는 빨라졌다는 안내', () => {
    expect(gritStateLine([wk(25)], TODAY)).toContain('빨라')
  })
})

describe('gritGainForDuration (시간제 적립)', () => {
  it('구간 경계: ≤20분 1 · ≤30분 2 · ≤35분 3 · ≤40분 4 · ≤50분 5 · 초과 6', () => {
    expect(gritGainForDuration(10 * 60)).toBe(1)
    expect(gritGainForDuration(20 * 60)).toBe(1)
    expect(gritGainForDuration(20 * 60 + 30)).toBe(2)
    expect(gritGainForDuration(30 * 60)).toBe(2)
    expect(gritGainForDuration(35 * 60)).toBe(3)
    expect(gritGainForDuration(40 * 60)).toBe(4)
    expect(gritGainForDuration(50 * 60)).toBe(5)
    expect(gritGainForDuration(51 * 60)).toBe(6)
    expect(gritGainForDuration(120 * 60)).toBe(6)
  })
  it('시간 기록이 없어도(0초) 최소 1점', () => {
    expect(gritGainForDuration(0)).toBe(1)
  })
})

describe('gritSeries 시간제 적립 (시행일부터)', () => {
  it('시행일 이후는 그날 총 운동 시간으로 적립 (45분 → +5)', () => {
    expect(gritToday([wkT2(0, 45)], T2)).toBe(5)
  })
  it('같은 날 두 번이면 시간 합산으로 하루 한 번 적립 (20분+25분 → +5)', () => {
    expect(gritToday([wkT2(0, 20), wkT2(0, 25)], T2)).toBe(5)
  })
  it('시행일 전 날은 +6 그대로(소급 없음), 이후 날만 시간제', () => {
    // 07-04 +6(옛 규칙) → 07-05~07 유예 3일 → 07-08 −4 → 2 → 07-09 −4 → 0(바닥) → 07-10 45분 +5 → 5
    const legacy = wkT2(6) // 2026-07-04 < GRIT_DURATION_FROM
    expect(legacy.date.slice(0, 10) < GRIT_DURATION_FROM).toBe(true)
    expect(gritToday([legacy, wkT2(0, 45)], T2)).toBe(5)
  })
  it('시행일 이후 시간 미기록 세션은 최소 +1', () => {
    expect(gritToday([wkT2(0)], T2)).toBe(1)
  })
  it('경계 고정: 시행일(07-07) 당일부터 시간제, 전날(07-06)은 +6', () => {
    // < 비교가 <=로 퇴행하면 시행일 당일이 +6으로 새는 것을 잡는다.
    const onDay = new Date(2026, 6, 7, 12)
    const on: Session = { routineId: 1, date: onDay.toISOString(), note: '', entries: [], origin: 'workout', durationSec: 45 * 60 }
    expect(gritToday([on], onDay)).toBe(5)
    const beforeDay = new Date(2026, 6, 6, 12)
    const before: Session = { routineId: 1, date: beforeDay.toISOString(), note: '', entries: [], origin: 'workout', durationSec: 45 * 60 }
    expect(gritToday([before], beforeDay)).toBe(6)
  })
})
