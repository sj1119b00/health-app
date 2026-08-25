# 그릿 지수(GRIT Index) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동 기록에서 파생 계산되는 "그릿 지수"를 추가한다 — 운동 완료 시 +6(하루 1회), 휴식 3일째부터 하루 −2(3주 초과 −4), 상한 없음·최소 0. 홈에 상시 노출, 상세화면에 단련로 연출 + 추이 그래프, 운동 완료 화면에 +6 카운트업.

**Architecture:** 그릿은 저장하지 않는 **파생값**이다. 순수 함수 `gritSeries(sessions, today)`가 세션 기록을 하루 단위로 리플레이해 곡선을 만든다. 적립은 `origin: 'workout'` 플래그가 붙은 세션(= 이 앱에서 "운동 시작"으로 만들어 완료한 세션)만 센다. 기존 세션·import·백필 세션은 플래그가 없어 자동으로 미적립 → "모두 0에서 시작" + 무결성 원칙이 한 번에 성립한다.

**Tech Stack:** React 18 + TypeScript, Dexie(IndexedDB), react-router-dom, Vitest. 차트는 인라인 SVG, 단련로 불티는 Canvas 2D. 외부 라이브러리 추가 없음.

## Global Constraints

- **그릿은 파생 데이터.** 수동 지급/차감 UI를 만들지 않는다. 항상 `gritSeries()`로 리플레이해 계산한다.
- **적립은 `origin: 'workout'` 세션만.** 무게·횟수·볼륨 무관. 하루 첫 유효 운동만 +6(하루 1회).
- **상수(정확값, verbatim):** 적립 `GRIT_GAIN = 6`, 유예 `GRIT_GRACE_DAYS = 2`(1~2일 감소 없음), 감소 `GRIT_DECAY = 2`(3일째부터), 후기감소 `GRIT_DECAY_LATE = 4`, 후기 임계 `GRIT_LATE_AFTER_DAYS = 21`(초과 시 −4). 최소 0, 상한 없음.
- **칭호 구간(verbatim):** 시동 0 / 꾸준 50 / 성실 150 / 독종 300 / 강철 600 / 괴물 1000. 내려가면 강등된다.
- **감소는 홈에서 은은하게.** 홈 카드는 조용한 숫자·상태문구만(녹·빨강 세진 연출 금지). 단련로 강한 연출은 그릿 상세화면에서만.
- **데모(체험) 세션 제외.** 그릿 계산에 넘기는 세션은 데모 루틴을 제외한 것이어야 한다(`computeHomeStats`와 동일 규칙).
- **날짜는 로컬 기준.** `logic/calendar.ts`의 `dateKey`를 재사용한다(로컬 YYYY-MM-DD).
- 모든 통화/시간 단위 언급 없음. 커밋은 작업 단위로 자주.

---

### Task 1: Session.origin 플래그 + 그릿 상수·칭호

새 파일 `logic/grit.ts`에 상수와 칭호 함수를 만들고, `Session` 타입에 `origin` 플래그를 추가한다. 순수 계산은 다음 태스크에서.

**Files:**
- Modify: `src/types.ts` (Session 인터페이스, 108-116 부근)
- Create: `src/logic/grit.ts`
- Test: `src/logic/grit.test.ts`

**Interfaces:**
- Produces:
  - `type SessionOrigin = 'workout'` and `Session.origin?: SessionOrigin`
  - `GRIT_GAIN=6, GRIT_GRACE_DAYS=2, GRIT_DECAY=2, GRIT_DECAY_LATE=4, GRIT_LATE_AFTER_DAYS=21` (all `number`)
  - `interface GritTier { name: string; min: number }`
  - `GRIT_TIERS: GritTier[]`
  - `gritTier(score: number): { name: string; next: GritTier | null }`

- [ ] **Step 1: Write the failing test**

Create `src/logic/grit.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { gritTier, GRIT_TIERS } from './grit'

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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/logic/grit.test.ts`
Expected: FAIL — `Cannot find module './grit'` (또는 `gritTier is not a function`).

- [ ] **Step 3: Add `origin` to Session type**

In `src/types.ts`, add above the `Session` interface (near line 105):

```ts
/** 세션 생성 출처. 'workout' = 이 앱에서 "운동 시작"으로 만들어 완료한 세션(그릿 적립 대상). 없으면 과거·import·백필 세션으로 그릿 미적립. */
export type SessionOrigin = 'workout'
```

Then add the field inside `interface Session` (after `durationSec?`):

```ts
  /** 그릿 적립 대상 여부. "운동 시작→완료"로 생긴 세션만 'workout'. 옛/import 세션엔 없어 미적립. */
  origin?: SessionOrigin
```

- [ ] **Step 4: Write minimal implementation**

Create `src/logic/grit.ts`:

```ts
import type { Session } from '../types'

// 그릿 지수 규칙 상수 (설계: docs/superpowers/specs/2026-07-04-grit-index-design.md)
export const GRIT_GAIN = 6            // 하루 첫 유효 운동 +6
export const GRIT_GRACE_DAYS = 2      // 마지막 운동 후 2일까지 감소 없음
export const GRIT_DECAY = 2           // 3일째부터 하루 −2
export const GRIT_DECAY_LATE = 4      // 21일 초과부터 하루 −4
export const GRIT_LATE_AFTER_DAYS = 21

export interface GritTier { name: string; min: number }

// 칭호 구간. 내려가면 강등된다.
export const GRIT_TIERS: GritTier[] = [
  { name: '시동', min: 0 },
  { name: '꾸준', min: 50 },
  { name: '성실', min: 150 },
  { name: '독종', min: 300 },
  { name: '강철', min: 600 },
  { name: '괴물', min: 1000 },
]

/** 점수 → 현재 칭호 + 다음 칭호(최고면 null). */
export function gritTier(score: number): { name: string; next: GritTier | null } {
  let cur = GRIT_TIERS[0]
  let next: GritTier | null = null
  for (let i = 0; i < GRIT_TIERS.length; i++) {
    if (score >= GRIT_TIERS[i].min) cur = GRIT_TIERS[i]
    else { next = GRIT_TIERS[i]; break }
  }
  return { name: cur.name, next }
}

// (다음 태스크에서) gritSeries / gritToday / gritGainToday / gritStateLine 추가
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/logic/grit.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Typecheck**

Run: `npm run build`
Expected: 타입 에러 없음(그릿 미사용 경고 없음 — export만 함).

- [ ] **Step 7: Commit**

```bash
git add src/types.ts src/logic/grit.ts src/logic/grit.test.ts
git commit -m "feat(grit): Session.origin 플래그 + 그릿 상수·칭호"
```

---

### Task 2: gritSeries / gritToday 순수 계산

세션 기록을 하루 단위로 리플레이해 그릿 곡선을 만드는 핵심 함수. `origin==='workout'` 세션만, 로컬 날짜 기준, 하루 1회 적립.

**Files:**
- Modify: `src/logic/grit.ts`
- Test: `src/logic/grit.test.ts`

**Interfaces:**
- Consumes: `Session` (origin, date), `dateKey` from `./calendar`, Task 1 상수.
- Produces:
  - `interface GritPoint { date: string; score: number }`
  - `gritSeries(sessions: Session[], today: Date): GritPoint[]` — 첫 운동일부터 today까지 하루 한 점. 운동 이력 없으면 `[]`.
  - `gritToday(sessions: Session[], today: Date): number` — 현재 그릿(시리즈 마지막, 없으면 0).

- [ ] **Step 1: Write the failing test**

Append to `src/logic/grit.test.ts`:

```ts
import { gritSeries, gritToday } from './grit'
import type { Session } from '../types'

const TODAY = new Date(2026, 6, 4, 12, 0, 0) // 2026-07-04 정오(로컬)
function isoDaysAgo(n: number): string {
  const d = new Date(TODAY); d.setDate(TODAY.getDate() - n); return d.toISOString()
}
// origin='workout'인 최소 세션(그릿은 무게·횟수 무관이라 entries 내용은 상관없음)
function wk(daysAgo: number): Session {
  return { routineId: 1, date: isoDaysAgo(daysAgo), note: '', entries: [], origin: 'workout' }
}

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
  it('2일 유예: 이틀 전 운동, 오늘까지 감소 없음 (6 유지)', () => {
    // d-2 운동 → d-1(유예1), d0(유예2) 감소 없음
    expect(gritToday([wk(2)], TODAY)).toBe(6)
  })
  it('3일째부터 −2: 3일 전 운동이면 오늘 4', () => {
    // d-3 +6 → d-2 유예 → d-1 유예 → d0 = 3번째 쉰 날 −2 → 4
    expect(gritToday([wk(3)], TODAY)).toBe(4)
  })
  it('최소 0에서 멈춘다(음수 없음)', () => {
    // 한 번(+6) 후 아주 오래 쉼 → 0 바닥
    expect(gritToday([wk(60)], TODAY)).toBe(0)
  })
  it('3주 초과 구간은 −4로 가속', () => {
    // d-1에 운동(+? 누적) 대신, 큰 누적을 만든 뒤 장기 휴식을 검증
    const many = Array.from({ length: 10 }, (_, i) => wk(30 + i)) // d-39..d-30 매일 → +60 누적
    // 이후 d-29..d0(30일) 휴식. 3주(21일)까지는 −2, 그 뒤 −4.
    // 유예2 + (21-2)=19일 −2 = −38, 남은 (30-21)=9일 −4 = −36 → 60-38-36 < 0 → 0
    expect(gritToday(many, TODAY)).toBe(0)
  })
})

describe('gritSeries', () => {
  it('첫 운동일부터 오늘까지 하루 한 점', () => {
    const s = gritSeries([wk(3)], TODAY)
    expect(s).toHaveLength(4) // d-3, d-2, d-1, d0
    expect(s[0].score).toBe(6)   // 운동한 날
    expect(s[s.length - 1].score).toBe(4) // 오늘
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/logic/grit.test.ts`
Expected: FAIL — `gritSeries is not a function`.

- [ ] **Step 3: Write minimal implementation**

Append to `src/logic/grit.ts` (and add the calendar import at top):

```ts
import { dateKey } from './calendar'
```

```ts
export interface GritPoint { date: string; score: number }

/** dateKey(로컬 YYYY-MM-DD) → 로컬 자정 Date */
function dayFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * 세션 기록을 하루 단위로 리플레이해 그릿 곡선을 만든다.
 * - origin==='workout' 세션만 적립 대상(옛/import/백필 미적립).
 * - 하루 첫 운동만 +6(하루 1회). 무게·횟수 무관.
 * - 운동 안 한 날: 마지막 운동 후 연속 휴식일 restRun 기준으로 감소.
 *   restRun ≤ 2 → 0, 3~21 → −2, 22+ → −4. 최소 0.
 */
export function gritSeries(sessions: Session[], today: Date): GritPoint[] {
  const worked = new Set<string>()
  for (const s of sessions) {
    if (s.origin !== 'workout') continue
    worked.add(dateKey(new Date(s.date)))
  }
  if (worked.size === 0) return []

  const todayKey = dateKey(today)
  const firstKey = [...worked].sort()[0]
  const start = dayFromKey(firstKey)
  const end = dayFromKey(todayKey)

  const out: GritPoint[] = []
  let score = 0
  let restRun = 0
  const cursor = new Date(start)
  while (cursor <= end) {
    const k = dateKey(cursor)
    if (worked.has(k)) {
      score += GRIT_GAIN
      restRun = 0
    } else {
      restRun++
      const decay = restRun > GRIT_LATE_AFTER_DAYS ? GRIT_DECAY_LATE : restRun > GRIT_GRACE_DAYS ? GRIT_DECAY : 0
      score = Math.max(0, score - decay)
    }
    out.push({ date: k, score })
    cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

/** 현재 그릿(시리즈 마지막 값, 이력 없으면 0). */
export function gritToday(sessions: Session[], today: Date): number {
  const s = gritSeries(sessions, today)
  return s.length ? s[s.length - 1].score : 0
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/logic/grit.test.ts`
Expected: PASS (전체 그릿 테스트).

- [ ] **Step 5: Commit**

```bash
git add src/logic/grit.ts src/logic/grit.test.ts
git commit -m "feat(grit): gritSeries/gritToday 순수 계산 (하루1회 적립·유예·감소)"
```

---

### Task 3: 상태 문구 + 오늘 적립량 헬퍼

홈/상세 상태 문구("휴식 4일째 — 내려가는 중")와 운동 완료 시 표시할 +6 판정.

**Files:**
- Modify: `src/logic/grit.ts`
- Test: `src/logic/grit.test.ts`

**Interfaces:**
- Consumes: `gritSeries`, `dateKey`, Task 1 상수, `Session`.
- Produces:
  - `daysSinceLastWorkout(sessions: Session[], today: Date): number | null` — 마지막 운동 후 경과일(오늘 운동했으면 0), 이력 없으면 null.
  - `gritStateLine(sessions: Session[], today: Date): string` — 홈 상태 문구.
  - `gritGainToday(sessions: Session[], today: Date): number` — 오늘 운동으로 방금 적립된 값(오늘 유일한 workout 세션이면 6, 이미 있었으면 0). **운동 완료 후(세션 추가 후) 호출.**

- [ ] **Step 1: Write the failing test**

Append to `src/logic/grit.test.ts`:

```ts
import { daysSinceLastWorkout, gritStateLine, gritGainToday } from './grit'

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
  it('유예 구간(2일 이내)은 감소 없음 안내', () => {
    expect(gritStateLine([wk(1)], TODAY)).toContain('아직')
  })
  it('감소 구간(3일~)은 내려가는 중 안내', () => {
    expect(gritStateLine([wk(4)], TODAY)).toContain('내려가')
  })
  it('3주 초과는 빨라졌다는 안내', () => {
    expect(gritStateLine([wk(25)], TODAY)).toContain('빨라')
  })
})

describe('gritGainToday', () => {
  it('오늘 유일한 운동이면 +6', () => {
    expect(gritGainToday([wk(0)], TODAY)).toBe(6)
  })
  it('오늘 이미 운동했었으면(둘째) 0', () => {
    expect(gritGainToday([wk(0), wk(0)], TODAY)).toBe(0)
  })
  it('오늘 운동이 없으면 0', () => {
    expect(gritGainToday([wk(1)], TODAY)).toBe(0)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/logic/grit.test.ts`
Expected: FAIL — `daysSinceLastWorkout is not a function`.

- [ ] **Step 3: Write minimal implementation**

Append to `src/logic/grit.ts`:

```ts
/** 마지막 workout 세션 이후 경과일(오늘=0). 이력 없으면 null. */
export function daysSinceLastWorkout(sessions: Session[], today: Date): number | null {
  let last: string | null = null
  for (const s of sessions) {
    if (s.origin !== 'workout') continue
    const k = dateKey(new Date(s.date))
    if (!last || k > last) last = k
  }
  if (!last) return null
  const a = dayFromKey(last).getTime()
  const b = dayFromKey(dateKey(today)).getTime()
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/** 홈/상세 상태 문구. 감소는 은은하게 안내(비난 없음). */
export function gritStateLine(sessions: Session[], today: Date): string {
  const d = daysSinceLastWorkout(sessions, today)
  if (d === null) return '오늘 운동하면 +6이 쌓여요'
  if (d === 0) return '오늘 운동 완료! 내일도 +6'
  if (d <= GRIT_GRACE_DAYS) return `휴식 ${d}일째 — 아직 그대로예요 · 오늘 운동하면 +6`
  if (d <= GRIT_LATE_AFTER_DAYS) return `휴식 ${d}일째 — 그릿이 천천히 내려가고 있어요`
  return `휴식 ${d}일째 — 감소가 빨라졌어요`
}

/** 오늘 운동으로 방금 적립된 값. 세션 추가 후 호출: 오늘 workout 세션이 정확히 1개면 6, 그 외 0. */
export function gritGainToday(sessions: Session[], today: Date): number {
  const tk = dateKey(today)
  let n = 0
  for (const s of sessions) {
    if (s.origin === 'workout' && dateKey(new Date(s.date)) === tk) n++
  }
  return n === 1 ? GRIT_GAIN : 0
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/logic/grit.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/logic/grit.ts src/logic/grit.test.ts
git commit -m "feat(grit): 상태 문구·경과일·오늘 적립량 헬퍼"
```

---

### Task 4: 운동 완료 시 origin 플래그 + 그릿 델타 계산

`finish()`가 세션을 저장할 때 `origin: 'workout'`을 붙이고, 저장 후 그릿을 재계산해 FinishCard로 넘긴다.

**Files:**
- Modify: `src/screens/Workout.tsx` (import 5-8, `FinishedSummary` 87, `finish()` 660-720, FinishCard 렌더 729-740)

**Interfaces:**
- Consumes: `gritToday`, `gritGainToday` from `../logic/grit`; `listAllSessions` (이미 import됨).
- Produces: `FinishedSummary`에 `gritScore?: number; gritGain?: number` 추가 → FinishCard로 전달.

- [ ] **Step 1: Add imports**

In `src/screens/Workout.tsx`, after the `finalizeSets` import (line 9), add:

```ts
import { gritToday, gritGainToday } from '../logic/grit'
```

- [ ] **Step 2: Extend FinishedSummary**

Replace line 87:

```ts
interface FinishedSummary { title: string; doneSets: number; totalVolume: number; durationSec?: number }
```

with:

```ts
interface FinishedSummary {
  title: string; doneSets: number; totalVolume: number; durationSec?: number
  /** 이번 완료로 오른 그릿(0이면 오늘 이미 적립됨 → 연출 생략). */
  gritGain?: number
  /** 완료 직후 현재 그릿 총점. */
  gritScore?: number
}
```

- [ ] **Step 3: Flag the session and compute grit in finish()**

In `finish()`, replace the `addSession(...)` call (line 707):

```ts
    await addSession({ routineId: sessionRoutineId, date: new Date().toISOString(), entries, note: note.trim(), durationSec })
```

with:

```ts
    await addSession({ routineId: sessionRoutineId, date: new Date().toISOString(), entries, note: note.trim(), durationSec, origin: 'workout' })
```

Then replace the final `setFinished({ ... })` (line 719) with a version that computes grit from fresh data:

```ts
    // 그릿은 저장된 기록에서 파생 계산한다(수동 값 없음). 방금 저장한 세션 포함해 재계산.
    const now = new Date()
    const allAfter = await listAllSessions()
    const gritGain = gritGainToday(allAfter, now)
    const gritScore = gritToday(allAfter, now)
    setFinished({ title: routineName || '운동', doneSets, totalVolume, durationSec, gritGain, gritScore })
```

- [ ] **Step 4: Pass grit to FinishCard**

Replace the FinishCard render block (lines 730-739) to forward the new props:

```tsx
      <FinishCard
        title={finished.title}
        doneSets={finished.doneSets}
        totalVolume={finished.totalVolume}
        durationSec={finished.durationSec}
        gritGain={finished.gritGain}
        gritScore={finished.gritScore}
        onHome={() => navigate('/')}
        onHistory={() => navigate('/history')}
      />
```

- [ ] **Step 5: Typecheck (FinishCard props not yet added → expect error, confirms wiring)**

Run: `npm run build`
Expected: FinishCard prop 타입 에러(`gritGain`/`gritScore` 없음). Task 5에서 해결. 이 태스크만으론 빌드 실패가 정상 — 다음 스텝에서 최소 stub으로 통과시킨다.

- [ ] **Step 6: Add temporary FinishCard prop stub so build passes**

In `src/components/FinishCard.tsx`, add to the `Props` interface (after `durationSec?`):

```ts
  gritGain?: number
  gritScore?: number
```

and add `gritGain, gritScore` to the destructured params (they go unused until Task 5 — prefix with void to avoid lint):

```ts
export default function FinishCard({ title, doneSets, totalVolume, durationSec, gritGain, gritScore, onHome, onHistory }: Props) {
  void gritGain; void gritScore
```

- [ ] **Step 7: Run build + existing Workout tests**

Run: `npm run build && npm test -- src/screens/Workout.test.tsx`
Expected: 빌드 성공, 기존 Workout 테스트 통과(그릿은 아직 표시 안 함).

- [ ] **Step 8: Commit**

```bash
git add src/screens/Workout.tsx src/components/FinishCard.tsx
git commit -m "feat(grit): 운동 완료 세션에 origin 플래그 + 그릿 델타 계산"
```

---

### Task 5: FinishCard +6 카운트업 연출

운동 완료 화면에서 그릿이 오른 순간을 "+6 GRIT" 카운트업 + 칭호 상승 축하로 보여준다(gritGain>0일 때만).

**Files:**
- Modify: `src/components/FinishCard.tsx`
- Test: `src/components/FinishCard.test.tsx` (신규)

**Interfaces:**
- Consumes: `gritTier` from `../logic/grit`; `gritGain`, `gritScore` props (Task 4).
- Produces: 없음(리프 컴포넌트).

- [ ] **Step 1: Write the failing test**

Create `src/components/FinishCard.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import FinishCard from './FinishCard'

describe('FinishCard 그릿 연출', () => {
  const base = { title: '가슴', doneSets: 3, totalVolume: 1000, onHome: () => {}, onHistory: () => {} }

  it('gritGain>0이면 +6 GRIT을 보여준다', () => {
    render(<FinishCard {...base} gritGain={6} gritScore={172} />)
    expect(screen.getByText(/\+6/)).toBeTruthy()
    expect(screen.getByText(/GRIT/)).toBeTruthy()
  })
  it('gritGain=0이면 그릿 연출을 감춘다', () => {
    render(<FinishCard {...base} gritGain={0} gritScore={172} />)
    expect(screen.queryByText(/GRIT/)).toBeNull()
  })
  it('그릿 정보가 없으면(옛 흐름) 아무 것도 안 띄운다', () => {
    render(<FinishCard {...base} />)
    expect(screen.queryByText(/GRIT/)).toBeNull()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/FinishCard.test.tsx`
Expected: FAIL — "+6"/"GRIT" 텍스트 없음.

- [ ] **Step 3: Implement the grit block**

In `src/components/FinishCard.tsx`, add import at top:

```ts
import { gritTier } from '../logic/grit'
```

Replace the temporary `void gritGain; void gritScore` line (Task 4) with a computed flag:

```ts
  const showGrit = gritGain != null && gritGain > 0 && gritScore != null
  const tier = showGrit ? gritTier(gritScore!) : null
  const tierUp = showGrit ? gritTier(gritScore! - gritGain!).name !== tier!.name : false
```

Then insert the grit card just after the `stat-grid` div (after line 30, before the `홈으로` button):

```tsx
      {showGrit && (
        <div style={{ width: '100%', marginTop: 18, padding: '14px 16px', borderRadius: 16, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>
            {tierUp ? `칭호 상승! ${tier!.name} 🎉` : `그릿 ${tier!.name}`}
          </div>
          <div className="num-font" style={{ fontSize: 30, fontWeight: 900, color: 'var(--accent)', lineHeight: 1.1, marginTop: 4 }}>
            {gritScore!.toLocaleString()} <span style={{ fontSize: 15 }}>GRIT</span>
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--green-600)', marginTop: 2 }}>+{gritGain} GRIT</div>
        </div>
      )}
```

Note: 카운트업 애니메이션은 다음 스텝(선택 강화)에서. 우선 정적으로 값이 보이면 테스트는 통과한다.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/FinishCard.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Add count-up animation**

Replace the `{gritScore!.toLocaleString()}` static number with an animated span. Add a small hook at the top of the component body (after the `showGrit`/`tier` consts):

```ts
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!showGrit) return
    const to = gritScore!, from = Math.max(0, to - gritGain!), t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 600)
      setShown(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [showGrit, gritScore, gritGain])
```

Add the React import at the top:

```ts
import { useEffect, useState } from 'react'
```

Then use `{shown.toLocaleString()}` instead of `{gritScore!.toLocaleString()}` in the JSX.

- [ ] **Step 6: Run test + build**

Run: `npm test -- src/components/FinishCard.test.tsx && npm run build`
Expected: PASS + 빌드 성공. (테스트는 애니메이션 최종값이 아니라 존재를 확인하므로 통과. 최종 프레임에서 172가 뜬다.)

Note: 테스트 환경(jsdom)에서 `requestAnimationFrame`이 즉시 끝나지 않을 수 있어 "+6"과 "GRIT" 라벨만 검증한다(숫자 최종값은 검증 안 함). 이미 Step 1 테스트가 그렇게 작성됨.

- [ ] **Step 7: Commit**

```bash
git add src/components/FinishCard.tsx src/components/FinishCard.test.tsx
git commit -m "feat(grit): 운동 완료 화면 +6 카운트업·칭호 상승 연출"
```

---

### Task 6: 홈 그릿 카드 (상시 노출, 은은한 톤)

홈에 항상 뜨는 그릿 카드. 숫자·칭호·상태문구·미니 스파크라인. 은은한 톤(강한 단련로 연출 금지). 탭하면 `/grit`.

**Files:**
- Create: `src/components/GritCard.tsx`
- Modify: `src/screens/Home.tsx` (import, 큰 시작 버튼 다음 렌더)
- Test: `src/components/GritCard.test.tsx` (신규)

**Interfaces:**
- Consumes: `gritToday`, `gritTier`, `gritStateLine`, `gritSeries` from `../logic/grit`; `Session`.
- Produces: `GritCard({ sessions, now, onOpen }: { sessions: Session[]; now: Date; onOpen: () => void })`.

- [ ] **Step 1: Write the failing test**

Create `src/components/GritCard.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import GritCard from './GritCard'
import type { Session } from '../types'

const NOW = new Date(2026, 6, 4, 12, 0, 0)
function wk(daysAgo: number): Session {
  const d = new Date(NOW); d.setDate(NOW.getDate() - daysAgo)
  return { routineId: 1, date: d.toISOString(), note: '', entries: [], origin: 'workout' }
}

describe('GritCard', () => {
  it('이력이 없어도 항상 렌더된다(0 GRIT · 시동)', () => {
    render(<GritCard sessions={[]} now={NOW} onOpen={() => {}} />)
    expect(screen.getByText(/GRIT/)).toBeTruthy()
    expect(screen.getByText('시동')).toBeTruthy()
  })
  it('현재 그릿 점수를 보여준다', () => {
    render(<GritCard sessions={[wk(0)]} now={NOW} onOpen={() => {}} />)
    expect(screen.getByText('6')).toBeTruthy()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/GritCard.test.tsx`
Expected: FAIL — `Cannot find module './GritCard'`.

- [ ] **Step 3: Implement GritCard**

Create `src/components/GritCard.tsx`:

```tsx
import type { Session } from '../types'
import { gritToday, gritTier, gritStateLine, gritSeries } from '../logic/grit'

interface Props { sessions: Session[]; now: Date; onOpen: () => void }

/** 홈 상시 그릿 카드. 은은한 톤 — 숫자·칭호·상태문구·미니 스파크라인. 탭하면 상세로. */
export default function GritCard({ sessions, now, onOpen }: Props) {
  const score = gritToday(sessions, now)
  const { name } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)

  // 미니 스파크라인(최근 42점). 값이 2개 미만이면 선 대신 여백.
  const pts = series.slice(-42)
  const spark = (() => {
    if (pts.length < 2) return ''
    const max = Math.max(1, ...pts.map((p) => p.score))
    const W = 120, H = 30
    return pts.map((p, i) => {
      const x = (W * i) / (pts.length - 1)
      const y = H - (H - 3) * (p.score / max)
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
    }).join(' ')
  })()

  return (
    <button className="card between block" onClick={onOpen}
      style={{ textAlign: 'left', marginBottom: 14, padding: '14px 16px', alignItems: 'center' }}>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span className="num-font" style={{ fontSize: 30, fontWeight: 900, color: 'var(--ink)', lineHeight: 1 }}>{score.toLocaleString()}</span>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent)' }}>GRIT · {name}</span>
        </span>
        <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginTop: 5 }}>{line}</span>
      </span>
      {spark && (
        <svg width="120" height="30" style={{ flex: '0 0 auto' }} aria-hidden>
          <path d={spark} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
    </button>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/GritCard.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Wire into Home**

In `src/screens/Home.tsx`, add import after line 12 (after `GUIDE_TOUR_ID` import group):

```ts
import GritCard from '../components/GritCard'
```

Then insert the card right after the big start button block (after line 144, the closing `</button>` of `.bigstart`), before the `이번 주 요약` card:

```tsx
      {/* 그릿 지수(상시 노출) — 데모 제외 세션에서 파생 계산 */}
      <GritCard sessions={sessions.filter((s) => !demoRoutineIds.has(s.routineId))} now={now} onOpen={() => navigate('/grit')} />
```

- [ ] **Step 6: Run build + Home tests**

Run: `npm run build && npm test -- src/screens/Home.test.tsx`
Expected: 빌드 성공(/grit 라우트는 Task 7에서 추가하지만 navigate는 문자열이라 타입 OK), Home 테스트 통과.

- [ ] **Step 7: Commit**

```bash
git add src/components/GritCard.tsx src/components/GritCard.test.tsx src/screens/Home.tsx
git commit -m "feat(grit): 홈 상시 그릿 카드(은은한 톤·미니 스파크라인)"
```

---

### Task 7: 그릿 상세화면 (단련로 + 추이 그래프)

홈 카드 탭 → `/grit`. 큰 숫자(단련로 불티 Canvas) + 칭호 + 추이 그래프(주/월/전체) + 규칙 카드.

**Files:**
- Create: `src/screens/Grit.tsx`
- Modify: `src/App.tsx` (import + route)
- Test: `src/screens/Grit.test.tsx` (신규)

**Interfaces:**
- Consumes: `gritSeries`, `gritToday`, `gritTier`, `gritStateLine`, 상수 from `../logic/grit`; `listAllSessions` from `../repo`; `useLiveQuery`.
- Produces: default export `Grit` 컴포넌트, route `/grit`.

- [ ] **Step 1: Write the failing test**

Create `src/screens/Grit.test.tsx`:

```tsx
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Grit from './Grit'
import { db } from '../db'
import { addSession } from '../repo'

describe('Grit 화면', () => {
  beforeEach(async () => { await db.sessions.clear() })

  it('그릿 숫자와 GRIT 라벨, 규칙 카드를 렌더한다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/GRIT/)).toBeTruthy())
    // 규칙 설명이 있다(감소 규칙 문구 일부)
    expect(screen.getByText(/3일째부터/)).toBeTruthy()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/screens/Grit.test.tsx`
Expected: FAIL — `Cannot find module './Grit'`.

- [ ] **Step 3: Implement Grit screen**

Create `src/screens/Grit.tsx`:

```tsx
import { useMemo, useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions } from '../repo'
import type { Session } from '../types'
import {
  gritSeries, gritToday, gritTier, gritStateLine,
  GRIT_GAIN, GRIT_DECAY, GRIT_DECAY_LATE, GRIT_GRACE_DAYS, GRIT_LATE_AFTER_DAYS,
} from '../logic/grit'

type Range = 'week' | 'month' | 'all'
const RANGE_DAYS: Record<Range, number> = { week: 7, month: 30, all: 3650 }

export default function Grit() {
  const navigate = useNavigate()
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const now = useMemo(() => new Date(), [])
  const [range, setRange] = useState<Range>('month')

  const score = gritToday(sessions, now)
  const { name, next } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)
  const view = series.slice(-RANGE_DAYS[range])

  // ── 단련로: 큰 숫자 뒤 불티 Canvas ──
  const cvRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    cv.width = cv.clientWidth; cv.height = cv.clientHeight
    let raf = 0
    const embers: { x: number; y: number; vy: number; vx: number; life: number; size: number }[] = []
    const draw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height)
      if (Math.random() < 0.5) embers.push({ x: cv.width / 2 + (Math.random() - 0.5) * 130, y: cv.height / 2 + 26, vy: -(0.4 + Math.random() * 0.8), vx: (Math.random() - 0.5) * 0.3, life: 1, size: 1 + Math.random() * 2.2 })
      for (const e of embers) { e.x += e.vx; e.y += e.vy; e.vy -= 0.004; e.life -= 0.012; ctx.globalAlpha = Math.max(0, e.life) * 0.8; ctx.fillStyle = `rgb(255,${(120 + 80 * Math.random()) | 0},40)`; ctx.beginPath(); ctx.arc(e.x, e.y, e.size, 0, 7); ctx.fill() }
      for (let i = embers.length - 1; i >= 0; i--) if (embers[i].life <= 0 || embers[i].y < -10) embers.splice(i, 1)
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    // reduced-motion 존중: 애니메이션 끄기
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  // ── 추이 그래프 ──
  const chart = (() => {
    if (view.length < 2) return null
    const max = Math.max(1, ...view.map((p) => p.score))
    const W = 320, H = 120, P = 6
    const x = (i: number) => P + (W - 2 * P) * i / (view.length - 1)
    const y = (v: number) => H - P - (H - 2 * P) * v / max
    const line2 = view.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
    const area = `${line2} L${x(view.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`
    return { W, H, line2, area, last: { cx: x(view.length - 1), cy: y(view[view.length - 1].score) } }
  })()

  return (
    <div>
      <div className="topbar" style={{ marginBottom: 6 }}>
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/')}>‹</button>
        <h1 style={{ margin: 0 }}>그릿 지수</h1>
      </div>

      {/* 단련로 히어로 */}
      <div className="card" style={{ position: 'relative', textAlign: 'center', padding: '26px 16px 20px', overflow: 'hidden' }}>
        <canvas ref={cvRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden />
        <div style={{ position: 'relative' }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: '#c2410c', background: '#fff2e0', border: '1px solid #fed7aa', borderRadius: 999, padding: '4px 12px' }}>{name}</span>
          <div className="num-font" style={{ fontSize: 56, fontWeight: 900, lineHeight: 1, marginTop: 10, color: '#ea580c', textShadow: '0 0 18px rgba(255,120,30,.55), 0 0 40px rgba(255,60,0,.3)' }}>
            {score.toLocaleString()}<span style={{ fontSize: 18, color: 'var(--muted)', textShadow: 'none' }}> GRIT</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>{line}</div>
          {next && <div style={{ fontSize: 12, color: 'var(--faint)', marginTop: 4 }}>{next.name}까지 {next.min - score}</div>}
        </div>
      </div>

      {/* 추이 그래프 */}
      <div className="card" style={{ marginTop: 12 }}>
        <div className="between" style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--slate-600)' }}>그릿 변화</span>
          <span style={{ display: 'flex', gap: 6 }}>
            {(['week', 'month', 'all'] as Range[]).map((r) => (
              <button key={r} onClick={() => setRange(r)}
                style={{ padding: '5px 11px', borderRadius: 999, fontSize: 12, fontWeight: 700, minHeight: 0, boxShadow: 'none',
                  border: '1px solid ' + (range === r ? 'var(--accent)' : 'var(--border)'),
                  background: range === r ? 'var(--accent-tint)' : '#fff', color: range === r ? 'var(--accent)' : 'var(--muted)' }}>
                {r === 'week' ? '주' : r === 'month' ? '월' : '전체'}
              </button>
            ))}
          </span>
        </div>
        {chart ? (
          <svg viewBox={`0 0 ${chart.W} ${chart.H}`} style={{ width: '100%', display: 'block' }}>
            <defs><linearGradient id="gritg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2563eb" stopOpacity=".18" /><stop offset="1" stopColor="#2563eb" stopOpacity="0" />
            </linearGradient></defs>
            <path d={chart.area} fill="url(#gritg)" />
            <path d={chart.line2} fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={chart.last.cx} cy={chart.last.cy} r="4" fill="#2563eb" stroke="#fff" strokeWidth="2" />
          </svg>
        ) : (
          <p className="small-muted" style={{ margin: '6px 0' }}>운동을 기록하면 여기에 그릿 변화가 그려져요.</p>
        )}
      </div>

      {/* 규칙 카드 */}
      <div className="card" style={{ marginTop: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--slate-600)', marginBottom: 10 }}>규칙</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
          <li>운동을 완료하면 <b style={{ color: 'var(--ink)' }}>+{GRIT_GAIN}</b> (하루 첫 운동만, 무게·횟수 무관)</li>
          <li>{GRIT_GRACE_DAYS}일 휴식까지는 그대로 (회복도 운동의 일부)</li>
          <li>3일째부터 하루 <b style={{ color: 'var(--ink)' }}>−{GRIT_DECAY}</b></li>
          <li>{GRIT_LATE_AFTER_DAYS}일이 넘으면 하루 <b style={{ color: 'var(--ink)' }}>−{GRIT_DECAY_LATE}</b> (근력이 실제로 줄기 시작해요)</li>
        </ul>
        <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, background: 'var(--surface-50)', fontSize: 12, color: 'var(--muted)' }}>
          🔒 그릿은 운동 기록에서만 계산돼요. 지난 날짜에 기록을 더하거나 무게를 고쳐도 오르지 않아요 — 숫자 그대로가 당신의 꾸준함이에요.
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Add the route**

In `src/App.tsx`, add import after line 19 (`import Trend ...`):

```ts
import Grit from './screens/Grit'
```

Add the route inside `<Routes>` after the `/stats` route (line 61):

```tsx
        <Route path="/grit" element={<Grit />} />
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/screens/Grit.test.tsx`
Expected: PASS. (jsdom엔 `matchMedia`가 없을 수 있음 — 다음 스텝에서 가드.)

- [ ] **Step 6: Guard matchMedia for jsdom**

If Step 5 fails with `matchMedia is not a function`, make the reduced-motion check safe. Replace:

```ts
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
```

with:

```ts
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
```

Re-run: `npm test -- src/screens/Grit.test.tsx`
Expected: PASS.

- [ ] **Step 7: Full build + test suite**

Run: `npm run build && npm test`
Expected: 전체 통과.

- [ ] **Step 8: Commit**

```bash
git add src/screens/Grit.tsx src/App.tsx src/screens/Grit.test.tsx
git commit -m "feat(grit): 그릿 상세화면(단련로 히어로 + 추이 그래프 + 규칙)"
```

---

### Task 8: 실기기 확인 (browse)

앱을 띄워 홈 카드 → 상세 → 운동 완료 연출을 실제로 확인한다.

**Files:** 없음(수동 검증). 문제 발견 시 해당 태스크로 돌아가 수정.

- [ ] **Step 1: Dev 서버 실행 후 홈 확인**

Run: `npm run dev` (백그라운드)
browse로 `http://localhost:5173/` 열기 → 홈에 "N GRIT · 시동" 카드가 큰 시작 버튼 아래 상시 보이는지 스크린샷 확인.

- [ ] **Step 2: 상세화면 확인**

그릿 카드 클릭 → `/grit`에서 단련로 숫자(주황 발광 + 불티), 추이 그래프 주/월/전체 토글, 규칙 카드 확인. 스크린샷.

- [ ] **Step 3: 운동 완료 연출 확인**

운동 시작 → 세트 1개 완료 → 종료 → FinishCard에서 "+6 GRIT" 카운트업 확인. 홈 복귀 시 그릿이 6 올라 있는지 확인. 스크린샷.

- [ ] **Step 4: 회귀 확인**

기존 홈 요약·최근 기록·무게 변화 카드가 그대로 동작하는지, 그릿 카드가 레이아웃을 깨지 않는지 확인.

- [ ] **Step 5: Commit (필요 시 수정 후)**

문제 없으면 커밋 없음. 수정했다면 해당 파일로 커밋.

---

## Self-Review

**Spec coverage 대조:**
- 적립 +6/하루1회/운동완료 시점 → Task 2(gritSeries 하루1회), Task 4(origin 플래그·완료 시 계산). ✅
- 감소 2일유예/−2/3주후−4/최소0 → Task 2. ✅
- 상한없음·0시작 → Task 2(누적, origin 없는 옛 세션 미적립 = 0 시작). ✅
- 칭호 구간·강등 → Task 1(gritTier). ✅
- 무결성(파생·백필금지·import미적립·수정무관·삭제재계산) → `origin` 플래그로 일괄 성립: 백필/import 세션은 플래그 없음→미적립, 수정은 무게·횟수라 무관, 삭제는 리플레이라 자동 반영. ✅
- 홈 상시 카드 → Task 6. ✅
- 그릿 상세(큰숫자+추이그래프+규칙) → Task 7. ✅
- FinishCard +6 카운트업·칭호돌파·둘째운동 연출없음 → Task 5(gritGain>0 조건) + Task 3(gritGainToday). ✅
- 감소 홈 은은/상세 강함 → Task 6(은은한 카드) vs Task 7(단련로 발광·불티). ✅
- 데모 제외 → Task 6(Home에서 demoRoutineIds 필터해 전달), 계산은 origin으로 이중 안전. ✅

**Placeholder scan:** 모든 스텝에 실제 코드·명령·기대 출력 포함. TODO/TBD 없음. ✅

**Type consistency:** `gritSeries/gritToday/gritTier/gritStateLine/gritGainToday/daysSinceLastWorkout` 시그니처가 태스크 간 일치. `FinishedSummary`↔`FinishCard Props`의 `gritGain?/gritScore?: number` 일치. `Session.origin?: SessionOrigin('workout')` 일관. ✅

**미결(설계 문서 "미결"과 동일 — 이 계획 범위 밖, 구현 후 조정):** 상수 튜닝, 유효 세션 최소시간(현재 완료세트≥1로 충분 판단), 칭호 이름 확정. Assignment(실사용 리텐션 검증)는 배포 후 별도.
