# 데이터 안전망 1단계: 폰 자동저장 + 공통 엔진 + 홈 넛지 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동 종료 시 안드로이드 폰의 공용 Documents/FitMate 폴더에 백업 JSON을 자동 저장하고, 백업이 7일 경과한 사용자에게 홈 넛지를 보여준다.

**Architecture:** 공통 백업 엔진(순수 판단 `backupPolicy` + 오케스트레이터 `backupRun`) 뒤에 목적지 어댑터(`localSnapshot`)를 붙이는 구조. 페이로드는 기존 `exportAll()`/`serializeBackup()`(BackupData v1)을 그대로 재사용하고, 안드로이드 쓰기는 MediaStore 기반 커스텀 Capacitor 플러그인(`LocalBackup`)으로 한다. 2단계(드라이브)는 같은 엔진에 어댑터만 추가한다.

**Tech Stack:** React 18 + TypeScript + Vite, Capacitor 8 (Android), Dexie, vitest.

**스펙:** `docs/superpowers/specs/2026-07-08-data-safety-net-design.md`

## Global Constraints

- 기존 `BackupData` v1 포맷과 `CURRENT_BACKUP_VERSION`(=1)은 절대 변경하지 않는다. 새 백업 포맷 금지 — 폰 저장 파일은 수동 내보내기 파일과 바이트 단위로 같은 형식.
- 백업 시각·플래그는 전부 localStorage(기기 로컬) — **백업 JSON에 절대 포함하지 않는다**.
- 운동 종료 흐름(그릿 연출)을 지연시키지 않는다: 자동 백업은 fire-and-forget, 모든 실패는 조용히 삼킨다.
- 플랫폼 게이트 관례: `Capacitor.getPlatform() === 'android'` 조기 리턴 (`src/lib/restOverlayNative.ts` 패턴). 순수 판단 함수 + 게이트 래퍼로 분리.
- UI 관례: 설정은 `.menurow`/`panelBox`/접이식(dataPanel 상호배타), 확인은 `window.confirm`/`alert`, 문구는 한국어 기존 톤.
- 테스트 러너: `npm test` (vitest run). 기존 테스트 전체 유지 통과.
- 커밋: 작은 단위, repo 관례(`feat(backup): 한국어 요약`).
- minSdk 24이지만 MediaStore RELATIVE_PATH는 API 29(Android 10)+ 전용 → 플러그인은 API<29에서 reject하고 TS 래퍼가 조용히 false 처리(자동저장 미지원 기기).

## 파일 지도

| 파일 | 역할 |
|---|---|
| `src/logic/backupPolicy.ts` (신규) | 순수 판단: 파일명, 보존 목록, 넛지/홈알림 판정. 상수(보관 개수·넛지 일수) |
| `src/lib/backupStatus.ts` (수정) | localStorage 키 확장: 스냅샷/드라이브 시각, 넛지 스누즈, 첫 안내 플래그 |
| `src/lib/exportFile.ts` (신규) | 파일 내보내기 다운로드 로직 추출 (Settings·홈 넛지 공용) |
| `src/lib/localSnapshot.ts` (신규) | LocalBackup 플러그인 TS 래퍼 (안드 게이트 + 보존 정리) |
| `src/lib/backupRun.ts` (신규) | 오케스트레이터: exportAll → 어댑터 실행 |
| `android/.../LocalBackupPlugin.java` (신규) | MediaStore로 Documents/FitMate 쓰기·목록·삭제 |
| `android/.../MainActivity.java` (수정) | 플러그인 등록 1줄 |
| `src/components/BackupNudge.tsx` (신규) | 홈 안내 카드 (첫 스냅샷 안내 / 7일 넛지) |
| `src/screens/Home.tsx` (수정) | BackupNudge 배치 |
| `src/screens/Workout.tsx` (수정) | doFinish에 runAutoBackup 1줄 |
| `src/screens/Settings.tsx` (수정) | doExport 추출 반영 + '자동 저장' 상태 행(안드 전용) |
| `src/components/icons.tsx` (수정) | ShieldIcon 추가 |

---

### Task 1: 0단계 스파이크 — 실기기 Documents 쓰기 검증 (STOP 게이트)

로드맵 확정 사항: 코딩 본격 시작 전 30분 검증. MediaStore 최소 구현 + 임시 버튼으로 실기기에서 확인한다. **이 태스크의 결과에 따라 Task 5의 구현이 확정되거나 계획이 수정된다.**

**Files:**
- Create: `android/app/src/main/java/com/lumomate/fitmate/LocalBackupPlugin.java` (write만, 최소)
- Modify: `android/app/src/main/java/com/lumomate/fitmate/MainActivity.java:10` (등록 1줄)
- Modify: `src/screens/Settings.tsx` (임시 스파이크 버튼 — 검증 후 제거)

**Interfaces:**
- Produces: 실기기 검증 결과 기록(이 문서 하단 체크리스트에 기입). Task 5가 이 플러그인 파일을 완성함.

- [ ] **Step 1: 플러그인 최소 구현 작성**

`android/app/src/main/java/com/lumomate/fitmate/LocalBackupPlugin.java`:

```java
package com.lumomate.fitmate;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

// 운동 기록 백업 JSON을 공용 Documents/FitMate/ 폴더에 쓴다 (MediaStore, API 29+).
@CapacitorPlugin(name = "LocalBackup")
public class LocalBackupPlugin extends Plugin {
    static final String REL_PATH = "Documents/FitMate/";

    @PluginMethod
    public void write(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("unsupported"); return; }
        String fileName = call.getString("fileName");
        String data = call.getString("data");
        if (fileName == null || data == null) { call.reject("fileName and data required"); return; }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            Uri target = findByName(resolver, fileName); // 같은 날 재운동 = 같은 파일명 덮어쓰기
            if (target == null) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, REL_PATH);
                target = resolver.insert(collection, values);
            }
            if (target == null) { call.reject("insert failed"); return; }
            try (OutputStream os = resolver.openOutputStream(target, "wt")) {
                if (os == null) { call.reject("open stream failed"); return; }
                os.write(data.getBytes(StandardCharsets.UTF_8));
            }
            JSObject ret = new JSObject();
            ret.put("uri", target.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("write failed: " + e.getMessage());
        }
    }

    // 우리 앱이 만든 파일 중 이름이 일치하는 것의 Uri (없으면 null)
    static Uri findByName(ContentResolver resolver, String fileName) {
        Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor c = resolver.query(collection, new String[]{ MediaStore.MediaColumns._ID },
                sel, new String[]{ REL_PATH, fileName }, null)) {
            if (c != null && c.moveToFirst()) {
                long id = c.getLong(0);
                return Uri.withAppendedPath(collection, String.valueOf(id));
            }
        }
        return null;
    }
}
```

- [ ] **Step 2: MainActivity에 등록**

`MainActivity.java`의 `registerPlugin(RestOverlayPlugin.class);` 바로 아래에:

```java
registerPlugin(LocalBackupPlugin.class);
```

- [ ] **Step 3: 임시 스파이크 버튼 추가 (검증 후 제거)**

`src/screens/Settings.tsx`의 "완전 새로고침" menurow 아래에 임시로:

```tsx
{/* SPIKE: 검증 후 제거 */}
<button className="menurow" onClick={() => {
  void import('@capacitor/core').then(async ({ registerPlugin }) => {
    const p = registerPlugin<{ write(o: { fileName: string; data: string }): Promise<{ uri: string }> }>('LocalBackup')
    try {
      const r = await p.write({ fileName: `FitMate-스파이크-${Date.now()}.json`, data: '{"spike":true}' })
      alert('성공: ' + r.uri)
    } catch (e) { alert('실패: ' + (e as Error).message) }
  })
}}>
  <span className="mr-label">[SPIKE] Documents 쓰기 테스트</span>
</button>
```

- [ ] **Step 4: 실기기 검증 실행**

Run: `npm run build:native && npx cap run android` (서명 AAB 검증에 쓴 실기기 연결)

체크리스트 (결과를 이 문서 하단에 기입):
1. 스파이크 버튼 탭 → "성공" alert
2. 폰 기본 파일 앱에서 `Documents/FitMate/` 폴더에 파일 존재 확인
3. 같은 파일명으로 한 번 더 write → 파일이 2개가 아니라 1개(덮어쓰기) 확인
4. 앱 삭제 → 파일 앱에서 파일이 **남아 있는지** 확인
5. 앱 재설치 후 write → 성공 확인 (주의: 재설치하면 이전 파일의 소유권을 잃어 목록/덮어쓰기에서 안 보임 — 새 파일이 `(1)` 붙어 생겨도 정상. 이 한계는 수용: 복원은 어차피 사용자가 파일 선택으로 함)

- [ ] **Step 5: STOP 게이트**

- **1~5 전부 통과** → Step 6으로. Task 5에서 이 플러그인을 완성한다.
- **실패** → 여기서 멈추고 사용자와 결정: SAF(최초 1회 폴더 지정) 또는 앱 전용 폴더 후퇴(안내 문구 하향). 이 계획의 Task 5를 그 결정으로 수정한 뒤 재개.

- [ ] **Step 6: 임시 버튼 제거 + 커밋**

Settings.tsx의 SPIKE 블록 삭제 후:

```bash
git add android/ src/screens/Settings.tsx
git commit -m "feat(backup): LocalBackup 플러그인 스파이크 — MediaStore Documents 쓰기 검증 통과"
```

---

### Task 2: backupPolicy — 순수 판단 로직

**Files:**
- Create: `src/logic/backupPolicy.ts`
- Test: `src/logic/backupPolicy.test.ts`

**Interfaces:**
- Consumes: 없음 (순수)
- Produces:
  - `SNAPSHOT_KEEP = 5`, `DRIVE_KEEP = 3`, `NUDGE_AFTER_DAYS = 7`
  - `interface BackupTimes { manualAt: string | null; snapshotAt: string | null; driveAt: string | null }`
  - `latestBackupAt(t: BackupTimes): string | null`
  - `snapshotFileName(now: Date): string` — `FitMate-백업-YYYY-MM-DD.json` (로컬 날짜)
  - `pruneNames(names: string[], keep: number): string[]` — 삭제 대상 반환
  - `type HomeBackupNotice = 'first-snapshot' | 'stale' | null`
  - `homeBackupNotice(a: { times: BackupTimes; firstSessionAt: string | null; snoozedUntil: string | null; noticeShown: boolean; now: Date }): HomeBackupNotice`

- [ ] **Step 1: 실패하는 테스트 작성**

`src/logic/backupPolicy.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  latestBackupAt, snapshotFileName, pruneNames, homeBackupNotice,
  SNAPSHOT_KEEP, type BackupTimes,
} from './backupPolicy'

const T = (m: string | null, s: string | null, d: string | null): BackupTimes =>
  ({ manualAt: m, snapshotAt: s, driveAt: d })

describe('latestBackupAt', () => {
  it('셋 중 가장 최근 ISO를 고른다', () => {
    expect(latestBackupAt(T('2026-07-01T00:00:00Z', '2026-07-05T00:00:00Z', null)))
      .toBe('2026-07-05T00:00:00Z')
  })
  it('전부 null이면 null', () => {
    expect(latestBackupAt(T(null, null, null))).toBeNull()
  })
})

describe('snapshotFileName', () => {
  it('로컬 날짜 기준 이름', () => {
    expect(snapshotFileName(new Date(2026, 6, 8, 9, 30))).toBe('FitMate-백업-2026-07-08.json')
  })
  it('한 자리 월·일 0 패딩', () => {
    expect(snapshotFileName(new Date(2026, 0, 3))).toBe('FitMate-백업-2026-01-03.json')
  })
})

describe('pruneNames', () => {
  it('사전순 내림차순으로 keep개를 남기고 나머지를 삭제 대상으로', () => {
    const names = [
      'FitMate-백업-2026-07-01.json', 'FitMate-백업-2026-07-03.json',
      'FitMate-백업-2026-07-02.json', 'FitMate-백업-2026-07-05.json',
      'FitMate-백업-2026-07-04.json', 'FitMate-백업-2026-07-06.json',
    ]
    expect(pruneNames(names, SNAPSHOT_KEEP)).toEqual(['FitMate-백업-2026-07-01.json'])
  })
  it('keep 이하면 빈 배열', () => {
    expect(pruneNames(['a.json'], 5)).toEqual([])
  })
})

describe('homeBackupNotice', () => {
  const now = new Date('2026-07-08T12:00:00Z')
  it('스냅샷이 있고 첫 안내를 아직 안 봤으면 first-snapshot', () => {
    expect(homeBackupNotice({
      times: T(null, '2026-07-08T10:00:00Z', null),
      firstSessionAt: '2026-07-08T09:00:00Z', snoozedUntil: null, noticeShown: false, now,
    })).toBe('first-snapshot')
  })
  it('마지막 백업 7일 경과면 stale', () => {
    expect(homeBackupNotice({
      times: T('2026-06-30T00:00:00Z', null, null),
      firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null, noticeShown: true, now,
    })).toBe('stale')
  })
  it('백업이 하나도 없으면 첫 기록으로부터 7일 경과 시 stale', () => {
    expect(homeBackupNotice({
      times: T(null, null, null),
      firstSessionAt: '2026-06-25T00:00:00Z', snoozedUntil: null, noticeShown: true, now,
    })).toBe('stale')
  })
  it('기록 자체가 없으면 null', () => {
    expect(homeBackupNotice({
      times: T(null, null, null), firstSessionAt: null,
      snoozedUntil: null, noticeShown: true, now,
    })).toBeNull()
  })
  it('7일 미경과면 null', () => {
    expect(homeBackupNotice({
      times: T('2026-07-05T00:00:00Z', null, null),
      firstSessionAt: '2026-06-01T00:00:00Z', snoozedUntil: null, noticeShown: true, now,
    })).toBeNull()
  })
  it('스누즈 중이면 stale 대신 null', () => {
    expect(homeBackupNotice({
      times: T('2026-06-01T00:00:00Z', null, null),
      firstSessionAt: '2026-05-01T00:00:00Z', snoozedUntil: '2026-07-10T00:00:00Z',
      noticeShown: true, now,
    })).toBeNull()
  })
  it('스누즈가 지났으면 다시 stale', () => {
    expect(homeBackupNotice({
      times: T('2026-06-01T00:00:00Z', null, null),
      firstSessionAt: '2026-05-01T00:00:00Z', snoozedUntil: '2026-07-07T00:00:00Z',
      noticeShown: true, now,
    })).toBe('stale')
  })
  it('first-snapshot이 stale보다 우선', () => {
    expect(homeBackupNotice({
      times: T(null, '2026-06-01T00:00:00Z', null),
      firstSessionAt: '2026-05-01T00:00:00Z', snoozedUntil: null, noticeShown: false, now,
    })).toBe('first-snapshot')
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/logic/backupPolicy.test.ts`
Expected: FAIL — "Cannot find module './backupPolicy'"

- [ ] **Step 3: 구현**

`src/logic/backupPolicy.ts`:

```ts
// 백업 관련 순수 판단: 파일명·보존·넛지. 실행(IO)은 lib 쪽 어댑터가 한다.

export const SNAPSHOT_KEEP = 5 // 폰 파일 보관 개수 (FitNotes 전례)
export const DRIVE_KEEP = 3 // 드라이브 보관 개수
export const NUDGE_AFTER_DAYS = 7 // 백업 n일 경과 시 홈 넛지

export interface BackupTimes {
  manualAt: string | null // 수동 내보내기 (health:lastBackupAt)
  snapshotAt: string | null // 폰 자동저장 (health:lastSnapshotAt)
  driveAt: string | null // 드라이브 업로드 (health:lastDriveBackupAt)
}

export function latestBackupAt(t: BackupTimes): string | null {
  const all = [t.manualAt, t.snapshotAt, t.driveAt].filter((x): x is string => x != null)
  if (all.length === 0) return null
  return all.sort()[all.length - 1]
}

/** 폰 자동저장 파일명. 로컬 날짜 기준 — 같은 날 재운동은 덮어쓴다. */
export function snapshotFileName(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `FitMate-백업-${y}-${m}-${d}.json`
}

/** 보존 개수를 넘는 오래된 파일명 목록(삭제 대상). 파일명이 날짜라 사전순=시간순. */
export function pruneNames(names: string[], keep: number): string[] {
  return names.slice().sort().reverse().slice(keep)
}

export type HomeBackupNotice = 'first-snapshot' | 'stale' | null

/** 홈에 보여줄 백업 안내. 첫 스냅샷 안내 > 7일 경과 넛지 > 없음. */
export function homeBackupNotice(a: {
  times: BackupTimes
  firstSessionAt: string | null // 데모 제외 가장 오래된 세션 (없으면 null)
  snoozedUntil: string | null
  noticeShown: boolean // 첫 스냅샷 안내를 이미 봤는가
  now: Date
}): HomeBackupNotice {
  if (a.times.snapshotAt != null && !a.noticeShown) return 'first-snapshot'
  if (a.firstSessionAt == null) return null // 기록이 없으면 넛지도 없음
  if (a.snoozedUntil != null && a.now.toISOString() < a.snoozedUntil) return null
  const base = latestBackupAt(a.times) ?? a.firstSessionAt // 백업 전무 = 첫 기록 시점 기준
  const days = (a.now.getTime() - new Date(base).getTime()) / 86_400_000
  return days >= NUDGE_AFTER_DAYS ? 'stale' : null
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/logic/backupPolicy.test.ts`
Expected: PASS (12 tests)

- [ ] **Step 5: 커밋**

```bash
git add src/logic/backupPolicy.ts src/logic/backupPolicy.test.ts
git commit -m "feat(backup): 백업 정책 순수 로직 — 파일명·보존·홈 넛지 판정"
```

---

### Task 3: backupStatus 확장 — 스냅샷/드라이브/스누즈/첫안내 키

**Files:**
- Modify: `src/lib/backupStatus.ts`
- Test: `src/lib/backupStatus.test.ts` (기존 파일에 추가)

**Interfaces:**
- Consumes: `BackupTimes` (Task 2)
- Produces:
  - `markSnapshotDone(now?: Date): void` / `getSnapshotAt(): string | null`
  - `markDriveBackupDone(now?: Date): void` / `getDriveBackupAt(): string | null`
  - `snoozeNudge(now?: Date, days?: number): void` / `getNudgeSnoozedUntil(): string | null`
  - `isSnapshotNoticeShown(): boolean` / `markSnapshotNoticeShown(): void`
  - `getBackupTimes(): BackupTimes`
  - 기존 `markBackedUp`/`getLastBackupAt`/`backupAgeLabel`은 그대로

- [ ] **Step 1: 실패하는 테스트 추가**

`src/lib/backupStatus.test.ts`에 기존 테스트 아래 추가:

```ts
import {
  markSnapshotDone, getSnapshotAt, markDriveBackupDone, getDriveBackupAt,
  snoozeNudge, getNudgeSnoozedUntil, isSnapshotNoticeShown, markSnapshotNoticeShown,
  getBackupTimes, markBackedUp,
} from './backupStatus'

describe('백업 시각 확장 키', () => {
  beforeEach(() => localStorage.clear())

  it('스냅샷 시각 기록·조회', () => {
    expect(getSnapshotAt()).toBeNull()
    markSnapshotDone(new Date('2026-07-08T10:00:00Z'))
    expect(getSnapshotAt()).toBe('2026-07-08T10:00:00.000Z')
  })

  it('드라이브 시각 기록·조회', () => {
    markDriveBackupDone(new Date('2026-07-08T11:00:00Z'))
    expect(getDriveBackupAt()).toBe('2026-07-08T11:00:00.000Z')
  })

  it('넛지 스누즈는 now+days', () => {
    snoozeNudge(new Date('2026-07-08T00:00:00Z'), 7)
    expect(getNudgeSnoozedUntil()).toBe('2026-07-15T00:00:00.000Z')
  })

  it('첫 스냅샷 안내 플래그', () => {
    expect(isSnapshotNoticeShown()).toBe(false)
    markSnapshotNoticeShown()
    expect(isSnapshotNoticeShown()).toBe(true)
  })

  it('getBackupTimes는 세 키를 모은다', () => {
    markBackedUp(new Date('2026-07-01T00:00:00Z'))
    markSnapshotDone(new Date('2026-07-02T00:00:00Z'))
    expect(getBackupTimes()).toEqual({
      manualAt: '2026-07-01T00:00:00.000Z',
      snapshotAt: '2026-07-02T00:00:00.000Z',
      driveAt: null,
    })
  })
})
```

(파일 상단 import에 `describe, it, expect, beforeEach`가 이미 없다면 vitest에서 추가)

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/backupStatus.test.ts`
Expected: FAIL — "markSnapshotDone is not a function" 류

- [ ] **Step 3: 구현**

`src/lib/backupStatus.ts` 끝에 추가 (기존 코드 유지):

```ts
import type { BackupTimes } from '../logic/backupPolicy'

const KEY_SNAPSHOT = 'health:lastSnapshotAt'
const KEY_DRIVE = 'health:lastDriveBackupAt'
const KEY_SNOOZE = 'health:nudgeSnoozedUntil'
const KEY_NOTICE = 'health:snapshotNoticeShown'

function setIso(key: string, now: Date): void {
  try { localStorage.setItem(key, now.toISOString()) } catch { /* 무시 */ }
}
function getIso(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

/** 폰 자동저장 성공 시각 (기기 로컬 — 백업 JSON 미포함) */
export function markSnapshotDone(now: Date = new Date()): void { setIso(KEY_SNAPSHOT, now) }
export function getSnapshotAt(): string | null { return getIso(KEY_SNAPSHOT) }

/** 드라이브 업로드 성공 시각 (2단계에서 기록) */
export function markDriveBackupDone(now: Date = new Date()): void { setIso(KEY_DRIVE, now) }
export function getDriveBackupAt(): string | null { return getIso(KEY_DRIVE) }

/** 홈 넛지 스누즈: X 누르면 days일 뒤까지 조용히 */
export function snoozeNudge(now: Date = new Date(), days = 7): void {
  setIso(KEY_SNOOZE, new Date(now.getTime() + days * 86_400_000))
}
export function getNudgeSnoozedUntil(): string | null { return getIso(KEY_SNOOZE) }

/** 첫 스냅샷 성공 후 홈에서 한 번 보여주는 안내 플래그 */
export function isSnapshotNoticeShown(): boolean {
  try { return localStorage.getItem(KEY_NOTICE) === '1' } catch { return true }
}
export function markSnapshotNoticeShown(): void {
  try { localStorage.setItem(KEY_NOTICE, '1') } catch { /* 무시 */ }
}

export function getBackupTimes(): BackupTimes {
  return { manualAt: getLastBackupAt(), snapshotAt: getSnapshotAt(), driveAt: getDriveBackupAt() }
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/lib/backupStatus.test.ts`
Expected: PASS (기존 + 신규 전부)

- [ ] **Step 5: 커밋**

```bash
git add src/lib/backupStatus.ts src/lib/backupStatus.test.ts
git commit -m "feat(backup): 백업 시각 키 확장 — 스냅샷·드라이브·스누즈·첫안내"
```

---

### Task 4: exportFile — 파일 내보내기 추출 (Settings·홈 공용)

**Files:**
- Create: `src/lib/exportFile.ts`
- Modify: `src/screens/Settings.tsx:55-66` (doExport가 새 함수 사용)
- Test: `src/lib/exportFile.test.ts`

**Interfaces:**
- Consumes: `exportAllJson()` (repo), `markBackedUp()` (backupStatus)
- Produces: `downloadBackupFile(now?: Date): Promise<void>` — blob 다운로드 + markBackedUp

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/exportFile.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { downloadBackupFile } from './exportFile'
import { getLastBackupAt } from './backupStatus'
import { db } from '../db'
import { ensureSettings } from '../repo'

describe('downloadBackupFile', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.delete(); await db.open(); await ensureSettings()
  })

  it('a[download] 클릭으로 백업 파일을 내리고 markBackedUp 한다', async () => {
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download)
    })
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()

    await downloadBackupFile(new Date(2026, 6, 8))
    expect(clicks).toEqual(['health-backup-2026-07-08.json'])
    expect(getLastBackupAt()).not.toBeNull()
  })
})
```

주의: `ensureSettings` 이름이 repo와 다르면(예: 초기화 헬퍼가 다른 이름) `src/screens/Settings.test.tsx`가 쓰는 초기화 방식을 그대로 복사한다.

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/exportFile.test.ts`
Expected: FAIL — "Cannot find module './exportFile'"

- [ ] **Step 3: 구현**

`src/lib/exportFile.ts`:

```ts
import { exportAllJson } from '../repo'
import { markBackedUp } from './backupStatus'

/** 백업 JSON을 파일로 다운로드하고 수동 백업 시각을 기록한다 (설정·홈 넛지 공용). */
export async function downloadBackupFile(now: Date = new Date()): Promise<void> {
  const json = await exportAllJson()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `health-backup-${now.toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  markBackedUp(now)
}
```

파일명 규칙(`health-backup-YYYY-MM-DD.json`)은 기존 doExport와 동일하게 유지한다(UTC 슬라이스 포함 — 동작 변화 금지).

- [ ] **Step 4: Settings.tsx doExport 교체**

`src/screens/Settings.tsx:55-66`의 doExport 본문을:

```ts
async function doExport() {
  await downloadBackupFile()
  setLastBackup(getLastBackupAt())
}
```

으로 바꾸고 상단에 `import { downloadBackupFile } from '../lib/exportFile'` 추가.

- [ ] **Step 5: 전체 테스트 통과 확인**

Run: `npm test`
Expected: PASS — 특히 기존 `Settings.test.tsx`의 내보내기 테스트가 그대로 통과

- [ ] **Step 6: 커밋**

```bash
git add src/lib/exportFile.ts src/lib/exportFile.test.ts src/screens/Settings.tsx
git commit -m "refactor(backup): 파일 내보내기를 lib으로 추출 — 홈 넛지에서 재사용 준비"
```

---

### Task 5: LocalBackup 플러그인 완성 + localSnapshot TS 래퍼

**Files:**
- Modify: `android/app/src/main/java/com/lumomate/fitmate/LocalBackupPlugin.java` (list/remove 추가)
- Create: `src/lib/localSnapshot.ts`
- Test: `src/lib/localSnapshot.test.ts`

**Interfaces:**
- Consumes: `snapshotFileName`, `pruneNames`, `SNAPSHOT_KEEP` (Task 2), `markSnapshotDone` (Task 3)
- Produces: `saveLocalSnapshot(json: string, now?: Date): Promise<boolean>` — 안드 외 플랫폼 false, 성공 시 true+시각 기록. `isLocalSnapshotSupported(): boolean` (= 안드로이드 여부, 설정 행 노출용)

- [ ] **Step 1: 플러그인 list/remove 구현**

`LocalBackupPlugin.java`에 추가:

```java
    @PluginMethod
    public void list(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("unsupported"); return; }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
            com.getcapacitor.JSArray files = new com.getcapacitor.JSArray();
            try (Cursor c = resolver.query(collection, new String[]{ MediaStore.MediaColumns.DISPLAY_NAME },
                    sel, new String[]{ REL_PATH, "FitMate-%" }, null)) {
                while (c != null && c.moveToNext()) files.put(c.getString(0));
            }
            JSObject ret = new JSObject();
            ret.put("files", files);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("list failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("unsupported"); return; }
        String fileName = call.getString("fileName");
        if (fileName == null) { call.reject("fileName required"); return; }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri target = findByName(resolver, fileName);
            if (target != null) resolver.delete(target, null, null);
            call.resolve();
        } catch (Exception e) {
            call.reject("remove failed: " + e.getMessage());
        }
    }
```

- [ ] **Step 2: 실패하는 TS 테스트 작성**

`src/lib/localSnapshot.test.ts` — `src/lib/restOverlayNative.test.ts`의 Capacitor 모킹 관례를 따른다:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const writeMock = vi.fn(async () => ({ uri: 'content://x' }))
const listMock = vi.fn(async () => ({ files: [] as string[] }))
const removeMock = vi.fn(async () => {})
let platform = 'web'

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => platform, isNativePlatform: () => platform !== 'web' },
  registerPlugin: () => ({ write: writeMock, list: listMock, remove: removeMock }),
}))

import { saveLocalSnapshot, isLocalSnapshotSupported } from './localSnapshot'
import { getSnapshotAt } from './backupStatus'

describe('saveLocalSnapshot', () => {
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); platform = 'android' })

  it('웹에서는 아무것도 안 하고 false', async () => {
    platform = 'web'
    expect(await saveLocalSnapshot('{}')).toBe(false)
    expect(writeMock).not.toHaveBeenCalled()
    expect(isLocalSnapshotSupported()).toBe(false)
  })

  it('안드로이드: 날짜 파일명으로 쓰고 성공 시각을 기록한다', async () => {
    const ok = await saveLocalSnapshot('{"version":1}', new Date(2026, 6, 8))
    expect(ok).toBe(true)
    expect(writeMock).toHaveBeenCalledWith({ fileName: 'FitMate-백업-2026-07-08.json', data: '{"version":1}' })
    expect(getSnapshotAt()).not.toBeNull()
  })

  it('보존 5개 초과분을 지운다', async () => {
    listMock.mockResolvedValueOnce({
      files: ['FitMate-백업-2026-07-01.json', 'FitMate-백업-2026-07-02.json', 'FitMate-백업-2026-07-03.json',
              'FitMate-백업-2026-07-04.json', 'FitMate-백업-2026-07-05.json', 'FitMate-백업-2026-07-08.json'],
    })
    await saveLocalSnapshot('{}', new Date(2026, 6, 8))
    expect(removeMock).toHaveBeenCalledTimes(1)
    expect(removeMock).toHaveBeenCalledWith({ fileName: 'FitMate-백업-2026-07-01.json' })
  })

  it('쓰기 실패는 조용히 false (시각 미기록)', async () => {
    writeMock.mockRejectedValueOnce(new Error('unsupported'))
    expect(await saveLocalSnapshot('{}')).toBe(false)
    expect(getSnapshotAt()).toBeNull()
  })
})
```

- [ ] **Step 3: 실패 확인**

Run: `npx vitest run src/lib/localSnapshot.test.ts`
Expected: FAIL — "Cannot find module './localSnapshot'"

- [ ] **Step 4: TS 래퍼 구현**

`src/lib/localSnapshot.ts`:

```ts
import { Capacitor, registerPlugin } from '@capacitor/core'
import { snapshotFileName, pruneNames, SNAPSHOT_KEEP } from '../logic/backupPolicy'
import { markSnapshotDone } from './backupStatus'

interface LocalBackupPlugin {
  write(o: { fileName: string; data: string }): Promise<{ uri: string }>
  list(): Promise<{ files: string[] }>
  remove(o: { fileName: string }): Promise<void>
}

const LocalBackup = registerPlugin<LocalBackupPlugin>('LocalBackup')

// 주의: isNativePlatform()은 iOS에서도 true — 안드로이드 전용 플러그인은 OS를 확인한다.
const isAndroid = () => Capacitor.getPlatform() === 'android'

export function isLocalSnapshotSupported(): boolean {
  return isAndroid()
}

/**
 * 백업 JSON을 폰의 Documents/FitMate/에 저장한다 (안드로이드 전용, 실패는 조용히).
 * 같은 날은 덮어쓰고, 최근 SNAPSHOT_KEEP개만 남긴다.
 */
export async function saveLocalSnapshot(json: string, now: Date = new Date()): Promise<boolean> {
  if (!isAndroid()) return false
  try {
    await LocalBackup.write({ fileName: snapshotFileName(now), data: json })
    try {
      const { files } = await LocalBackup.list()
      for (const f of pruneNames(files, SNAPSHOT_KEEP)) await LocalBackup.remove({ fileName: f })
    } catch { /* 정리 실패는 저장 성공에 영향 없음 */ }
    markSnapshotDone(now)
    return true
  } catch {
    return false // API<29 unsupported 포함 — 자동저장 미지원 기기
  }
}
```

- [ ] **Step 5: 통과 확인**

Run: `npx vitest run src/lib/localSnapshot.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 6: 커밋**

```bash
git add android/app/src/main/java/com/lumomate/fitmate/LocalBackupPlugin.java src/lib/localSnapshot.ts src/lib/localSnapshot.test.ts
git commit -m "feat(backup): 폰 자동저장 어댑터 — MediaStore 플러그인 완성 + TS 래퍼(보존 5개)"
```

---

### Task 6: backupRun 오케스트레이터 + 운동 종료 연결

**Files:**
- Create: `src/lib/backupRun.ts`
- Modify: `src/screens/Workout.tsx:748` (clearActiveWorkout() 다음 줄)
- Test: `src/lib/backupRun.test.ts`

**Interfaces:**
- Consumes: `exportAll()` + `serializeBackup()` (기존), `saveLocalSnapshot` (Task 5)
- Produces: `runAutoBackup(): Promise<void>` — 절대 throw하지 않음, 중복 실행 방지. (2단계가 이 함수에 드라이브 단계를 추가한다)

- [ ] **Step 1: 실패하는 테스트 작성**

`src/lib/backupRun.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const saveMock = vi.fn(async (_json: string) => true)
vi.mock('./localSnapshot', () => ({ saveLocalSnapshot: (j: string) => saveMock(j) }))

import { runAutoBackup } from './backupRun'
import { db } from '../db'
import { ensureSettings } from '../repo'

describe('runAutoBackup', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await db.delete(); await db.open(); await ensureSettings()
  })

  it('전체 백업 JSON을 만들어 스냅샷 어댑터에 넘긴다', async () => {
    await runAutoBackup()
    expect(saveMock).toHaveBeenCalledTimes(1)
    const json = saveMock.mock.calls[0][0]
    const parsed = JSON.parse(json)
    expect(parsed.version).toBe(1)
    expect(Array.isArray(parsed.sessions)).toBe(true)
  })

  it('어댑터가 던져도 밖으로 throw하지 않는다', async () => {
    saveMock.mockRejectedValueOnce(new Error('boom'))
    await expect(runAutoBackup()).resolves.toBeUndefined()
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/lib/backupRun.test.ts`
Expected: FAIL — "Cannot find module './backupRun'"

- [ ] **Step 3: 구현**

`src/lib/backupRun.ts`:

```ts
import { exportAll } from '../repo'
import { serializeBackup } from '../logic/backup'
import { saveLocalSnapshot } from './localSnapshot'

let running = false

/**
 * 자동 백업 한 사이클: 전체 기록을 만들어 켜져 있는 목적지에 저장한다.
 * 운동 종료 흐름에서 fire-and-forget으로 호출 — 어떤 실패도 밖으로 던지지 않는다.
 */
export async function runAutoBackup(): Promise<void> {
  if (running) return
  running = true
  try {
    const data = await exportAll()
    await saveLocalSnapshot(serializeBackup(data))
    // 2단계: 드라이브 연결 시 uploadDriveBackup(JSON.stringify(data)) 추가 예정
  } catch { /* 자동 백업 실패가 운동 종료를 방해하면 안 된다 */ }
  finally { running = false }
}
```

`exportAll`이 repo에서 export되어 있지 않다면(현재 `exportAllJson`만 공개) `src/repo.ts`의 `exportAll`에 `export`를 붙인다.

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/lib/backupRun.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: 운동 종료에 연결**

`src/screens/Workout.tsx` doFinish 내 `clearActiveWorkout()`(748행) 바로 다음 줄에:

```ts
    void runAutoBackup() // 자동 백업 (fire-and-forget — 종료 연출을 기다리게 하지 않음)
```

상단 import: `import { runAutoBackup } from '../lib/backupRun'`

- [ ] **Step 6: 전체 테스트 확인 + 커밋**

Run: `npm test`
Expected: PASS (기존 Workout 관련 테스트 포함 전부)

```bash
git add src/lib/backupRun.ts src/lib/backupRun.test.ts src/screens/Workout.tsx src/repo.ts
git commit -m "feat(backup): 운동 종료 시 자동 백업 실행 — 공통 오케스트레이터"
```

---

### Task 7: BackupNudge 홈 카드 (첫 스냅샷 안내 + 7일 넛지)

**Files:**
- Create: `src/components/BackupNudge.tsx`
- Modify: `src/screens/Home.tsx:119` (demoCleaned 카드 다음, 진행 중 운동 위)
- Test: `src/components/BackupNudge.test.tsx`

**Interfaces:**
- Consumes: `homeBackupNotice` (Task 2), `getBackupTimes`/`snoozeNudge`/`isSnapshotNoticeShown`/`markSnapshotNoticeShown` (Task 3), `downloadBackupFile` (Task 4)
- Produces: `<BackupNudge sessions={Session[]} now={Date} />` — 데모 제외 세션을 받아 안내 카드 또는 null 렌더

- [ ] **Step 1: 실패하는 테스트 작성**

`src/components/BackupNudge.test.tsx` (기존 컴포넌트 테스트의 render 관례를 따른다 — `@testing-library/react`):

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import BackupNudge from './BackupNudge'
import { markBackedUp, markSnapshotDone, markSnapshotNoticeShown, getNudgeSnoozedUntil } from '../lib/backupStatus'
import type { Session } from '../types'

vi.mock('../lib/exportFile', () => ({ downloadBackupFile: vi.fn(async () => {}) }))

const S = (date: string): Session =>
  ({ id: 1, routineId: 1, date, entries: [], note: '' } as unknown as Session)
const now = new Date('2026-07-08T12:00:00Z')

describe('BackupNudge', () => {
  beforeEach(() => localStorage.clear())

  it('기록이 없으면 아무것도 렌더하지 않는다', () => {
    const { container } = render(<BackupNudge sessions={[]} now={now} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('백업 7일 경과면 넛지가 뜨고, 내보내기를 누르면 파일 다운로드 후 사라진다', async () => {
    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
    expect(screen.getByText(/백업한 지 7일이 지났어요/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('지금 내보내기'))
    const { downloadBackupFile } = await import('../lib/exportFile')
    expect(downloadBackupFile).toHaveBeenCalled()
  })

  it('X를 누르면 7일 스누즈되고 사라진다', () => {
    markBackedUp(new Date('2026-06-25T00:00:00Z'))
    markSnapshotNoticeShown()
    render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
    fireEvent.click(screen.getByLabelText('닫기'))
    expect(getNudgeSnoozedUntil()).not.toBeNull()
    expect(screen.queryByText(/백업한 지/)).not.toBeInTheDocument()
  })

  it('첫 스냅샷 성공 후엔 안내 카드가 넛지보다 우선하고, 확인 시 다시 안 뜬다', () => {
    markSnapshotDone(new Date('2026-07-08T10:00:00Z'))
    render(<BackupNudge sessions={[S('2026-06-01T00:00:00Z')]} now={now} />)
    expect(screen.getByText(/폰에 자동 백업/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    expect(screen.queryByText(/자동 백업/)).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/components/BackupNudge.test.tsx`
Expected: FAIL — "Cannot find module './BackupNudge'"

- [ ] **Step 3: 구현**

`src/components/BackupNudge.tsx`:

```tsx
import { useState } from 'react'
import type { Session } from '../types'
import { homeBackupNotice } from '../logic/backupPolicy'
import {
  getBackupTimes, getNudgeSnoozedUntil, snoozeNudge,
  isSnapshotNoticeShown, markSnapshotNoticeShown,
} from '../lib/backupStatus'
import { downloadBackupFile } from '../lib/exportFile'

/** 홈 백업 안내 카드: 첫 자동저장 안내 또는 "백업 7일 경과" 넛지. 조건이 아니면 null. */
export default function BackupNudge({ sessions, now }: { sessions: Session[]; now: Date }) {
  const [, bump] = useState(0) // localStorage 변경 후 리렌더용
  const rerender = () => bump((n) => n + 1)

  const firstSessionAt = sessions.length
    ? sessions.map((s) => s.date).sort()[0]
    : null
  const notice = homeBackupNotice({
    times: getBackupTimes(),
    firstSessionAt,
    snoozedUntil: getNudgeSnoozedUntil(),
    noticeShown: isSnapshotNoticeShown(),
    now,
  })
  if (notice === null) return null

  if (notice === 'first-snapshot') {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span style={{ fontSize: 18 }}>✅</span>
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--slate-600)' }}>
          이제 운동을 끝낼 때마다 기록이 폰에 자동 백업돼요. 설정 › 데이터에서 확인할 수 있어요.
        </span>
        <button className="hchip muted-chip" onClick={() => { markSnapshotNoticeShown(); rerender() }}>확인</button>
      </div>
    )
  }

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="between" style={{ alignItems: 'flex-start' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>백업한 지 7일이 지났어요</span>
        <button aria-label="닫기" onClick={() => { snoozeNudge(now); rerender() }}
          style={{ background: 'none', border: 'none', padding: '4px 6px', margin: '-4px -6px', fontSize: 15, fontWeight: 700, color: 'var(--slate-400)' }}>✕</button>
      </div>
      <p className="small-muted" style={{ margin: '4px 0 10px' }}>
        폰이 바뀌거나 문제가 생겨도 기록을 지키려면 백업해 두세요.
      </p>
      <button className="primary block" onClick={() => { void downloadBackupFile().then(rerender) }}>
        지금 내보내기
      </button>
    </div>
  )
}
```

- [ ] **Step 4: 통과 확인**

Run: `npx vitest run src/components/BackupNudge.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 5: 홈에 배치**

`src/screens/Home.tsx`의 demoCleaned 카드 블록(111~119행) 바로 아래에:

```tsx
      {/* 백업 안내: 첫 자동저장 안내 또는 7일 경과 넛지 (조건 아닐 땐 안 뜸) */}
      <BackupNudge sessions={sessions.filter((s) => !demoRoutineIds.has(s.routineId))} now={now} />
```

주의: `now`(72행)와 `demoRoutineIds`(60행) 정의보다 뒤에 렌더되므로 그대로 사용 가능. 상단 import: `import BackupNudge from '../components/BackupNudge'`

- [ ] **Step 6: 전체 테스트 확인 + 커밋**

Run: `npm test`
Expected: PASS (Home.test.tsx 포함 전부 — 넛지는 백업/기록 없음 기본 상태에서 null이라 기존 테스트에 영향 없음)

```bash
git add src/components/BackupNudge.tsx src/components/BackupNudge.test.tsx src/screens/Home.tsx
git commit -m "feat(backup): 홈 백업 넛지 — 7일 경과 카드 + 첫 자동저장 안내"
```

---

### Task 8: 설정 '자동 저장' 상태 행 (안드로이드 전용)

**Files:**
- Modify: `src/components/icons.tsx` (ShieldIcon 추가)
- Modify: `src/screens/Settings.tsx` (데이터 섹션 맨 위에 행 추가, dataPanel 확장)
- Test: `src/screens/Settings.test.tsx` (케이스 추가)

**Interfaces:**
- Consumes: `isLocalSnapshotSupported` (Task 5), `getSnapshotAt` (Task 3), `backupAgeLabel` (기존)
- Produces: 설정 UI 행 (다른 태스크가 소비하지 않음)

- [ ] **Step 1: 실패하는 테스트 추가**

`src/screens/Settings.test.tsx`에 추가 (기존 테스트의 렌더·모킹 관례를 따른다):

```tsx
it('웹에서는 자동 저장 행이 안 보인다', async () => {
  renderSettings() // 기존 테스트가 쓰는 렌더 헬퍼 사용
  await screen.findByText('데이터 내보내기')
  expect(screen.queryByText('자동 저장')).not.toBeInTheDocument()
})
```

안드로이드 케이스는 `isLocalSnapshotSupported`를 모킹해 추가:

```tsx
it('안드로이드에서는 자동 저장 상태 행이 보인다', async () => {
  vi.spyOn(await import('../lib/localSnapshot'), 'isLocalSnapshotSupported').mockReturnValue(true)
  renderSettings()
  expect(await screen.findByText('자동 저장')).toBeInTheDocument()
  expect(screen.getByText(/마지막 자동 저장/)).toBeInTheDocument()
})
```

(spyOn이 ESM에서 안 되면 vi.mock으로 모듈 전체 모킹 — restOverlayNative.test.ts 관례를 따른다)

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/screens/Settings.test.tsx`
Expected: FAIL — '자동 저장' 텍스트 없음

- [ ] **Step 3: ShieldIcon 추가**

`src/components/icons.tsx`에 기존 아이콘과 같은 형식(stroke 라인 아이콘, 같은 viewBox·굵기)으로:

```tsx
export function ShieldIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  )
}
```

(기존 아이콘들의 width/height/strokeWidth가 다르면 그 값을 그대로 따른다)

- [ ] **Step 4: 설정 행 구현**

`src/screens/Settings.tsx`:

1. `dataPanel` 타입 확장: `useState<'export' | 'import' | 'snapshot' | null>(null)`
2. import 추가: `isLocalSnapshotSupported` (lib/localSnapshot), `getSnapshotAt` (lib/backupStatus), `ShieldIcon` (icons)
3. 데이터 `menu-group` 맨 위(내보내기 행 앞)에:

```tsx
        {/* 자동 저장 상태 (안드로이드 앱 전용) */}
        {isLocalSnapshotSupported() && (
          <>
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'snapshot' ? null : 'snapshot'))} aria-expanded={dataPanel === 'snapshot'}>
              <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><ShieldIcon /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="mr-label">자동 저장</span>
                <span className="mr-sub" style={{ display: 'block' }}>마지막 자동 저장: {backupAgeLabel(getSnapshotAt())}</span>
              </span>
              <span className="mr-chev">{dataPanel === 'snapshot' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'snapshot' && (
              <div style={panelBox}>
                <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: 0 }}>
                  운동을 끝낼 때마다 기록 전체가 폰의 Documents/FitMate 폴더에 자동 저장돼요.
                  최근 5개를 보관해요. 복원은 "데이터 불러오기 → 파일로 불러오기"에서 하면 돼요.
                </p>
              </div>
            )}
          </>
        )}
```

- [ ] **Step 5: 통과 확인**

Run: `npx vitest run src/screens/Settings.test.tsx`
Expected: PASS (기존 + 신규 2개)

- [ ] **Step 6: 커밋**

```bash
git add src/components/icons.tsx src/screens/Settings.tsx src/screens/Settings.test.tsx
git commit -m "feat(backup): 설정에 자동 저장 상태 행 — 안드로이드 전용, 마지막 저장 시각 표시"
```

---

### Task 9: 실기기 E2E 검증 (수동 체크리스트)

**Files:** 없음 (검증만)

- [ ] **Step 1: 전체 테스트 + 빌드**

Run: `npm test && npm run build:native`
Expected: 전부 PASS, 빌드 성공

- [ ] **Step 2: 실기기 시나리오**

`npx cap run android` 후:

1. 운동 시작 → 세트 1개 완료 → 종료 → 그릿 연출이 **지연 없이** 뜨는지
2. 파일 앱에서 `Documents/FitMate/FitMate-백업-<오늘>.json` 생성 확인
3. 홈에 "폰에 자동 백업" 첫 안내 카드 → 확인 → 재진입 시 안 뜸
4. 설정 › 데이터 › 자동 저장: "마지막 자동 저장: 오늘"
5. 같은 날 한 번 더 운동 종료 → 파일이 1개(덮어쓰기)인지
6. 생성된 파일을 "데이터 불러오기 → 파일로 불러오기"로 선택 → 미리보기 → 복원 성공
7. (웹 브라우저) 동일 빌드에서 운동 종료 → 에러 없이 정상 (스냅샷은 조용히 skip)

- [ ] **Step 3: 이상 없으면 push**

```bash
git push origin main
```

(Vercel 자동 배포 — 웹에는 넛지·설정 행(숨김)만 반영됨)

---

## 스파이크 결과 기록 (Task 1 Step 4에서 기입)

- [ ] 1. write 성공: (결과)
- [ ] 2. 파일 앱 확인: (결과)
- [ ] 3. 덮어쓰기: (결과)
- [ ] 4. 앱 삭제 후 잔존: (결과)
- [ ] 5. 재설치 후 write: (결과)
