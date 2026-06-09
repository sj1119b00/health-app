# 헬스 루틴 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** GPT 루틴을 출발점으로 깔고 실제 수행을 세트별로 기록해, 나에게 맞는 무게로 다듬고 점진적 과부하를 제안하는 개인용 PWA를 만든다.

**Architecture:** React + Vite + TypeScript SPA. 데이터는 Dexie(IndexedDB) 로컬 저장. 화면은 HashRouter로 5개. 점진적 과부하/세션 정규화/백업은 순수 함수로 분리해 단독 테스트(Vitest). PWA는 vite-plugin-pwa(설치 + 오프라인 앱 셸).

**Tech Stack:** React 18, Vite, TypeScript, Dexie + dexie-react-hooks, react-router-dom(HashRouter), Vitest + @testing-library/react + jsdom + fake-indexeddb, vite-plugin-pwa.

---

## File Structure

| File | 책임 |
|---|---|
| `src/types.ts` | 모든 도메인 타입(Exercise/Routine/Session/Settings) |
| `src/db.ts` | Dexie 스키마 + `db` 인스턴스 |
| `src/repo.ts` | DB 접근 함수(CRUD, 최신세션, export/import) |
| `src/logic/finalize.ts` | 세션 종료 시 세트 정규화(순수) |
| `src/logic/suggest.ts` | 점진적 과부하 제안(순수) |
| `src/logic/backup.ts` | 백업 직렬화/파싱 검증(순수) |
| `src/lib/sound.ts` | 비프음(WebAudio) + 오디오 언락 |
| `src/hooks/useRestTimer.ts` | 휴식 카운트다운 훅 |
| `src/screens/Home.tsx` | 루틴 목록 |
| `src/screens/RoutineEdit.tsx` | 루틴 편집 |
| `src/screens/Session.tsx` | 운동 중(세트 체크 + 타이머) |
| `src/screens/History.tsx` | 기록 |
| `src/screens/Settings.tsx` | 설정/백업 |
| `src/App.tsx` | 라우팅 + 앱 셸 |
| `src/index.css` | 모바일 우선 스타일 |
| `src/main.tsx` | 엔트리 |

각 화면은 `repo.ts`만 통해 데이터에 접근한다. 순수 로직은 `src/logic/`에 모아 UI 없이 테스트한다.

---

## Task 0: 프로젝트 스캐폴드 + 의존성

**Files:**
- Create: 전체 Vite 프로젝트(`package.json`, `vite.config.ts`, `src/`, ...)

- [ ] **Step 1: Vite React-TS 스캐폴드**

현재 폴더(`C:\health-app`)에 생성. 이미 `docs/`와 `.git`이 있으므로 `.`에 스캐폴드.

```bash
npm create vite@latest . -- --template react-ts
```

프롬프트에서 기존 파일 유지를 물으면 "Ignore files and continue" 선택.

- [ ] **Step 2: 런타임/개발 의존성 설치**

```bash
npm install dexie dexie-react-hooks react-router-dom
npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom fake-indexeddb vite-plugin-pwa
```

- [ ] **Step 3: Vitest/PWA 설정**

`vite.config.ts` 전체를 아래로 교체:

```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '헬스 루틴',
        short_name: '헬스루틴',
        start_url: './',
        display: 'standalone',
        background_color: '#111827',
        theme_color: '#111827',
        icons: [],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
})
```

- [ ] **Step 4: 테스트 셋업 파일 생성**

Create `src/test-setup.ts`:

```ts
import '@testing-library/jest-dom'
import 'fake-indexeddb/auto'
```

- [ ] **Step 5: package.json 스크립트에 test 추가**

`package.json`의 `"scripts"`에 추가(기존 dev/build/preview 유지):

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 6: dev 서버 동작 확인**

Run: `npm run dev`
Expected: Vite가 `http://localhost:5173`에서 기동, 기본 React 페이지 표시. 확인 후 Ctrl+C.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite React-TS PWA with Vitest"
```

---

## Task 1: 도메인 타입 + Dexie 스키마

**Files:**
- Create: `src/types.ts`
- Create: `src/db.ts`

- [ ] **Step 1: 타입 정의**

Create `src/types.ts`:

```ts
export type ExerciseKind = 'weighted' | 'bodyweight'
export type BodyPart = 'upper' | 'lower'

export interface Exercise {
  id?: number
  name: string
  kind: ExerciseKind
  bodyPart: BodyPart
  incrementKg: number
}

export interface RoutineExercise {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
}

export interface Routine {
  id?: number
  name: string
  order: number
  exercises: RoutineExercise[]
}

export type SetStatus = 'done' | 'modified' | 'skipped'

export interface SetRecord {
  status: SetStatus
  weight: number
  reps: number
}

export interface SessionEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  sets: SetRecord[]
}

export interface Session {
  id?: number
  routineId: number
  date: string // ISO
  entries: SessionEntry[]
  note: string
}

export interface Settings {
  id?: number // singleton, always 1
  defaultIncrementUpper: number
  defaultIncrementLower: number
  defaultRestSeconds: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  defaultIncrementUpper: 2.5,
  defaultIncrementLower: 5,
  defaultRestSeconds: 90,
}
```

- [ ] **Step 2: Dexie 스키마**

Create `src/db.ts`:

```ts
import Dexie, { type Table } from 'dexie'
import type { Exercise, Routine, Session, Settings } from './types'

export class HealthDB extends Dexie {
  exercises!: Table<Exercise, number>
  routines!: Table<Routine, number>
  sessions!: Table<Session, number>
  settings!: Table<Settings, number>

  constructor() {
    super('health-routine-db')
    this.version(1).stores({
      exercises: '++id, name',
      routines: '++id, order',
      sessions: '++id, routineId, date',
      settings: 'id',
    })
  }
}

export const db = new HealthDB()
```

- [ ] **Step 3: 타입 컴파일 확인**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 4: Commit**

```bash
git add src/types.ts src/db.ts
git commit -m "feat: add domain types and Dexie schema"
```

---

## Task 2: 세션 정규화 로직 (finalizeSets) — TDD

종료 시 손대지 않은 세트(null)는 `skipped`로 채운다.

**Files:**
- Create: `src/logic/finalize.ts`
- Test: `src/logic/finalize.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

Create `src/logic/finalize.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { finalizeSets } from './finalize'
import type { SetRecord } from '../types'

describe('finalizeSets', () => {
  it('null 세트는 skipped로 채운다', () => {
    const done: SetRecord = { status: 'done', weight: 60, reps: 12 }
    const result = finalizeSets([done, null, null])
    expect(result).toEqual([
      done,
      { status: 'skipped', weight: 0, reps: 0 },
      { status: 'skipped', weight: 0, reps: 0 },
    ])
  })

  it('modified 세트는 그대로 보존한다', () => {
    const mod: SetRecord = { status: 'modified', weight: 50, reps: 10 }
    expect(finalizeSets([mod])).toEqual([mod])
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/logic/finalize.test.ts`
Expected: FAIL — "finalizeSets is not a function" (모듈 없음).

- [ ] **Step 3: 최소 구현**

Create `src/logic/finalize.ts`:

```ts
import type { SetRecord } from '../types'

export function finalizeSets(sets: (SetRecord | null)[]): SetRecord[] {
  return sets.map((s) => s ?? { status: 'skipped', weight: 0, reps: 0 })
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/logic/finalize.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/logic/finalize.ts src/logic/finalize.test.ts
git commit -m "feat: finalizeSets normalizes untouched sets to skipped"
```

---

## Task 3: 점진적 과부하 제안 (suggestNextTargets) — TDD

규칙: 무게형 + 최근 세션의 해당 운동 **모든 세트 done** → `+incrementKg` 제안(raised). 아니면 같은 무게 유지. 맨몸형 → 무게 제안 없음. 최근 세션 없음 → 루틴 기준값.

**Files:**
- Create: `src/logic/suggest.ts`
- Test: `src/logic/suggest.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

Create `src/logic/suggest.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { suggestNextTargets } from './suggest'
import type { Exercise, Routine, Session } from '../types'

const bench: Exercise = { id: 1, name: '벤치', kind: 'weighted', bodyPart: 'upper', incrementKg: 2.5 }
const pullup: Exercise = { id: 2, name: '풀업', kind: 'bodyweight', bodyPart: 'upper', incrementKg: 0 }
const byId = { 1: bench, 2: pullup }

const routine: Routine = {
  id: 10, name: '상체', order: 0,
  exercises: [
    { exerciseId: 1, targetWeight: 60, targetReps: 12, targetSets: 4, restSeconds: 90 },
    { exerciseId: 2, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: 60 },
  ],
}

function session(sets: Session['entries'][number]['sets']): Session {
  return {
    id: 99, routineId: 10, date: '2026-06-01T10:00:00Z', note: '',
    entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 12, targetSets: 4, sets }],
  }
}

describe('suggestNextTargets', () => {
  it('최근 세션 없으면 루틴 기준값, raised=false', () => {
    const s = suggestNextTargets(routine, null, byId)
    expect(s[0]).toMatchObject({ exerciseId: 1, suggestedWeight: 60, raised: false })
  })

  it('모든 세트 done이면 +increment 제안(raised=true)', () => {
    const allDone = Array(4).fill({ status: 'done', weight: 60, reps: 12 })
    const s = suggestNextTargets(routine, session(allDone), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 62.5, raised: true })
    expect(s[0].lastSets).toHaveLength(4)
  })

  it('하나라도 modified/skipped면 무게 유지(raised=false)', () => {
    const mixed = [
      { status: 'done', weight: 60, reps: 12 },
      { status: 'modified', weight: 50, reps: 10 },
      { status: 'skipped', weight: 0, reps: 0 },
      { status: 'skipped', weight: 0, reps: 0 },
    ] as Session['entries'][number]['sets']
    const s = suggestNextTargets(routine, session(mixed), byId)
    expect(s[0]).toMatchObject({ suggestedWeight: 60, raised: false })
  })

  it('맨몸 운동은 무게 제안 없음(raised=false, suggestedWeight 0)', () => {
    const s = suggestNextTargets(routine, null, byId)
    expect(s[1]).toMatchObject({ exerciseId: 2, suggestedWeight: 0, raised: false })
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/logic/suggest.test.ts`
Expected: FAIL — 모듈/함수 없음.

- [ ] **Step 3: 최소 구현**

Create `src/logic/suggest.ts`:

```ts
import type { Exercise, Routine, Session, SetRecord } from '../types'

export interface Suggestion {
  exerciseId: number
  suggestedWeight: number
  raised: boolean
  lastSets?: SetRecord[]
}

export function suggestNextTargets(
  routine: Routine,
  lastSession: Session | null,
  exercisesById: Record<number, Exercise>,
): Suggestion[] {
  return routine.exercises.map((re) => {
    const ex = exercisesById[re.exerciseId]
    let suggestedWeight = re.targetWeight
    let raised = false
    let lastSets: SetRecord[] | undefined

    const lastEntry = lastSession?.entries.find((e) => e.exerciseId === re.exerciseId)
    if (ex?.kind === 'weighted' && lastEntry) {
      lastSets = lastEntry.sets
      const allDone =
        lastEntry.sets.length === lastEntry.targetSets &&
        lastEntry.sets.every((s) => s.status === 'done')
      if (allDone) {
        suggestedWeight = lastEntry.targetWeight + ex.incrementKg
        raised = true
      } else {
        suggestedWeight = lastEntry.targetWeight
      }
    }

    return { exerciseId: re.exerciseId, suggestedWeight, raised, lastSets }
  })
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/logic/suggest.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/logic/suggest.ts src/logic/suggest.test.ts
git commit -m "feat: suggestNextTargets progressive-overload rule"
```

---

## Task 4: 백업 직렬화/검증 (backup) — TDD

**Files:**
- Create: `src/logic/backup.ts`
- Test: `src/logic/backup.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

Create `src/logic/backup.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { serializeBackup, parseBackup, type BackupData } from './backup'

const data: BackupData = {
  version: 1,
  exercises: [{ id: 1, name: '벤치', kind: 'weighted', bodyPart: 'upper', incrementKg: 2.5 }],
  routines: [],
  sessions: [],
  settings: [{ id: 1, defaultIncrementUpper: 2.5, defaultIncrementLower: 5, defaultRestSeconds: 90 }],
}

describe('backup', () => {
  it('직렬화 → 파싱 라운드트립', () => {
    expect(parseBackup(serializeBackup(data))).toEqual(data)
  })

  it('잘못된 JSON은 throw', () => {
    expect(() => parseBackup('not json{')).toThrow()
  })

  it('필수 배열 키 없으면 throw', () => {
    expect(() => parseBackup(JSON.stringify({ version: 1, exercises: [] }))).toThrow(/routines/)
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/logic/backup.test.ts`
Expected: FAIL — 모듈 없음.

- [ ] **Step 3: 최소 구현**

Create `src/logic/backup.ts`:

```ts
import type { Exercise, Routine, Session, Settings } from '../types'

export interface BackupData {
  version: number
  exercises: Exercise[]
  routines: Routine[]
  sessions: Session[]
  settings: Settings[]
}

const ARRAY_KEYS: (keyof BackupData)[] = ['exercises', 'routines', 'sessions', 'settings']

export function serializeBackup(data: BackupData): string {
  return JSON.stringify(data, null, 2)
}

export function parseBackup(json: string): BackupData {
  const obj = JSON.parse(json) as Record<string, unknown>
  if (typeof obj !== 'object' || obj === null) throw new Error('백업 형식이 올바르지 않습니다')
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(obj[key])) throw new Error(`백업에 ${key} 배열이 없습니다`)
  }
  return obj as unknown as BackupData
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/logic/backup.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/logic/backup.ts src/logic/backup.test.ts
git commit -m "feat: backup serialize/parse with validation"
```

---

## Task 5: 데이터 접근 레이어 (repo) + import/export — TDD

**Files:**
- Create: `src/repo.ts`
- Test: `src/repo.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

Create `src/repo.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './db'
import {
  ensureSettings, getSettings, addExercise, listExercises,
  saveRoutine, getRoutine, getLatestSession, addSession, exportAll, importAll,
} from './repo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('repo', () => {
  it('ensureSettings는 기본 설정을 1회 생성', async () => {
    await ensureSettings()
    await ensureSettings()
    const s = await getSettings()
    expect(s.defaultRestSeconds).toBe(90)
    expect(await db.settings.count()).toBe(1)
  })

  it('운동 추가/조회', async () => {
    const id = await addExercise({ name: '벤치', kind: 'weighted', bodyPart: 'upper', incrementKg: 2.5 })
    const all = await listExercises()
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe(id)
  })

  it('루틴 저장/조회', async () => {
    const id = await saveRoutine({ name: '상체', order: 0, exercises: [] })
    const r = await getRoutine(id)
    expect(r?.name).toBe('상체')
  })

  it('getLatestSession은 routine의 최신 세션 1개', async () => {
    await addSession({ routineId: 1, date: '2026-06-01T00:00:00Z', entries: [], note: '' })
    await addSession({ routineId: 1, date: '2026-06-08T00:00:00Z', entries: [], note: '' })
    const latest = await getLatestSession(1)
    expect(latest?.date).toBe('2026-06-08T00:00:00Z')
  })

  it('export → import 라운드트립(전체 교체)', async () => {
    await addExercise({ name: '벤치', kind: 'weighted', bodyPart: 'upper', incrementKg: 2.5 })
    const backup = await exportAll()
    await addExercise({ name: '스쿼트', kind: 'weighted', bodyPart: 'lower', incrementKg: 5 })
    expect(await db.exercises.count()).toBe(2)
    await importAll(backup)
    expect(await db.exercises.count()).toBe(1)
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/repo.test.ts`
Expected: FAIL — 모듈 없음.

- [ ] **Step 3: 최소 구현**

Create `src/repo.ts`:

```ts
import { db } from './db'
import { DEFAULT_SETTINGS, type Exercise, type Routine, type Session, type Settings } from './types'
import { serializeBackup, parseBackup, type BackupData } from './logic/backup'

export async function ensureSettings(): Promise<void> {
  const existing = await db.settings.get(1)
  if (!existing) await db.settings.put({ ...DEFAULT_SETTINGS, id: 1 })
}

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { ...DEFAULT_SETTINGS, id: 1 }
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put({ ...s, id: 1 })
}

export async function addExercise(ex: Omit<Exercise, 'id'>): Promise<number> {
  return db.exercises.add(ex as Exercise)
}

export function listExercises(): Promise<Exercise[]> {
  return db.exercises.toArray()
}

export async function saveRoutine(r: Routine): Promise<number> {
  return db.routines.put(r)
}

export function getRoutine(id: number): Promise<Routine | undefined> {
  return db.routines.get(id)
}

export function listRoutines(): Promise<Routine[]> {
  return db.routines.orderBy('order').toArray()
}

export async function deleteRoutine(id: number): Promise<void> {
  await db.routines.delete(id)
}

export async function getLatestSession(routineId: number): Promise<Session | undefined> {
  const sessions = await db.sessions.where('routineId').equals(routineId).toArray()
  if (sessions.length === 0) return undefined
  return sessions.sort((a, b) => b.date.localeCompare(a.date))[0]
}

export function listSessions(routineId: number): Promise<Session[]> {
  return db.sessions.where('routineId').equals(routineId).reverse().sortBy('date')
}

export async function addSession(s: Session): Promise<number> {
  return db.sessions.add(s)
}

export async function exportAll(): Promise<BackupData> {
  return {
    version: 1,
    exercises: await db.exercises.toArray(),
    routines: await db.routines.toArray(),
    sessions: await db.sessions.toArray(),
    settings: await db.settings.toArray(),
  }
}

export function exportAllJson(): Promise<string> {
  return exportAll().then(serializeBackup)
}

export async function importAll(data: BackupData): Promise<void> {
  await db.transaction('rw', db.exercises, db.routines, db.sessions, db.settings, async () => {
    await Promise.all([
      db.exercises.clear(), db.routines.clear(), db.sessions.clear(), db.settings.clear(),
    ])
    await db.exercises.bulkAdd(data.exercises)
    await db.routines.bulkAdd(data.routines)
    await db.sessions.bulkAdd(data.sessions)
    await db.settings.bulkAdd(data.settings)
  })
}

export async function importJson(json: string): Promise<void> {
  await importAll(parseBackup(json))
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/repo.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/repo.ts src/repo.test.ts
git commit -m "feat: repo data-access layer with import/export"
```

---

## Task 6: 비프음 + 오디오 언락

**Files:**
- Create: `src/lib/sound.ts`

- [ ] **Step 1: 구현**

Create `src/lib/sound.ts`:

```ts
let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext ?? (window as any).webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  return ctx
}

// 사용자 제스처(운동 시작 탭)에서 호출해 오디오를 언락한다.
export function unlockAudio(): void {
  const c = getCtx()
  if (c && c.state === 'suspended') void c.resume()
}

export function playBeep(): void {
  const c = getCtx()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.frequency.value = 880
  gain.gain.value = 0.2
  osc.connect(gain).connect(c.destination)
  osc.start()
  osc.stop(c.currentTime + 0.25)
}

export function vibrate(ms = 400): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms)
}
```

- [ ] **Step 2: 컴파일 확인**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 3: Commit**

```bash
git add src/lib/sound.ts
git commit -m "feat: beep sound + audio unlock + vibrate helpers"
```

---

## Task 7: 휴식 타이머 훅 (useRestTimer) — TDD

**Files:**
- Create: `src/hooks/useRestTimer.ts`
- Test: `src/hooks/useRestTimer.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

Create `src/hooks/useRestTimer.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useRestTimer } from './useRestTimer'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useRestTimer', () => {
  it('start하면 카운트다운하고 0에서 onComplete 호출', () => {
    const onComplete = vi.fn()
    const { result } = renderHook(() => useRestTimer(onComplete))

    act(() => result.current.start(3))
    expect(result.current.secondsLeft).toBe(3)
    expect(result.current.running).toBe(true)

    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current.secondsLeft).toBe(0)
    expect(result.current.running).toBe(false)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('skip하면 즉시 정지', () => {
    const { result } = renderHook(() => useRestTimer(() => {}))
    act(() => result.current.start(10))
    act(() => result.current.skip())
    expect(result.current.running).toBe(false)
  })

  it('addTime은 남은 시간을 늘린다', () => {
    const { result } = renderHook(() => useRestTimer(() => {}))
    act(() => result.current.start(5))
    act(() => result.current.addTime(30))
    expect(result.current.secondsLeft).toBe(35)
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/hooks/useRestTimer.test.ts`
Expected: FAIL — 모듈 없음.

- [ ] **Step 3: 최소 구현**

Create `src/hooks/useRestTimer.ts`:

```ts
import { useCallback, useEffect, useRef, useState } from 'react'

export interface RestTimer {
  secondsLeft: number
  running: boolean
  start: (seconds: number) => void
  skip: () => void
  addTime: (seconds: number) => void
}

export function useRestTimer(onComplete: () => void): RestTimer {
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [running, setRunning] = useState(false)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  const clear = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const start = useCallback((seconds: number) => {
    clear()
    setSecondsLeft(seconds)
    setRunning(true)
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clear()
          setRunning(false)
          onCompleteRef.current()
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [clear])

  const skip = useCallback(() => {
    clear()
    setRunning(false)
    setSecondsLeft(0)
  }, [clear])

  const addTime = useCallback((seconds: number) => {
    setSecondsLeft((prev) => prev + seconds)
  }, [])

  useEffect(() => clear, [clear])

  return { secondsLeft, running, start, skip, addTime }
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/hooks/useRestTimer.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useRestTimer.ts src/hooks/useRestTimer.test.ts
git commit -m "feat: useRestTimer countdown hook"
```

---

## Task 8: 앱 셸 + 라우팅 + 스타일

**Files:**
- Modify: `src/main.tsx`
- Create: `src/App.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: main.tsx 교체**

Replace `src/main.tsx` 전체:

```tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { ensureSettings } from './repo'
import './index.css'

void ensureSettings()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
)
```

- [ ] **Step 2: App.tsx 생성(라우트 스텁)**

Create `src/App.tsx`:

```tsx
import { Routes, Route } from 'react-router-dom'
import Home from './screens/Home'
import RoutineEdit from './screens/RoutineEdit'
import Session from './screens/Session'
import History from './screens/History'
import Settings from './screens/Settings'

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/routine/new" element={<RoutineEdit />} />
        <Route path="/routine/:id" element={<RoutineEdit />} />
        <Route path="/session/:routineId" element={<Session />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </div>
  )
}
```

- [ ] **Step 3: 기본 스타일**

Replace `src/index.css` 전체:

```css
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, sans-serif;
  background: #111827;
  color: #f3f4f6;
}
.app { max-width: 560px; margin: 0 auto; padding: 16px; }
h1 { font-size: 1.4rem; }
button {
  font: inherit; padding: 10px 14px; border-radius: 10px; border: 1px solid #374151;
  background: #1f2937; color: #f3f4f6; cursor: pointer;
}
button.primary { background: #2563eb; border-color: #2563eb; }
button:disabled { opacity: 0.5; }
input, select {
  font: inherit; padding: 8px; border-radius: 8px; border: 1px solid #374151;
  background: #0b1220; color: #f3f4f6; width: 100%;
}
.card { background: #1f2937; border-radius: 12px; padding: 14px; margin-bottom: 12px; }
.row { display: flex; gap: 8px; align-items: center; }
.row > * { flex: 1; }
.muted { color: #9ca3af; font-size: 0.85rem; }
.set-row { display: grid; grid-template-columns: 24px 1fr 1fr auto; gap: 8px; align-items: center; margin: 6px 0; }
.spacer { height: 12px; }
a { color: #93c5fd; }
```

- [ ] **Step 4: 빈 화면 스텁 생성(컴파일용)**

다음 5개 파일을 임시 스텁으로 생성(다음 태스크에서 채움):

Create `src/screens/Home.tsx`, `src/screens/RoutineEdit.tsx`, `src/screens/Session.tsx`, `src/screens/History.tsx`, `src/screens/Settings.tsx` — 각각:

```tsx
export default function Placeholder() {
  return <div>준비 중</div>
}
```

(파일명에 맞춰 함수명을 Home/RoutineEdit/Session/History/Settings로 바꿔도 되고 그대로 둬도 됨.)

- [ ] **Step 5: 빌드 확인**

Run: `npm run build`
Expected: 빌드 성공.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: app shell, hash routing, base styles, screen stubs"
```

---

## Task 9: 홈 / 루틴 목록

**Files:**
- Modify: `src/screens/Home.tsx`

- [ ] **Step 1: 구현**

Replace `src/screens/Home.tsx` 전체:

```tsx
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, deleteRoutine } from '../repo'

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
  const navigate = useNavigate()

  return (
    <div>
      <h1>헬스 루틴</h1>
      <div className="row">
        <Link to="/routine/new"><button className="primary">+ 루틴 만들기</button></Link>
        <Link to="/history"><button>기록</button></Link>
        <Link to="/settings"><button>설정</button></Link>
      </div>
      <div className="spacer" />
      {routines.length === 0 && <p className="muted">아직 루틴이 없어요. 루틴을 만들어 보세요.</p>}
      {routines.map((r) => (
        <div className="card" key={r.id}>
          <div className="row">
            <strong>{r.name}</strong>
            <span className="muted">{r.exercises.length}개 운동</span>
          </div>
          <div className="spacer" />
          <div className="row">
            <button className="primary" onClick={() => navigate(`/session/${r.id}`)}>시작</button>
            <button onClick={() => navigate(`/routine/${r.id}`)}>편집</button>
            <button onClick={() => { if (confirm('이 루틴을 삭제할까요?')) void deleteRoutine(r.id!) }}>삭제</button>
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: 빌드 확인**

Run: `npm run build`
Expected: 성공.

- [ ] **Step 3: Commit**

```bash
git add src/screens/Home.tsx
git commit -m "feat: home routine list screen"
```

---

## Task 10: 루틴 편집

**Files:**
- Modify: `src/screens/RoutineEdit.tsx`

- [ ] **Step 1: 구현**

Replace `src/screens/RoutineEdit.tsx` 전체:

```tsx
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, RoutineExercise } from '../types'
import {
  getRoutine, saveRoutine, listExercises, addExercise, listRoutines, getSettings,
} from '../repo'

const emptyRoutine = (): Routine => ({ name: '', order: 0, exercises: [] })

export default function RoutineEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [routine, setRoutine] = useState<Routine>(emptyRoutine())
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [defaultRest, setDefaultRest] = useState(90)

  useEffect(() => {
    void (async () => {
      setExercises(await listExercises())
      setDefaultRest((await getSettings()).defaultRestSeconds)
      if (id) {
        const r = await getRoutine(Number(id))
        if (r) setRoutine(r)
      }
    })()
  }, [id])

  function update(patch: Partial<Routine>) {
    setRoutine((r) => ({ ...r, ...patch }))
  }

  function updateExercise(idx: number, patch: Partial<RoutineExercise>) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      list[idx] = { ...list[idx], ...patch }
      return { ...r, exercises: list }
    })
  }

  function move(idx: number, dir: -1 | 1) {
    setRoutine((r) => {
      const list = r.exercises.slice()
      const j = idx + dir
      if (j < 0 || j >= list.length) return r
      ;[list[idx], list[j]] = [list[j], list[idx]]
      return { ...r, exercises: list }
    })
  }

  function removeExercise(idx: number) {
    setRoutine((r) => ({ ...r, exercises: r.exercises.filter((_, i) => i !== idx) }))
  }

  function addExerciseRow(exerciseId: number) {
    setRoutine((r) => ({
      ...r,
      exercises: [...r.exercises, { exerciseId, targetWeight: 0, targetReps: 10, targetSets: 3, restSeconds: defaultRest }],
    }))
  }

  async function createExercise() {
    const name = prompt('운동 이름?')
    if (!name) return
    const isBody = confirm('맨몸 운동인가요? (확인=맨몸, 취소=무게)')
    const isLower = !isBody && confirm('하체 운동인가요? (확인=하체, 취소=상체)')
    const newId = await addExercise({
      name, kind: isBody ? 'bodyweight' : 'weighted',
      bodyPart: isLower ? 'lower' : 'upper', incrementKg: isBody ? 0 : isLower ? 5 : 2.5,
    })
    setExercises(await listExercises())
    addExerciseRow(newId)
  }

  async function save() {
    if (!routine.name.trim()) { alert('루틴 이름을 입력하세요'); return }
    let order = routine.order
    if (!id) order = (await listRoutines()).length
    await saveRoutine({ ...routine, order })
    navigate('/')
  }

  const exById = (eid: number) => exercises.find((e) => e.id === eid)

  return (
    <div>
      <h1>{id ? '루틴 편집' : '루틴 만들기'}</h1>
      <input placeholder="루틴 이름 (예: 상체)" value={routine.name}
        onChange={(e) => update({ name: e.target.value })} />
      <div className="spacer" />

      {routine.exercises.map((re, idx) => {
        const ex = exById(re.exerciseId)
        return (
          <div className="card" key={idx}>
            <div className="row">
              <strong>{ex?.name ?? '(삭제된 운동)'}</strong>
              <span className="muted">{ex?.kind === 'bodyweight' ? '맨몸' : '무게'}</span>
            </div>
            <div className="row">
              {ex?.kind !== 'bodyweight' && (
                <label>무게(kg)<input type="number" value={re.targetWeight}
                  onChange={(e) => updateExercise(idx, { targetWeight: Number(e.target.value) })} /></label>
              )}
              <label>횟수<input type="number" value={re.targetReps}
                onChange={(e) => updateExercise(idx, { targetReps: Number(e.target.value) })} /></label>
              <label>세트<input type="number" value={re.targetSets}
                onChange={(e) => updateExercise(idx, { targetSets: Number(e.target.value) })} /></label>
              <label>휴식(초)<input type="number" value={re.restSeconds}
                onChange={(e) => updateExercise(idx, { restSeconds: Number(e.target.value) })} /></label>
            </div>
            <div className="row">
              <button onClick={() => move(idx, -1)}>↑</button>
              <button onClick={() => move(idx, 1)}>↓</button>
              <button onClick={() => removeExercise(idx)}>삭제</button>
            </div>
          </div>
        )
      })}

      <div className="card">
        <div className="muted">운동 추가</div>
        <div className="row">
          <select defaultValue="" onChange={(e) => { if (e.target.value) addExerciseRow(Number(e.target.value)) }}>
            <option value="">기존 운동 선택…</option>
            {exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <button onClick={() => void createExercise()}>+ 새 운동</button>
        </div>
      </div>

      <div className="row">
        <button className="primary" onClick={() => void save()}>저장</button>
        <button onClick={() => navigate('/')}>취소</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: 빌드 확인**

Run: `npm run build`
Expected: 성공.

- [ ] **Step 3: Commit**

```bash
git add src/screens/RoutineEdit.tsx
git commit -m "feat: routine edit screen"
```

---

## Task 11: 운동 중(세션) 화면

**Files:**
- Modify: `src/screens/Session.tsx`

- [ ] **Step 1: 구현**

Replace `src/screens/Session.tsx` 전체:

```tsx
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine, SessionEntry, SetRecord } from '../types'
import { getRoutine, listExercises, getLatestSession, addSession } from '../repo'
import { suggestNextTargets, type Suggestion } from '../logic/suggest'
import { finalizeSets } from '../logic/finalize'
import { useRestTimer } from '../hooks/useRestTimer'
import { unlockAudio, playBeep, vibrate } from '../lib/sound'

type Phase = 'loading' | 'start' | 'active'

interface WorkEntry {
  exerciseId: number
  targetWeight: number
  targetReps: number
  targetSets: number
  restSeconds: number
  sets: (SetRecord | null)[]
}

export default function Session() {
  const { routineId } = useParams()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>('loading')
  const [routine, setRoutine] = useState<Routine | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [targets, setTargets] = useState<number[]>([]) // 운동별 확정 무게(시작 화면 편집)
  const [work, setWork] = useState<WorkEntry[]>([])

  const timer = useRestTimer(() => { playBeep(); vibrate() })

  const exById = useMemo(() => {
    const m: Record<number, Exercise> = {}
    exercises.forEach((e) => { if (e.id != null) m[e.id] = e })
    return m
  }, [exercises])

  useEffect(() => {
    void (async () => {
      const r = await getRoutine(Number(routineId))
      const exs = await listExercises()
      if (!r) { navigate('/'); return }
      const last = await getLatestSession(r.id!)
      const byId: Record<number, Exercise> = {}
      exs.forEach((e) => { if (e.id != null) byId[e.id] = e })
      const sugg = suggestNextTargets(r, last ?? null, byId)
      setRoutine(r); setExercises(exs); setSuggestions(sugg)
      setTargets(sugg.map((s) => s.suggestedWeight))
      setPhase('start')
    })()
  }, [routineId, navigate])

  function startWorkout() {
    if (!routine) return
    unlockAudio()
    setWork(routine.exercises.map((re, i) => ({
      exerciseId: re.exerciseId,
      targetWeight: targets[i],
      targetReps: re.targetReps,
      targetSets: re.targetSets,
      restSeconds: re.restSeconds,
      sets: Array(re.targetSets).fill(null),
    })))
    setPhase('active')
  }

  function setSet(ei: number, si: number, rec: SetRecord | null, startRest: boolean) {
    setWork((w) => {
      const next = w.slice()
      const sets = next[ei].sets.slice()
      sets[si] = rec
      next[ei] = { ...next[ei], sets }
      return next
    })
    if (startRest && rec) timer.start(work[ei].restSeconds)
  }

  function checkDone(ei: number, si: number) {
    const e = work[ei]
    setSet(ei, si, { status: 'done', weight: e.targetWeight, reps: e.targetReps }, true)
  }

  function modify(ei: number, si: number, weight: number, reps: number) {
    setSet(ei, si, { status: 'modified', weight, reps }, true)
  }

  function skipFromHere(ei: number, si: number) {
    setWork((w) => {
      const next = w.slice()
      const sets = next[ei].sets.slice()
      for (let k = si; k < sets.length; k++) {
        if (!sets[k]) sets[k] = { status: 'skipped', weight: 0, reps: 0 }
      }
      next[ei] = { ...next[ei], sets }
      return next
    })
  }

  async function finish() {
    if (!routine) return
    const entries: SessionEntry[] = work.map((e) => ({
      exerciseId: e.exerciseId,
      targetWeight: e.targetWeight,
      targetReps: e.targetReps,
      targetSets: e.targetSets,
      sets: finalizeSets(e.sets),
    }))
    await addSession({
      routineId: routine.id!,
      date: new Date().toISOString(),
      entries,
      note: '',
    })
    navigate('/')
  }

  if (phase === 'loading' || !routine) return <div>불러오는 중…</div>

  if (phase === 'start') {
    return (
      <div>
        <h1>{routine.name} 시작</h1>
        {routine.exercises.map((re, i) => {
          const ex = exById[re.exerciseId]
          const s = suggestions[i]
          const weighted = ex?.kind !== 'bodyweight'
          return (
            <div className="card" key={i}>
              <strong>{ex?.name ?? '(운동)'}</strong>
              {s.lastSets && (
                <div className="muted">지난번: {s.lastSets.map((x) => x.reps).join('/')}회</div>
              )}
              <div className="row">
                {weighted ? (
                  <label>무게(kg){s.raised && <span className="muted"> · 올림 제안</span>}
                    <input type="number" value={targets[i]}
                      onChange={(e) => setTargets((t) => t.map((v, k) => (k === i ? Number(e.target.value) : v)))} />
                  </label>
                ) : <span className="muted">맨몸 · 횟수만</span>}
                <span className="muted">{re.targetReps}회 × {re.targetSets}세트</span>
              </div>
            </div>
          )
        })}
        <div className="row">
          <button className="primary" onClick={startWorkout}>운동 시작</button>
          <button onClick={() => navigate('/')}>취소</button>
        </div>
      </div>
    )
  }

  // active
  return (
    <div>
      <h1>{routine.name}</h1>
      {timer.running && (
        <div className="card">
          <div className="row">
            <strong>휴식 {timer.secondsLeft}s</strong>
            <button onClick={timer.skip}>스킵</button>
            <button onClick={() => timer.addTime(30)}>+30s</button>
          </div>
        </div>
      )}
      {work.map((e, ei) => {
        const ex = exById[e.exerciseId]
        const weighted = ex?.kind !== 'bodyweight'
        return (
          <div className="card" key={ei}>
            <div className="row">
              <strong>{ex?.name ?? '(운동)'}</strong>
              <span className="muted">{weighted ? `${e.targetWeight}kg ` : ''}{e.targetReps}×{e.targetSets}</span>
            </div>
            {e.sets.map((set, si) => (
              <SetRow key={si} index={si} set={set} weighted={weighted}
                targetWeight={e.targetWeight} targetReps={e.targetReps}
                onDone={() => checkDone(ei, si)}
                onModify={(w, r) => modify(ei, si, w, r)}
                onSkip={() => skipFromHere(ei, si)} />
            ))}
          </div>
        )
      })}
      <div className="row">
        <button className="primary" onClick={() => void finish()}>운동 종료</button>
      </div>
    </div>
  )
}

function SetRow(props: {
  index: number
  set: SetRecord | null
  weighted: boolean
  targetWeight: number
  targetReps: number
  onDone: () => void
  onModify: (weight: number, reps: number) => void
  onSkip: () => void
}) {
  const { index, set, weighted, targetWeight, targetReps, onDone, onModify, onSkip } = props
  const [open, setOpen] = useState(false)
  const [w, setW] = useState(targetWeight)
  const [r, setR] = useState(targetReps)

  if (set) {
    const label = set.status === 'done' ? `✓ ${weighted ? set.weight + 'kg ' : ''}${set.reps}회`
      : set.status === 'modified' ? `✎ ${weighted ? set.weight + 'kg ' : ''}${set.reps}회`
      : '— 스킵'
    return <div className="set-row"><span>{index + 1}</span><span className="muted" style={{ gridColumn: 'span 3' }}>{label}</span></div>
  }

  if (open) {
    return (
      <div className="set-row" style={{ gridTemplateColumns: '24px 1fr 1fr auto' }}>
        <span>{index + 1}</span>
        {weighted
          ? <input type="number" value={w} onChange={(e) => setW(Number(e.target.value))} />
          : <span className="muted">맨몸</span>}
        <input type="number" value={r} onChange={(e) => setR(Number(e.target.value))} />
        <button onClick={() => onModify(weighted ? w : 0, r)}>기록</button>
      </div>
    )
  }

  return (
    <div className="set-row">
      <input type="checkbox" onChange={onDone} />
      <span className="muted">목표대로</span>
      <button onClick={() => setOpen(true)}>수정</button>
      <button onClick={onSkip}>스킵</button>
    </div>
  )
}
```

- [ ] **Step 2: 빌드 확인**

Run: `npm run build`
Expected: 성공.

- [ ] **Step 3: Commit**

```bash
git add src/screens/Session.tsx
git commit -m "feat: workout session screen with set tracking + rest timer"
```

---

## Task 12: 기록 화면

**Files:**
- Modify: `src/screens/History.tsx`

- [ ] **Step 1: 구현**

Replace `src/screens/History.tsx` 전체:

```tsx
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Exercise, Routine } from '../types'

export default function History() {
  const sessions = useLiveQuery(() => db.sessions.reverse().sortBy('date'), [], [])
  const routines = useLiveQuery(() => db.routines.toArray(), [], []) as Routine[]
  const exercises = useLiveQuery(() => db.exercises.toArray(), [], []) as Exercise[]

  const routineName = (id: number) => routines.find((r) => r.id === id)?.name ?? '(루틴)'
  const exName = (id: number) => exercises.find((e) => e.id === id)?.name ?? '(운동)'

  return (
    <div>
      <div className="row"><h1>기록</h1><Link to="/"><button>홈</button></Link></div>
      {sessions.length === 0 && <p className="muted">아직 기록이 없어요.</p>}
      {sessions.map((s) => (
        <div className="card" key={s.id}>
          <div className="row">
            <strong>{routineName(s.routineId)}</strong>
            <span className="muted">{new Date(s.date).toLocaleString()}</span>
          </div>
          {s.entries.map((e, i) => (
            <div className="muted" key={i}>
              {exName(e.exerciseId)}: {e.sets.map((x) =>
                x.status === 'skipped' ? '—' : `${x.reps}`).join('/')}회
              {e.targetWeight > 0 ? ` @${e.targetWeight}kg` : ''}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: 빌드 확인**

Run: `npm run build`
Expected: 성공.

- [ ] **Step 3: Commit**

```bash
git add src/screens/History.tsx
git commit -m "feat: history screen"
```

---

## Task 13: 설정 / 백업 화면

**Files:**
- Modify: `src/screens/Settings.tsx`

- [ ] **Step 1: 구현**

Replace `src/screens/Settings.tsx` 전체:

```tsx
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Settings as SettingsT } from '../types'
import { getSettings, saveSettings, exportAllJson, importJson } from '../repo'
import { DEFAULT_SETTINGS } from '../types'

export default function Settings() {
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })

  useEffect(() => { void getSettings().then(setS) }, [])

  async function save() {
    await saveSettings(s)
    alert('저장됨')
  }

  async function doExport() {
    const json = await exportAllJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `health-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function doImport(file: File) {
    if (!confirm('현재 데이터를 모두 지우고 백업으로 교체합니다. 계속할까요?')) return
    try {
      await importJson(await file.text())
      alert('불러오기 완료')
    } catch (err) {
      alert('불러오기 실패: ' + (err as Error).message)
    }
  }

  return (
    <div>
      <div className="row"><h1>설정</h1><Link to="/"><button>홈</button></Link></div>

      <div className="card">
        <div className="muted">기본값</div>
        <label>상체 증가폭(kg)<input type="number" value={s.defaultIncrementUpper}
          onChange={(e) => setS({ ...s, defaultIncrementUpper: Number(e.target.value) })} /></label>
        <label>하체 증가폭(kg)<input type="number" value={s.defaultIncrementLower}
          onChange={(e) => setS({ ...s, defaultIncrementLower: Number(e.target.value) })} /></label>
        <label>기본 휴식(초)<input type="number" value={s.defaultRestSeconds}
          onChange={(e) => setS({ ...s, defaultRestSeconds: Number(e.target.value) })} /></label>
        <div className="spacer" />
        <button className="primary" onClick={() => void save()}>설정 저장</button>
      </div>

      <div className="card">
        <div className="muted">백업</div>
        <div className="row">
          <button onClick={() => void doExport()}>내보내기(JSON)</button>
          <label className="muted">불러오기
            <input type="file" accept="application/json"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f) }} />
          </label>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: 전체 테스트 + 빌드 확인**

Run: `npm run test`
Expected: 모든 단위 테스트 PASS (finalize/suggest/backup/repo/useRestTimer).

Run: `npm run build`
Expected: 성공.

- [ ] **Step 3: Commit**

```bash
git add src/screens/Settings.tsx
git commit -m "feat: settings and backup screen"
```

---

## Task 14: PWA 최종 검증 + 수동 스모크 테스트

**Files:** 없음(설정은 Task 0에서 완료)

- [ ] **Step 1: 프로덕션 빌드 미리보기**

Run: `npm run build && npm run preview`
Expected: `http://localhost:4173`에서 앱 기동.

- [ ] **Step 2: 수동 스모크 시나리오(브라우저)**

다음을 순서대로 확인:
1. 루틴 만들기 → "상체" + 무게형 운동(벤치 60/12/4) + 맨몸 운동(풀업 0/10/3) 저장
2. 홈에서 "상체" [시작] → 시작 화면에 제안 무게 프리필 표시(첫 수행이라 60)
3. [운동 시작] → 벤치 4세트: 1·2세트 ✓체크(휴식 타이머 동작 확인), 3세트 [수정]으로 50kg 8회, 4세트 [스킵]
4. 풀업은 횟수만 입력되는지 확인(무게 입력 없음)
5. [운동 종료] → 홈
6. 다시 "상체" [시작] → 벤치는 modified/skip이 있었으니 무게 제안이 안 오르고 60 유지되는지 확인
7. (검증용) 모든 세트를 ✓로 한 세션을 1회 더 만든 뒤 시작하면 62.5 제안이 뜨는지 확인
8. 설정 → 내보내기 → 파일 다운로드 확인 → 불러오기로 복원 확인
9. (선택) 브라우저 설치(PWA) 프롬프트 / 오프라인 동작 확인

- [ ] **Step 3: 최종 커밋(필요 시)**

수동 확인 중 수정이 있었다면 커밋. 없으면 스킵.

```bash
git add -A
git commit -m "chore: PWA smoke test pass" || echo "변경 없음"
```

---

## Self-Review 결과

- **스펙 커버리지**: 세트 3상태(Task 11), 과부하 제안(Task 3·11), 맨몸 제외(Task 3·11), 휴식 타이머+소리/진동(Task 6·7·11), 백업 교체+검증(Task 4·5·13), PWA(Task 0·14), 데이터모델(Task 1) — 모든 명세 항목에 대응 태스크 존재.
- **타입 일관성**: `SetRecord.status`, `Suggestion`, `repo` 함수명(`exportAll`/`importAll`/`exportAllJson`/`importJson`), `useRestTimer` API가 사용처와 일치.
- **플레이스홀더**: 없음(모든 스텝에 실제 코드/명령 포함).
