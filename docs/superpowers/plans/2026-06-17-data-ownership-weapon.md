# 데이터 이동 간편화 (데이터 소유 무기 v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동 기록을 폰 바꿔도 손실 0으로 간편하게 옮기고, 저장소가 함부로 안 비워지게 한다 — 광고/넛지 없이 조용히.

**Architecture:** 이미 있는 백업 엔진(`backup.ts`, `repo.exportAllJson/importJson`)을 재사용한다. (1) 부팅 시 `navigator.storage.persist()`를 조용히 호출해 축출을 줄이고, (2) 설정 백업 UI에 클립보드 복사 내보내기와 붙여넣기 가져오기를 더해 아이폰에서 옮기기를 쉽게 하고, (3) 마지막 백업 시각을 localStorage에 기록해 백업 화면 안에서만 작게 보여준다.

**Tech Stack:** React 19 + TypeScript + Vite, Dexie(IndexedDB), Vitest + @testing-library/react(jsdom), react-router HashRouter.

## Global Constraints

- **티내지 않기**: 마케팅 카피·홈 노출·백업 넛지·설치 안내 금지. 백업 상태는 설정의 백업 섹션 안에서만 표시.
- 문구는 해요체, 전문용어 없이, 실제 동작과 정확히 일치(과장 금지).
- 백업 JSON 포맷(`BackupData`, `serializeBackup`/`parseBackup`) **불변** — 기존 백업 파일과 호환.
- 신규 IndexedDB 스키마 변경 없음. 추가 상태는 `localStorage['health:lastBackupAt']`(ISO 문자열) 하나뿐이며 백업 JSON에는 포함하지 않는다.
- localStorage/clipboard/storage API 접근은 모두 try/catch로 감싸 실패 시 조용히 무시(앱이 죽지 않게).

---

### Task 1: 조용한 영속 저장 요청

**Files:**
- Create: `src/lib/persist.ts`
- Create: `src/lib/persist.test.ts`
- Modify: `src/main.tsx`

**Interfaces:**
- Produces: `requestPersistentStorage(): Promise<void>` — best-effort, 절대 throw 안 함.

- [ ] **Step 1: 실패 테스트 작성**

`src/lib/persist.test.ts`:
```ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import { requestPersistentStorage } from './persist'

afterEach(() => { vi.unstubAllGlobals() })

describe('requestPersistentStorage', () => {
  it('storage API가 없어도 throw하지 않는다', async () => {
    vi.stubGlobal('navigator', {})
    await expect(requestPersistentStorage()).resolves.toBeUndefined()
  })

  it('이미 영속(persisted=true)이면 persist를 부르지 않는다', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persisted: vi.fn().mockResolvedValue(true), persist } })
    await requestPersistentStorage()
    expect(persist).not.toHaveBeenCalled()
  })

  it('아직 영속이 아니면 persist를 부른다', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persisted: vi.fn().mockResolvedValue(false), persist } })
    await requestPersistentStorage()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('persist가 throw해도 조용히 넘어간다', async () => {
    vi.stubGlobal('navigator', {
      storage: { persisted: vi.fn().mockResolvedValue(false), persist: vi.fn().mockRejectedValue(new Error('x')) },
    })
    await expect(requestPersistentStorage()).resolves.toBeUndefined()
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/lib/persist.test.ts`
Expected: FAIL — `requestPersistentStorage`를 `./persist`에서 못 찾음.

- [ ] **Step 3: 최소 구현**

`src/lib/persist.ts`:
```ts
/** 저장소가 함부로 비워지지 않게 영속 저장을 요청한다(best-effort, 조용히). */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (!navigator.storage?.persist) return
    if (await navigator.storage.persisted()) return
    await navigator.storage.persist()
  } catch {
    /* 미지원/실패는 조용히 무시 */
  }
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/lib/persist.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: 부팅 시 호출 연결**

`src/main.tsx`를 수정 — import 추가 + 호출:
```ts
import { ensureSettings, ensureDefaultExercises } from './repo'
import { requestPersistentStorage } from './lib/persist'
import './index.css'

void ensureSettings()
void ensureDefaultExercises()
void requestPersistentStorage()
```

- [ ] **Step 6: 타입체크 + 커밋**

Run: `npx tsc --noEmit`
Expected: 출력 없음(통과)

```bash
git add src/lib/persist.ts src/lib/persist.test.ts src/main.tsx
git commit -m "feat: 부팅 시 영속 저장 요청(조용히, best-effort)"
```

---

### Task 2: 백업 상태 헬퍼

**Files:**
- Create: `src/lib/backupStatus.ts`
- Create: `src/lib/backupStatus.test.ts`

**Interfaces:**
- Produces:
  - `markBackedUp(now?: Date): void` — 마지막 백업 시각을 localStorage에 기록.
  - `getLastBackupAt(): string | null` — ISO 문자열 또는 null.
  - `backupAgeLabel(lastIso: string | null, now?: Date): string` — `'아직 안 함' | '오늘' | 'N일 전'`.

- [ ] **Step 1: 실패 테스트 작성**

`src/lib/backupStatus.test.ts`:
```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { markBackedUp, getLastBackupAt, backupAgeLabel } from './backupStatus'

beforeEach(() => localStorage.clear())

describe('backupStatus', () => {
  it('기록 전에는 null, 라벨은 "아직 안 함"', () => {
    expect(getLastBackupAt()).toBeNull()
    expect(backupAgeLabel(null)).toBe('아직 안 함')
  })

  it('markBackedUp 후 ISO가 저장된다', () => {
    const now = new Date('2026-06-17T09:00:00.000Z')
    markBackedUp(now)
    expect(getLastBackupAt()).toBe(now.toISOString())
  })

  it('같은 날이면 "오늘"', () => {
    const last = new Date('2026-06-17T01:00:00.000Z').toISOString()
    expect(backupAgeLabel(last, new Date('2026-06-17T23:00:00.000Z'))).toBe('오늘')
  })

  it('3일 지나면 "3일 전"', () => {
    const last = new Date('2026-06-14T09:00:00.000Z').toISOString()
    expect(backupAgeLabel(last, new Date('2026-06-17T09:00:00.000Z'))).toBe('3일 전')
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/lib/backupStatus.test.ts`
Expected: FAIL — 모듈/함수 없음.

- [ ] **Step 3: 최소 구현**

`src/lib/backupStatus.ts`:
```ts
const KEY = 'health:lastBackupAt'

/** 마지막 백업 시각을 기기에 기록한다(백업 JSON에는 포함하지 않음). */
export function markBackedUp(now: Date = new Date()): void {
  try { localStorage.setItem(KEY, now.toISOString()) } catch { /* 무시 */ }
}

export function getLastBackupAt(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}

/** 백업 섹션에 작게 표시할 라벨. */
export function backupAgeLabel(lastIso: string | null, now: Date = new Date()): string {
  if (!lastIso) return '아직 안 함'
  const days = Math.floor((now.getTime() - new Date(lastIso).getTime()) / 86_400_000)
  return days <= 0 ? '오늘' : `${days}일 전`
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx vitest run src/lib/backupStatus.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: 커밋**

```bash
git add src/lib/backupStatus.ts src/lib/backupStatus.test.ts
git commit -m "feat: 마지막 백업 시각 기록·표시 헬퍼"
```

---

### Task 3: 설정 — 복사하기 내보내기 + 마지막 백업 표시

**Files:**
- Modify: `src/screens/Settings.tsx` (백업 섹션 = 위 Read 기준 196-206행, `doExport` = 50-59행)
- Create: `src/screens/Settings.test.tsx`

**Interfaces:**
- Consumes: `exportAllJson()` (기존, repo), `markBackedUp`/`getLastBackupAt`/`backupAgeLabel` (Task 2).
- Produces: 설정 백업 섹션에 "복사하기" 버튼과 "마지막 백업: …" 표시.

- [ ] **Step 1: 실패 테스트 작성**

`src/screens/Settings.test.tsx`:
```tsx
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises } from '../repo'
import Settings from './Settings'

beforeEach(async () => {
  cleanup()
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes><Route path="/settings" element={<Settings />} /></Routes>
    </MemoryRouter>,
  )
}

describe('Settings 데이터 옮기기 - 복사하기', () => {
  it('복사하기를 누르면 클립보드에 백업 JSON이 쓰이고 마지막 백업 표시가 갱신된다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    vi.spyOn(window, 'alert').mockImplementation(() => {})

    renderSettings()
    expect(await screen.findByText(/마지막 백업: 아직 안 함/)).toBeInTheDocument()

    fireEvent.click(screen.getByText('복사하기'))

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const json = writeText.mock.calls[0][0] as string
    expect(JSON.parse(json)).toHaveProperty('routines')
    await waitFor(() => expect(screen.getByText(/마지막 백업: 오늘/)).toBeInTheDocument())
    vi.unstubAllGlobals()
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/screens/Settings.test.tsx`
Expected: FAIL — "복사하기" 버튼/"마지막 백업" 텍스트 없음.

- [ ] **Step 3: import 추가**

`src/screens/Settings.tsx` 상단 import에 추가:
```tsx
import { markBackedUp, getLastBackupAt, backupAgeLabel } from '../lib/backupStatus'
```

- [ ] **Step 4: lastBackup 상태 + 복사 핸들러 추가**

`Settings()` 컴포넌트 본문(다른 useState 근처)에 상태 추가:
```tsx
const [lastBackup, setLastBackup] = useState<string | null>(getLastBackupAt())
```

기존 `doExport`(파일 내보내기) 끝부분에 백업 기록 추가 — `URL.revokeObjectURL(url)` 다음 줄:
```tsx
    markBackedUp()
    setLastBackup(getLastBackupAt())
```

`doExport` 아래에 복사 핸들러 신규 추가:
```tsx
  async function doCopyExport() {
    const json = await exportAllJson()
    try {
      await navigator.clipboard.writeText(json)
      markBackedUp()
      setLastBackup(getLastBackupAt())
      alert('기록을 복사했어요. 새 폰 앱의 "붙여넣기"에 넣으면 그대로 옮겨져요.')
    } catch {
      alert('복사를 못 했어요. 아래 "파일로 내보내기"를 써 주세요.')
    }
  }
```

- [ ] **Step 5: 백업 섹션 UI 교체**

백업 섹션(현재 196-206행) 전체를 아래로 교체:
```tsx
      <div className="card">
        <h2>데이터 옮기기 · 백업</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>
          기록은 이 폰에 저장돼요. 폰을 바꿀 땐 내보내서 새 폰에서 가져오면 그대로 옮겨져요.
        </p>
        <button className="primary block" onClick={() => void doCopyExport()}>복사하기</button>
        <div className="spacer" />
        <button className="block" onClick={() => void doExport()}>파일로 내보내기 (JSON)</button>
        <p className="small-muted" style={{ marginTop: 8 }}>마지막 백업: {backupAgeLabel(lastBackup)}</p>
        <div className="spacer" />
        <label className="block" style={{ display: 'block' }}>
          <span className="small-muted">가져오기 (전체 교체) — 파일</span>
          <input type="file" accept="application/json" style={{ marginTop: 6 }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImportBackup(f) }} />
        </label>
      </div>
```

- [ ] **Step 6: 테스트 통과 확인**

Run: `npx vitest run src/screens/Settings.test.tsx`
Expected: PASS (1 test)

- [ ] **Step 7: 타입체크 + 커밋**

Run: `npx tsc --noEmit`
Expected: 출력 없음

```bash
git add src/screens/Settings.tsx src/screens/Settings.test.tsx
git commit -m "feat: 설정에 기록 복사하기 내보내기 + 마지막 백업 표시"
```

---

### Task 4: 설정 — 붙여넣기로 가져오기

**Files:**
- Modify: `src/screens/Settings.tsx`
- Modify: `src/screens/Settings.test.tsx`

**Interfaces:**
- Consumes: `importJson()` (기존, repo), `endDemo()` (기존, lib/demo).
- Produces: 백업 섹션에 붙여넣기 textarea + "붙여넣기로 가져오기" 버튼(전체 교체, 확인 다이얼로그).

- [ ] **Step 1: 실패 테스트 추가**

`src/screens/Settings.test.tsx`의 describe 안에 테스트 추가:
```tsx
  it('백업 JSON을 붙여넣고 가져오면 전체 교체된다', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    const backup = JSON.stringify({
      version: 1, exercises: [], routines: [],
      sessions: [{ routineId: 0, date: '2026-06-01T00:00:00.000Z', entries: [], note: '옮김' }],
      settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }],
    })

    renderSettings()
    const ta = await screen.findByPlaceholderText(/백업 JSON 붙여넣기/)
    fireEvent.change(ta, { target: { value: backup } })
    fireEvent.click(screen.getByText('붙여넣기로 가져오기'))

    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const s = (await db.sessions.toArray())[0]
    expect(s.note).toBe('옮김')
  })
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/screens/Settings.test.tsx`
Expected: FAIL — placeholder/버튼 없음.

- [ ] **Step 3: 붙여넣기 상태 + 핸들러 추가**

`Settings.tsx`에 상태 추가(`lastBackup` 근처):
```tsx
const [backupJson, setBackupJson] = useState('')
```

`doImportBackup` 아래에 핸들러 추가:
```tsx
  async function doImportPaste() {
    const json = backupJson.trim()
    if (!json) { alert('백업 JSON을 붙여넣으세요'); return }
    if (!confirm('현재 데이터를 모두 지우고 백업으로 교체합니다. 계속할까요?')) return
    try {
      await endDemo() // 진행 중 체험 정리(잘못 삭제 방지)
      await importJson(json)
      setBackupJson('')
      alert('불러오기 완료')
    } catch (err) {
      alert('불러오기 실패: ' + (err as Error).message)
    }
  }
```

- [ ] **Step 4: 붙여넣기 UI 추가**

Task 3에서 만든 백업 섹션의 파일 가져오기 `<label>` **앞에** 추가:
```tsx
        <textarea placeholder="② 새 폰에서: 백업 JSON 붙여넣기" value={backupJson}
          onChange={(e) => setBackupJson(e.target.value)}
          style={{ width: '100%', minHeight: 90, marginBottom: 8 }} />
        <button className="block" onClick={() => void doImportPaste()}>붙여넣기로 가져오기</button>
        <div className="spacer" />
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `npx vitest run src/screens/Settings.test.tsx`
Expected: PASS (2 tests)

- [ ] **Step 6: 전체 검증 + 커밋**

Run: `npx vitest run` → 전부 통과
Run: `npx tsc --noEmit` → 출력 없음
Run: `npm run lint` → 에러 없음

```bash
git add src/screens/Settings.tsx src/screens/Settings.test.tsx
git commit -m "feat: 설정에 붙여넣기로 백업 가져오기(기기 이동 간편화)"
```

---

## 최종 확인 (모든 태스크 후)
- 새 폰 시나리오: 복사하기 → (다른 기기) 붙여넣기로 가져오기 → 데이터 동일. (수동/실기기 확인)
- 백업 섹션 외 어디에도 백업 관련 노출/넛지 없음(홈·온보딩 변경 0).
- `npx vitest run` 전체 통과, `tsc`·`lint` 클린, `npm run build` 성공.
