# 그릿 과거 기록 백필 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 그릿 기능 이전에 앱에 쌓인 진짜 운동 기록에 `origin: 'workout'`을 일회성으로 백필해 그릿 점수에 반영한다(데모 제외, 계산·UI 로직 무변경).

**Architecture:** 신규 `src/lib/gritBackfill.ts`의 `backfillWorkoutOrigin()`가 앱 시작 시 딱 한 번 실행돼, 데모가 아니고 `origin`이 없는 기존 세션에 `origin:'workout'`을 `db.sessions.modify`로 찍는다. `localStorage` 가드 플래그로 "한 번"을 못박아, 나중에 추가될 못 믿을 세션이 소급 도장받는 걸 막는다(무결성 유지). `gritSeries` 등은 그대로.

**Tech Stack:** TypeScript, Dexie(IndexedDB), Vitest. 외부 라이브러리 추가 없음.

## Global Constraints

- **백필은 일회성.** `localStorage['health:gritOriginBackfilled'] === '1'`이면 무동작. 작업 후 플래그 설정.
- **데모 제외(verbatim).** 데모 루틴 id = `getDemoRoutineId()`(활성) + 이름이 `DEMO_ROUTINE_NAME`인 루틴들의 id. 이 루틴의 세션엔 도장 안 찍음.
- **찍는 값(verbatim):** `origin: 'workout'`. 대상 = `origin == null` 이고 데모 아닌 세션만.
- **계산·UI 무변경.** `gritSeries`/`GritCard`/`Grit.tsx`/`FinishCard` 손대지 않는다.
- 커밋은 작업 단위로.

---

### Task 1: backfillWorkoutOrigin + main.tsx 배선

데모 아닌 origin-없는 기존 세션에 `origin:'workout'`을 일회성 백필하는 함수와 앱 시작 배선.

**Files:**
- Create: `src/lib/gritBackfill.ts`
- Test: `src/lib/gritBackfill.test.ts`
- Modify: `src/main.tsx` (기존 `void ensureSettings()` 등 옆에 호출 추가)

**Interfaces:**
- Consumes: `db`(`../db`), `listRoutines`(`../repo`), `getDemoRoutineId`·`DEMO_ROUTINE_NAME`(`./demo`), `addSession`(테스트용).
- Produces: `backfillWorkoutOrigin(): Promise<number>` — 도장 찍은 세션 수 반환. 가드 플래그 있으면 0.

- [ ] **Step 1: Write the failing test**

Create `src/lib/gritBackfill.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db'
import { addSession, saveRoutine } from '../repo'
import { DEMO_ROUTINE_NAME } from './demo'
import { backfillWorkoutOrigin } from './gritBackfill'
import { gritToday } from '../logic/grit'

const FLAG = 'health:gritOriginBackfilled'

describe('backfillWorkoutOrigin', () => {
  beforeEach(async () => {
    await db.sessions.clear()
    await db.routines.clear()
    localStorage.clear()
  })

  it('데모 아닌 origin-없는 세션에 origin:workout을 찍는다', async () => {
    const id = await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [] })
    const n = await backfillWorkoutOrigin()
    expect(n).toBe(1)
    const s = await db.sessions.get(id)
    expect(s!.origin).toBe('workout')
  })

  it('데모 루틴(이름 매칭) 세션은 안 찍는다', async () => {
    const demoId = await saveRoutine({ name: DEMO_ROUTINE_NAME, order: 0, exercises: [] })
    const sid = await addSession({ routineId: demoId, date: new Date().toISOString(), note: '', entries: [] })
    await backfillWorkoutOrigin()
    const s = await db.sessions.get(sid)
    expect(s!.origin).toBeUndefined()
  })

  it('이미 origin 있는 세션은 안 건드리고, 멱등이다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    const n = await backfillWorkoutOrigin()
    expect(n).toBe(0)
  })

  it('가드 플래그가 있으면 아무 것도 안 한다', async () => {
    localStorage.setItem(FLAG, '1')
    const id = await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [] })
    const n = await backfillWorkoutOrigin()
    expect(n).toBe(0)
    const s = await db.sessions.get(id)
    expect(s!.origin).toBeUndefined()
  })

  it('백필 후 gritToday가 과거 기록을 반영한다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [] })
    expect(gritToday(await db.sessions.toArray(), new Date())).toBe(0) // 백필 전엔 0
    await backfillWorkoutOrigin()
    expect(gritToday(await db.sessions.toArray(), new Date())).toBe(6) // 백필 후 오늘 기록 +6
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/gritBackfill.test.ts`
Expected: FAIL — `Cannot find module './gritBackfill'`.

- [ ] **Step 3: Write minimal implementation**

Create `src/lib/gritBackfill.ts`:

```ts
import { db } from '../db'
import { listRoutines } from '../repo'
import { getDemoRoutineId, DEMO_ROUTINE_NAME } from './demo'

const FLAG = 'health:gritOriginBackfilled'

/**
 * 그릿 기능 이전에 쌓인 진짜 운동 기록에 origin:'workout'을 일회성 백필한다.
 * - 데모(활성 데모 id 또는 이름이 DEMO_ROUTINE_NAME인 루틴) 세션은 제외.
 * - origin이 이미 있는 세션은 건너뜀(멱등).
 * - 가드 플래그로 "한 번"을 못박아, 이후 추가될 못 믿을 세션의 소급 도장을 막는다(무결성).
 * @returns 도장 찍은 세션 수(플래그가 있으면 0).
 */
export async function backfillWorkoutOrigin(): Promise<number> {
  try { if (localStorage.getItem(FLAG) === '1') return 0 } catch { /* 무시 */ }

  const activeDemo = getDemoRoutineId()
  const demoIds = new Set(
    (await listRoutines())
      .filter((r) => r.id === activeDemo || r.name === DEMO_ROUTINE_NAME)
      .map((r) => r.id),
  )

  const n = await db.sessions
    .filter((s) => s.origin == null && !demoIds.has(s.routineId))
    .modify({ origin: 'workout' })

  try { localStorage.setItem(FLAG, '1') } catch { /* 무시 */ }
  return n
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/gritBackfill.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Wire into app startup**

In `src/main.tsx`, add the import next to the existing repo import and the call next to the other `void` startup calls:

```ts
import { backfillWorkoutOrigin } from './lib/gritBackfill'
```

```ts
void backfillWorkoutOrigin()
```

(Place the call right after `void ensureDefaultExercises()`.)

- [ ] **Step 6: Build + full test suite**

Run: `npm run build && npm test`
Expected: 빌드 성공. 그릿 백필 5테스트 통과. 기존 실패 2건(`Workout.test.tsx` ⋯메뉴, 그릿과 무관·선존재) 외 회귀 없음.

- [ ] **Step 7: Commit**

```bash
git add src/lib/gritBackfill.ts src/lib/gritBackfill.test.ts src/main.tsx
git commit -m "feat(grit): 과거 진짜 기록에 origin 일회성 백필(데모 제외·무결성 유지)"
```

---

### Task 2: 실기기 확인 (browse)

새 IndexedDB에 과거 세션(origin 없이)을 넣고 앱을 띄워, 백필로 그릿이 0이 아닌 값으로 시작하는지 확인한다.

**Files:** 없음(수동 검증).

- [ ] **Step 1: Dev 서버 + 과거 기록 심기**

Run: `npm run dev` (백그라운드). browse로 열고, 콘솔에서 origin 없는 과거 세션 몇 개를 심는다(예: 최근 3일 각각). `localStorage['health:gritOriginBackfilled']`를 지우고 새로고침.

- [ ] **Step 2: 홈 그릿 확인**

새로고침 후 홈 그릿 카드가 0이 아니라 과거 기록 리플레이 값으로 시작하는지 스크린샷.

- [ ] **Step 3: 재실행 멱등 확인**

한 번 더 새로고침해도 그릿이 안 뛰는지(백필 재실행 안 함) 확인.

- [ ] **Step 4: 데모 제외 확인**

체험(데모)을 돌린 뒤에도 데모 기록이 그릿에 안 섞이는지 확인.

- [ ] **Step 5: 문제 없으면 커밋 없음**

---

## Self-Review

**Spec coverage 대조:**
- 과거 진짜 기록 반영 → Task 1(백필). ✅
- 데모 제외 → Task 1(demoIds 이름·활성 id 매칭). ✅
- 무결성(게이트 유지·플래그로 일회성) → Task 1(origin 게이트 무변경 + FLAG). ✅
- 계산·UI 무변경 → Task 1은 신규 모듈 + main.tsx 1줄만. ✅
- 조용히 반영(UI 없음) → main.tsx fire-and-forget, GritCard가 useLiveQuery로 자동 갱신. ✅
- 엔드투엔드(백필 후 그릿 반영) → Task 1 Step 1 마지막 테스트. ✅

**Placeholder scan:** 실제 코드·명령·기대 출력만. TODO/TBD 없음. ✅

**Type consistency:** `backfillWorkoutOrigin(): Promise<number>` 시그니처가 테스트·구현·배선에서 일치. `DEMO_ROUTINE_NAME`·`getDemoRoutineId`는 `lib/demo.ts` 기존 export. `db.sessions.filter().modify()`는 Dexie 표준. ✅
