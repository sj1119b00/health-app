# 기록 화면 달력형 재설계 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `기록`(`/history`) 화면을 디자인 `기록 화면 달력형.dc.html`의 3탭 구조(날짜별/운동별/부위별)로 재작성한다.

**Architecture:** 표시 계산은 `src/logic/historyView.ts`의 순수 함수로 분리(TDD). 뷰는 디자인 마크업을 JSX로 옮기고 기존 CSS 토큰(`var(--accent)` 등, 이미 디자인 색과 동일) + 인라인 스타일로 픽셀 재현. 상세는 바텀시트(`HistoryDetailSheet`)로 분리하고 수정은 기존 `SessionEditor`(자동저장)를 재사용.

**Tech Stack:** React 18 + TypeScript, Vite, dexie-react-hooks(useLiveQuery), react-router-dom, vitest + @testing-library/react.

## Global Constraints

- 기존 테스트 전부 통과 + `tsc` 타입체크 통과 + `npm run build` 성공.
- 새 데이터 필드 금지 — 기존 `Session`/`SessionEntry`/`SetRecord`/`Exercise`/`Routine`로 전부 도출.
- 색·폰트는 기존 토큰 재사용. 하드코딩 hex는 토큰이 없을 때만(예: 차트 주황 `#F59E0B`/`#D97706`는 토큰 `--amber`=#d97706 사용).
- 데모 세션 제외: 컴포넌트에서 `getDemoRoutineId()`로 `s.routineId !== demoId` 필터 후 로직에 전달.
- 디자인이 바뀔 만한 판단이 필요하면 **구현 중단하고 사용자와 상의**.
- 커밋 메시지 푸터:
  ```
  Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Lqv7HS45V66euGnFVcqwQ4
  ```

## File Structure

- Create `src/logic/historyView.ts` — 표시 계산 순수 함수 전부.
- Create `src/logic/historyView.test.ts` — 위 테스트.
- Create `src/components/SessionEditor.tsx` — 현재 `History.tsx`의 `SessionEditor`를 그대로 추출(시트·기록 수정 공용).
- Create `src/components/HistoryDetailSheet.tsx` — 상세 바텀시트(보기+수정+삭제).
- Modify `src/screens/History.tsx` — 3탭 컨테이너로 재작성(날짜별/운동별/부위별 본문 포함).
- Modify `src/index.css` — 시트 스크롤 숨김/슬라이드, 탭 등 최소 클래스만 추가.
- (참고만, 수정 안 함) `src/screens/Trend.tsx`, `src/screens/Stats.tsx`, `src/components/TabBar.tsx`.

## Shared Types (historyView.ts에 정의·export)

```ts
import type { Session, Exercise, Routine, Muscle } from '../types'

export type Period = '1개월' | '3개월' | '6개월' | '전체'
export const PERIODS: Period[] = ['1개월', '3개월', '6개월', '전체']

export interface SessionSummary { sets: number; volume: number }

export interface ExChip { w: string; r: string; top: boolean; skipped: boolean }
export interface ExSessionRow { dateShort: string; dow: string; chips: ExChip[] }
export interface ExTrendPoint { weight: number; reps: number; bw: boolean; dateLabel: string }
export type DeltaKind = 'up' | 'down' | 'flat' | 'first'
export interface ExGroup {
  exerciseId: number; name: string; count: number; best: string
  delta: string; deltaKind: DeltaKind
  points: ExTrendPoint[]; sessions: ExSessionRow[]
}

export interface PartSessionRow {
  dateShort: string; dow: string; dateMini: string
  volume: number; sets: number; reps: number; barPct: number
}
export interface PartGroup { muscle: Muscle; count: number; total: number; sessions: PartSessionRow[] }

export interface ChartPoint {
  x: number; wy: number; ry: number; wyLabel: number; ryLabel: number
  wLabel: string; rLabel: string; dateLabel: string
}
export interface ChartGeometry { wLine: string; rLine: string; pts: ChartPoint[] }
```

---

### Task 1: 날짜·제목·요약 헬퍼

**Files:**
- Create: `src/logic/historyView.ts`
- Test: `src/logic/historyView.test.ts`

**Interfaces:**
- Produces: `dowKr(dateKey): string`, `monthDayLabel(dateKey): string`, `shortMonthDay(dateKey): string`, `sessionTitle(session, routines, exercises): string`, `sessionSummary(session): SessionSummary`

- [ ] **Step 1: 실패 테스트 작성** (`historyView.test.ts`)

```ts
import { describe, it, expect } from 'vitest'
import { dowKr, monthDayLabel, shortMonthDay, sessionTitle, sessionSummary } from './historyView'
import { FREE_ROUTINE_ID, type Session, type Routine, type Exercise } from '../types'

const ex: Exercise[] = [
  { id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 },
  { id: 2, name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 },
]
const routines: Routine[] = [{ id: 7, name: '가슴의 날', order: 0, exercises: [] }]
function sess(p: Partial<Session>): Session {
  return { routineId: FREE_ROUTINE_ID, date: '2026-06-16T09:00:00', entries: [], note: '', ...p }
}

describe('date helpers', () => {
  it('dowKr/monthDayLabel/shortMonthDay', () => {
    expect(dowKr('2026-06-16')).toBe('화')
    expect(monthDayLabel('2026-06-16')).toBe('6월 16일')
    expect(shortMonthDay('2026-06-16')).toBe('6/16')
  })
})

describe('sessionTitle', () => {
  it('루틴 있으면 루틴명', () => {
    expect(sessionTitle(sess({ routineId: 7 }), routines, ex)).toBe('가슴의 날')
  })
  it('자유운동 1개면 운동 이름만', () => {
    const s = sess({ entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] }] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스')
  })
  it('자유운동 여러개면 "첫운동 외 N건"', () => {
    const s = sess({ entries: [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] },
      { exerciseId: 2, targetWeight: 90, targetReps: 8, targetSets: 4, sets: [] },
    ] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스 외 1건')
  })
  it('삭제된 루틴은 첫운동 외 N건으로', () => {
    const s = sess({ routineId: 999, entries: [
      { exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [] },
      { exerciseId: 2, targetWeight: 90, targetReps: 8, targetSets: 4, sets: [] },
    ] })
    expect(sessionTitle(s, routines, ex)).toBe('벤치프레스 외 1건')
  })
})

describe('sessionSummary', () => {
  it('건너뛴 세트 제외, 드롭은 합산', () => {
    const s = sess({ entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [
      { status: 'done', weight: 60, reps: 10 },
      { status: 'skipped', weight: 60, reps: 0 },
      { status: 'done', weight: 100, reps: 2, drops: [{ weight: 100, reps: 2 }, { weight: 80, reps: 2 }] },
    ] }] })
    expect(sessionSummary(s)).toEqual({ sets: 2, volume: 60 * 10 + (100 * 2 + 80 * 2) })
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/logic/historyView.test.ts`
Expected: FAIL (모듈/함수 없음)

- [ ] **Step 3: 구현** (`historyView.ts` 상단에 Shared Types 블록 + 아래)

```ts
import { FREE_ROUTINE_ID, setVolume, type Session, type Exercise, type Routine } from '../types'

const DOW = ['일', '월', '화', '수', '목', '금', '토']

/** 'YYYY-MM-DD' → 로컬 Date(자정) */
function parseKey(k: string): Date {
  return new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10))
}
export function dowKr(dateKey: string): string { return DOW[parseKey(dateKey).getDay()] }
export function monthDayLabel(dateKey: string): string { return `${+dateKey.slice(5, 7)}월 ${+dateKey.slice(8, 10)}일` }
export function shortMonthDay(dateKey: string): string { return `${+dateKey.slice(5, 7)}/${+dateKey.slice(8, 10)}` }

export function sessionTitle(session: Session, routines: Routine[], exercises: Exercise[]): string {
  if (session.routineId !== FREE_ROUTINE_ID) {
    const r = routines.find((x) => x.id === session.routineId)
    if (r) return r.name
  }
  const first = session.entries[0]
  if (!first) return '운동 기록'
  const name = exercises.find((e) => e.id === first.exerciseId)?.name ?? '운동'
  const more = session.entries.length - 1
  return more > 0 ? `${name} 외 ${more}건` : name
}

export function sessionSummary(session: Session): SessionSummary {
  let sets = 0, volume = 0
  for (const e of session.entries) for (const x of e.sets) {
    if (x.status === 'skipped') continue
    sets += 1; volume += setVolume(x)
  }
  return { sets, volume }
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/logic/historyView.test.ts`
Expected: PASS

- [ ] **Step 5: 커밋**

```bash
git add src/logic/historyView.ts src/logic/historyView.test.ts
git commit -m "feat(history): 날짜·제목·요약 헬퍼 + 테스트"
```

---

### Task 2: 기간 필터

**Files:** Modify `src/logic/historyView.ts`, `src/logic/historyView.test.ts`

**Interfaces:**
- Produces: `periodCutoff(period, now): Date | null`, `filterByPeriod(sessions, period, now): Session[]`

- [ ] **Step 1: 실패 테스트 추가**

```ts
import { periodCutoff, filterByPeriod } from './historyView'

describe('period', () => {
  const now = new Date(2026, 5, 24) // 2026-06-24
  it('전체는 cutoff 없음', () => { expect(periodCutoff('전체', now)).toBeNull() })
  it('1개월 cutoff', () => { expect(periodCutoff('1개월', now)).toEqual(new Date(2026, 4, 24)) })
  it('filterByPeriod 경계', () => {
    const ss = [sess({ id: 1, date: '2026-06-20T09:00:00' }), sess({ id: 2, date: '2026-03-01T09:00:00' })]
    expect(filterByPeriod(ss, '1개월', now).map((s) => s.id)).toEqual([1])
    expect(filterByPeriod(ss, '전체', now).map((s) => s.id)).toEqual([1, 2])
  })
})
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/logic/historyView.test.ts` → FAIL

- [ ] **Step 3: 구현**

```ts
export function periodCutoff(period: Period, now: Date): Date | null {
  const months = period === '1개월' ? 1 : period === '3개월' ? 3 : period === '6개월' ? 6 : 0
  if (months === 0) return null
  return new Date(now.getFullYear(), now.getMonth() - months, now.getDate())
}

export function filterByPeriod(sessions: Session[], period: Period, now: Date): Session[] {
  const cut = periodCutoff(period, now)
  if (!cut) return sessions
  return sessions.filter((s) => new Date(s.date) >= cut)
}
```

- [ ] **Step 4: 통과 확인** → PASS
- [ ] **Step 5: 커밋** — `git commit -am "feat(history): 기간 필터 + 테스트"`

---

### Task 3: 운동별 그룹 + 라인차트 좌표

**Files:** Modify `src/logic/historyView.ts`, `src/logic/historyView.test.ts`

**Interfaces:**
- Produces: `topWeightOf(sets): number`, `buildExerciseGroups(sessions, exercises): ExGroup[]`, `lineChartGeometry(points): ChartGeometry`
- 입력 `sessions`는 이미 데모/기간 필터된 목록(정렬 무관, 내부에서 날짜 오름차순 처리).

- [ ] **Step 1: 실패 테스트 추가**

```ts
import { topWeightOf, buildExerciseGroups, lineChartGeometry } from './historyView'

describe('topWeightOf', () => {
  it('건너뜀/0무게 제외 최고무게', () => {
    expect(topWeightOf([
      { status: 'done', weight: 60, reps: 10 },
      { status: 'skipped', weight: 99, reps: 0 },
      { status: 'done', weight: 62.5, reps: 9 },
    ])).toBe(62.5)
    expect(topWeightOf([{ status: 'done', weight: 0, reps: 15 }])).toBe(0)
  })
})

describe('buildExerciseGroups', () => {
  const exs: Exercise[] = [{ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }]
  const mk = (id: number, date: string, sets: { status: 'done' | 'skipped'; weight: number; reps: number }[]): Session =>
    ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: sets.length, sets }] })
  it('증감·최고·점 구성', () => {
    const g = buildExerciseGroups([
      mk(2, '2026-06-16T09:00', [{ status: 'done', weight: 62.5, reps: 9 }]),
      mk(1, '2026-06-05T09:00', [{ status: 'done', weight: 57.5, reps: 10 }]),
    ], exs)
    expect(g).toHaveLength(1)
    expect(g[0].name).toBe('벤치프레스')
    expect(g[0].count).toBe(2)
    expect(g[0].best).toBe('62.5kg')
    expect(g[0].deltaKind).toBe('up')
    expect(g[0].points.map((p) => p.weight)).toEqual([57.5, 62.5]) // 오름차순
    expect(g[0].points[0].dateLabel).toBe('6/5')
  })
  it('1회면 첫 기록', () => {
    const g = buildExerciseGroups([mk(1, '2026-06-05T09:00', [{ status: 'done', weight: 57.5, reps: 10 }])], exs)
    expect(g[0].deltaKind).toBe('first')
  })
})

describe('lineChartGeometry', () => {
  it('빈 입력', () => { expect(lineChartGeometry([])).toEqual({ wLine: '', rLine: '', pts: [] }) })
  it('1점은 가운데 x=150', () => {
    const geo = lineChartGeometry([{ weight: 60, reps: 10, bw: false, dateLabel: '6/5' }])
    expect(geo.pts[0].x).toBe(150)
    expect(geo.pts[0].wLabel).toBe('60')
  })
  it('맨몸 라벨', () => {
    const geo = lineChartGeometry([{ weight: 0, reps: 15, bw: true, dateLabel: '6/5' }])
    expect(geo.pts[0].wLabel).toBe('맨몸')
  })
})
```

- [ ] **Step 2: 실패 확인** → FAIL

- [ ] **Step 3: 구현**

```ts
import { sessionDateKey } from './calendar'
import type { SetRecord, Muscle } from '../types'

/** 건너뜀 제외, 0 초과 최고 무게(없으면 0=맨몸/미기록). */
export function topWeightOf(sets: SetRecord[]): number {
  let top = 0
  for (const x of sets) { if (x.status === 'skipped') continue; if (x.weight > top) top = x.weight }
  return top
}

export function buildExerciseGroups(sessions: Session[], exercises: Exercise[]): ExGroup[] {
  const asc = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  // exerciseId → { entries in date order }
  const map = new Map<number, { date: string; sets: SetRecord[] }[]>()
  for (const s of asc) for (const e of s.entries) {
    const arr = map.get(e.exerciseId) ?? []
    arr.push({ date: s.date, sets: e.sets })
    map.set(e.exerciseId, arr)
  }
  const groups: ExGroup[] = []
  for (const [exerciseId, recs] of map) {
    const name = exercises.find((e) => e.id === exerciseId)?.name ?? '운동'
    const tops = recs.map((r) => ({ w: topWeightOf(r.sets), date: r.date }))
    const maxW = Math.max(0, ...tops.map((t) => t.w))
    const firstW = tops[0].w, lastW = tops[tops.length - 1].w
    const diff = Math.round((lastW - firstW) * 10) / 10
    let delta = '첫 기록', deltaKind: DeltaKind = 'first'
    if (recs.length > 1) {
      if (diff > 0) { delta = `▲ +${diff}kg`; deltaKind = 'up' }
      else if (diff < 0) { delta = `▼ ${diff}kg`; deltaKind = 'down' }
      else { delta = '유지'; deltaKind = 'flat' }
    }
    const points: ExTrendPoint[] = recs.map((r) => {
      const w = topWeightOf(r.sets)
      // 해당 세션의 탑세트 reps
      let reps = 0, best = -1
      for (const x of r.sets) { if (x.status === 'skipped') continue; if (x.weight >= best) { best = x.weight; reps = x.reps } }
      return { weight: w, reps, bw: w <= 0, dateLabel: shortMonthDay(sessionDateKey(r.date)) }
    })
    const sessions2: ExSessionRow[] = [...recs].reverse().map((r) => {
      const tw = topWeightOf(r.sets)
      return {
        dateShort: monthDayLabel(sessionDateKey(r.date)),
        dow: dowKr(sessionDateKey(r.date)),
        chips: r.sets.filter((x) => x.status !== 'skipped').map((x) => ({
          w: x.weight > 0 ? `${x.weight}kg` : '맨몸',
          r: `${x.reps}회`,
          top: x.weight > 0 && x.weight === tw,
          skipped: false,
        })),
      }
    })
    groups.push({
      exerciseId, name, count: recs.length,
      best: maxW > 0 ? `${maxW}kg` : '맨몸',
      delta, deltaKind, points, sessions: sessions2,
    })
  }
  // 최근 수행 순(마지막 점 날짜 내림차순)
  groups.sort((a, b) => (b.points[b.points.length - 1].dateLabel === a.points[a.points.length - 1].dateLabel ? 0 : 0) || 0)
  return groups.sort((a, b) => {
    const ad = a.points[a.points.length - 1], bd = b.points[b.points.length - 1]
    return bd.dateLabel.localeCompare(ad.dateLabel)
  })
}

export function lineChartGeometry(points: ExTrendPoint[]): ChartGeometry {
  const n = points.length
  if (n === 0) return { wLine: '', rLine: '', pts: [] }
  const W = 300, padL = 18, padR = 18, span = W - padL - padR
  const ws = points.map((p) => p.weight), rs = points.map((p) => p.reps)
  const wMin = Math.min(...ws), wMax = Math.max(...ws)
  const rMin = Math.min(...rs), rMax = Math.max(...rs)
  const mapY = (v: number, mn: number, mx: number, top: number, bot: number) =>
    mx === mn ? Math.round((top + bot) / 2) : Math.round(bot - ((v - mn) / (mx - mn)) * (bot - top))
  const pts: ChartPoint[] = points.map((p, i) => {
    const x = n > 1 ? Math.round(padL + (i * span) / (n - 1)) : Math.round(W / 2)
    const wy = mapY(p.weight, wMin, wMax, 28, 60)
    const ry = mapY(p.reps, rMin, rMax, 104, 136)
    return { x, wy, ry, wyLabel: wy - 9, ryLabel: ry + 16, wLabel: p.bw ? '맨몸' : `${p.weight}`, rLabel: `${p.reps}`, dateLabel: p.dateLabel }
  })
  return { wLine: pts.map((p) => `${p.x},${p.wy}`).join(' '), rLine: pts.map((p) => `${p.x},${p.ry}`).join(' '), pts }
}
```
> 주의: `buildExerciseGroups`의 정렬 첫 줄(`groups.sort(... || 0)`)은 무의미하니 제거하고 두 번째 `sort`만 남길 것(구현 시 정리).

- [ ] **Step 4: 통과 확인** → PASS (정렬 줄 정리 후)
- [ ] **Step 5: 커밋** — `git commit -am "feat(history): 운동별 그룹·라인차트 좌표 + 테스트"`

---

### Task 4: 부위별 그룹

**Files:** Modify `src/logic/historyView.ts`, `src/logic/historyView.test.ts`

**Interfaces:**
- Produces: `buildPartGroups(sessions, exercises): PartGroup[]`

- [ ] **Step 1: 실패 테스트 추가**

```ts
import { buildPartGroups } from './historyView'

describe('buildPartGroups', () => {
  const exs: Exercise[] = [
    { id: 1, name: '벤치', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 },
    { id: 2, name: '스쿼트', equipment: 'freeweight', muscle: '하체', incrementKg: 5 },
  ]
  const s = (id: number, date: string, exId: number, w: number, reps: number): Session =>
    ({ id, routineId: 0, date, note: '', entries: [{ exerciseId: exId, targetWeight: w, targetReps: reps, targetSets: 1, sets: [{ status: 'done', weight: w, reps }] }] })
  it('부위별 누적·세션 막대', () => {
    const g = buildPartGroups([
      s(1, '2026-06-02T09:00', 1, 50, 10), // 가슴 500
      s(2, '2026-06-16T09:00', 1, 60, 10), // 가슴 600
      s(3, '2026-06-14T09:00', 2, 90, 8),  // 하체 720
    ], exs)
    const chest = g.find((x) => x.muscle === '가슴')!
    expect(chest.count).toBe(2)
    expect(chest.total).toBe(1100)
    expect(chest.sessions.map((x) => x.volume)).toEqual([500, 600]) // 오름차순
    expect(Math.max(...chest.sessions.map((x) => x.barPct))).toBe(100)
    expect(chest.sessions[0].dateMini).toBe('6/2')
  })
})
```

- [ ] **Step 2: 실패 확인** → FAIL

- [ ] **Step 3: 구현**

```ts
export function buildPartGroups(sessions: Session[], exercises: Exercise[]): PartGroup[] {
  const muscleOf = new Map<number, Muscle>()
  for (const e of exercises) if (e.id != null) muscleOf.set(e.id, e.muscle)
  const asc = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  // muscle → date → {volume, sets, reps}
  const map = new Map<Muscle, Map<string, { volume: number; sets: number; reps: number }>>()
  for (const s of asc) {
    const dk = sessionDateKey(s.date)
    for (const e of s.entries) {
      const m = muscleOf.get(e.exerciseId); if (!m) continue
      const byDate = map.get(m) ?? new Map(); map.set(m, byDate)
      const cur = byDate.get(dk) ?? { volume: 0, sets: 0, reps: 0 }
      for (const x of e.sets) { if (x.status === 'skipped') continue; cur.sets += 1; cur.reps += x.reps; cur.volume += setVolume(x) }
      byDate.set(dk, cur)
    }
  }
  const groups: PartGroup[] = []
  for (const [muscle, byDate] of map) {
    const dks = [...byDate.keys()].sort()
    const maxVol = Math.max(1, ...dks.map((d) => byDate.get(d)!.volume))
    const sessionsRows: PartSessionRow[] = dks.map((d) => {
      const v = byDate.get(d)!
      return { dateShort: monthDayLabel(d), dow: dowKr(d), dateMini: shortMonthDay(d),
        volume: v.volume, sets: v.sets, reps: v.reps, barPct: Math.max(8, Math.round((100 * v.volume) / maxVol)) }
    })
    groups.push({ muscle, count: dks.length, total: dks.reduce((a, d) => a + byDate.get(d)!.volume, 0), sessions: sessionsRows })
  }
  // 최근 수행 순(마지막 날짜 내림차순)
  return groups.sort((a, b) => b.sessions[b.sessions.length - 1].dateShort.localeCompare(a.sessions[a.sessions.length - 1].dateShort) || 0)
}
```
> 주의: 마지막 정렬은 'M월 D일' 문자열 비교라 부정확할 수 있음 — 구현 시 각 그룹 마지막 세션의 `dks`(정렬키 'YYYY-MM-DD')를 따로 보관해 그 키로 정렬할 것.

- [ ] **Step 4: 통과 확인** → PASS
- [ ] **Step 5: 커밋** — `git commit -am "feat(history): 부위별 그룹 + 테스트"`

---

### Task 5: SessionEditor 추출

**Files:**
- Create: `src/components/SessionEditor.tsx`
- Modify: `src/screens/History.tsx` (현재 내부 `SessionEditor`를 import로 교체 — 이 단계에선 기존 화면 동작 유지)

**Interfaces:**
- Produces: `export default function SessionEditor(props: { session: Session; exName: (id:number)=>string; isWeighted:(id:number)=>boolean; onChange:(c:{entries:SessionEntry[];note:string})=>void; onDone:()=>void })`

- [ ] **Step 1:** `History.tsx` 하단의 `SessionEditor` 함수 전체(주석 포함)를 잘라 `src/components/SessionEditor.tsx`로 이동. 상단 import 추가:
```ts
import { useEffect, useRef, useState } from 'react'
import type { Session, SessionEntry } from '../types'
import CompletedSetRow from './CompletedSetRow'
import ExerciseMemo from './ExerciseMemo'
```
- [ ] **Step 2:** `History.tsx`에서 `import SessionEditor from '../components/SessionEditor'` 추가, 중복 정의 제거.
- [ ] **Step 3:** Run `npx tsc --noEmit` + `npx vitest run src/screens/History.test.tsx` → 기존 테스트 PASS(동작 변화 없음).
- [ ] **Step 4: 커밋** — `git commit -am "refactor(history): SessionEditor 컴포넌트 추출(공용)"`

---

### Task 6: HistoryDetailSheet 컴포넌트

**Files:**
- Create: `src/components/HistoryDetailSheet.tsx`
- Modify: `src/index.css` (시트용 클래스)

**Interfaces:**
- Consumes: `SessionEditor`, `sessionSummary`, `monthDayLabel`, `dowKr`, `topWeightOf`, `setVolume`, `formatElapsed`
- Produces:
```ts
export default function HistoryDetailSheet(props: {
  session: Session
  exercises: Exercise[]
  routines: Routine[]
  editing: boolean
  onEdit: () => void
  onDelete: () => void
  onSaveEdit: (changes: { entries: SessionEntry[]; note: string }) => void
  onClose: () => void
}): JSX.Element
```

**책임:** 디자인 `기록 화면 달력형.dc.html`의 `<!-- detail sheet -->` 블록을 JSX로 옮긴다. 마크업·치수·색은 디자인 그대로(색은 토큰화). 동적 매핑:
- 헤더: `monthDayLabel(dk)` / 제목(`sessionTitle`은 부모가 넘기거나 동일 규칙) / ✎=onEdit · 🗑=onDelete · ✕=onClose.
- 통계 박스: 시간=`session.durationSec!=null ? formatElapsed(session.durationSec) : '-'`, 세트/총무게=`sessionSummary(session)`(총무게 `toLocaleString()+'kg'`).
- 오늘 메모: `session.note` 있을 때 디자인 메모 박스.
- 운동별 항목: 각 `entry`에 대해 이름 / `완료/전체 세트`(완료=비건너뜀 수) / 목표(`목표 {tw>0?tw+'kg·':''}{tReps}회 × {tSets}`) / 세트칩 / 운동 메모(`entry.note`).
- 세트칩(디자인 chip): `tw = topWeightOf(entry.sets)`; 각 set:
  - skipped → 점선 박스 "건너뜀"
  - drops 있음 → 박스에 "드롭" + 체인 `d.weight·d.reps` `→` 연결
  - 일반 → 위 라벨 `★ 최고`(top: `weight>0 && weight===tw`) 또는 `SET i+1`, 무게(`weight>0?weight+'kg':'맨몸'`), 횟수(`reps회`)
- `editing===true`면 시트 본문(통계 아래)을 `<SessionEditor .../>`로 교체, 헤더 ✎ 숨김.

**CSS 추가(`index.css`):**
```css
/* 기록 상세 시트 */
.hsheet-scroll { -ms-overflow-style: none; scrollbar-width: none; }
.hsheet-scroll::-webkit-scrollbar { width: 0; height: 0; }
@keyframes hsheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
.hsheet-panel { animation: hsheet-up .22s ease-out; }
```

- [ ] **Step 1:** 컴포넌트 작성(위 책임대로, 디자인 마크업 번역). 시트는 `position: fixed; inset: 0; z-index` 오버레이 + 하단 패널. 패널 스크롤 영역에 `className="hsheet-scroll"`, 패널에 `className="hsheet-panel"`.
- [ ] **Step 2:** 렌더 테스트(`src/components/HistoryDetailSheet.test.tsx`):
```tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import HistoryDetailSheet from './HistoryDetailSheet'
import type { Session, Exercise } from '../types'
const ex: Exercise[] = [{ id: 1, name: '벤치프레스', equipment: 'freeweight', muscle: '가슴', incrementKg: 2.5 }]
const s: Session = { id: 5, routineId: 0, date: '2026-06-16T09:00', note: '좋았음', durationSec: 2730,
  entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 10, targetSets: 3, sets: [
    { status: 'done', weight: 60, reps: 10 }, { status: 'skipped', weight: 0, reps: 0 }] }] }
it('보기 모드 렌더 + 삭제 콜백', () => {
  const onDelete = vi.fn()
  render(<HistoryDetailSheet session={s} exercises={ex} routines={[]} editing={false}
    onEdit={() => {}} onDelete={onDelete} onSaveEdit={() => {}} onClose={() => {}} />)
  expect(screen.getByText('벤치프레스')).toBeInTheDocument()
  expect(screen.getByText('건너뜀')).toBeInTheDocument()
  fireEvent.click(screen.getByLabelText('이 기록 삭제'))
  expect(onDelete).toHaveBeenCalled()
})
```
- [ ] **Step 3:** Run `npx vitest run src/components/HistoryDetailSheet.test.tsx` → 처음 FAIL, 구현/aria-label 맞춘 뒤 PASS.
- [ ] **Step 4: 커밋** — `git commit -am "feat(history): 상세 바텀시트(보기+수정+삭제)"`

---

### Task 7: History.tsx 3탭 재작성

**Files:** Modify `src/screens/History.tsx`

**Consumes:** Task1~6 전부 + `useLiveQuery`, `listAllSessions/listRoutines/listExercises`, `deleteSession/updateSession`, `getDemoRoutineId`, `monthCells/dateKey/sessionDateKey`, `useSearchParams`.

**책임:** 디자인의 헤더 제외 화면 본문(탭바·기간선택기·날짜별·운동별·부위별 + 시트)을 구현. 디자인의 phone-frame/notch는 제외(앱이 이미 모바일 뷰).
- 상태: `tab/period/selected/ym/sheetId/editingId`.
- 데이터: `const demoId = getDemoRoutineId(); const real = sessions.filter(s => s.routineId !== demoId)`.
- 탭 본문:
  - **날짜별**: `monthCells(y,m)`로 달력(칸=점만, §스펙). `byDay`로 선택일 세션들 → 세션마다 요약 카드(제목 `sessionTitle`, 시간/세트/총무게, 운동칩, 상세 보기 버튼 → `setSheetId(s.id)`). 빈 날 카드.
  - **운동별**: `buildExerciseGroups(filterByPeriod(real, period, new Date()), exercises)` → 카드 + `lineChartGeometry(g.points)`로 SVG + 세션 행. 빈 상태.
  - **부위별**: `buildPartGroups(filterByPeriod(real, period, new Date()), exercises)` → 카드 + 막대 + 행. 빈 상태.
- 시트: `sheetId`에 해당하는 세션을 `HistoryDetailSheet`로. `onEdit=()=>setEditingId(sheetId)`, `onSaveEdit=updateSession`, `onDelete`=확인 후 `deleteSession`+시트 닫기, `onClose`=시트/수정 닫기.
- `?date` 딥링크: 기존처럼 초기 `selected`.
- 기존 `removeSession` 확인 로직 유지("이 기록을 삭제할까요? 되돌릴 수 없어요.").

- [ ] **Step 1:** `History.tsx` 재작성(위 책임). 디자인 마크업을 토큰/인라인으로 번역. 캘린더 칸은 디자인 cell 스타일(점 포함).
- [ ] **Step 2:** Run `npx tsc --noEmit` → 통과.
- [ ] **Step 3:** 기존 `History.test.tsx` 확인 → 깨지면 새 UI에 맞게 갱신(쿼리 셀렉터/문구). 달력·탭·상세 동작 검증 테스트 보강.
   Run: `npx vitest run src/screens/History.test.tsx` → PASS
- [ ] **Step 4: 커밋** — `git commit -am "feat(history): 3탭(날짜별/운동별/부위별) 재작성"`

---

### Task 8: 코치마크(투어) 갱신

**Files:** Modify `src/screens/History.tsx` (`HISTORY_TOUR` + `data-tour` 타깃)

- [ ] **Step 1:** 새 UI에 맞게 투어 갱신. 타깃 후보: `tabs`(3탭), `calendar`(달력), `detail-btn`(상세 보기). 문구는 실제 동작과 일치(메모리: 온보딩 원칙). 예:
  - `tabs`: "날짜별·운동별·부위별로 기록을 골라 볼 수 있어요."
  - `calendar`: "점이 있는 날이 운동한 날이에요. 날짜를 누르면 아래에 그날 기록이 나와요."
  - `detail-btn`: "상세 보기를 누르면 세트별 무게·횟수까지 볼 수 있어요."
- [ ] **Step 2:** 해당 요소에 `data-tour` 부여. `npx vitest run src/screens/History.test.tsx` → PASS.
- [ ] **Step 3: 커밋** — `git commit -am "feat(history): 코치마크를 새 3탭 UI에 맞게 갱신"`

---

### Task 9: 전체 검증

- [ ] **Step 1:** `npx tsc --noEmit` → 0 errors.
- [ ] **Step 2:** `npx vitest run` → 전체 PASS.
- [ ] **Step 3:** `npm run build` → 성공.
- [ ] **Step 4:** 개발 서버 실행 후 브라우저로 3탭/달력/상세/수정/삭제/기간필터 동작·시각을 디자인과 대조(스크린샷). 어긋나면 수정.
- [ ] **Step 5:** `/code-review` 또는 리뷰 후 정리 커밋.

## Self-Review (작성자 점검)

- **스펙 커버리지:** 3탭(Task7), 날짜별 달력+점(Task7), 요약카드 제목규칙(Task1,7), 상세시트+수정삭제(Task5,6,7), 운동별 선그래프(Task3,7), 부위별 막대(Task4,7), 기간필터(Task2,7), 데모제외(Task7), 다중세션(Task7), 드롭/건너뜀/맨몸 칩(Task3,6), 코치마크(Task8). ✔
- **플레이스홀더:** 로직/테스트는 전체 코드 포함. 뷰는 디자인 .dc.html이 마크업 원본 — "번역"은 구체 작업으로 간주. ✔
- **타입 일관성:** `ExGroup/PartGroup/ChartGeometry/ExTrendPoint` 등 Shared Types 블록 단일 정의, Task3/4/6/7에서 동일 이름 사용. ✔ (Task3·4의 정렬 보조 줄은 구현 시 정리 메모 포함)
