# 다국어(영어) + 무게 단위(lb) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 신규 설치 첫 실행에 언어 선택(한/영)을 넣고, 앱 전체(화면·알림·오버레이)를 영어로 표시하며, lb 단위 표시를 지원한다. 기존 사용자·기존 데이터는 아무 변화 없음.

**Architecture:** 자체 경량 `t()`(라이브러리 0개) + `ko.ts`(마스터)/`en.ts`(전 키 타입 강제) 사전. 언어·단위는 localStorage에 저장하고 부트 때 읽으며, 변경 = 저장 후 새로고침(재렌더 장치 없음). 저장 데이터는 전부 불변 — 운동 이름은 한국어 캐논+표시 매핑(`exName`), 무게는 kg 캐논+표시 변환(`weight.ts`).

**Tech Stack:** React 19 + react-router 7 + Dexie + Capacitor 8, vitest + @testing-library/react + fake-indexeddb.

**스펙:** `docs/superpowers/specs/2026-08-11-i18n-english-design.md` (승인됨, 커밋 a188265)

## Global Constraints

1. **의존성 추가 금지** — i18n 라이브러리(react-i18next 등) 설치하지 않는다.
2. **저장 데이터 완전 불변** — DB 운동 이름은 한국어 캐논, 무게·incrementKg·체성분은 kg 캐논, 백업 JSON 포맷 불변. 마이그레이션 없음.
3. **기본 언어 = 한국어** — `health:lang` 미저장이면 ko. 기존 테스트 527개는 ko 기본값으로 그대로 통과해야 한다.
4. localStorage 키: 언어 `health:lang`('ko'|'en'), 단위 `health:unit`('kg'|'lb') — 기존 `health:` 접두 관례.
5. **모듈 최상단 문구 상수 금지** — 문구는 쓰는 시점에 `t()` 호출(함수 안). 기존 상수는 함수로 바꾼다.
6. 확인/알림은 `appConfirm`/`appAlert`만(`src/lib/dialog.ts`). `window.confirm`/`alert` 금지.
7. 주석은 한국어, 기존 코드 스타일 유지, 무관 리팩토링 금지. 각 파일에서 바꾸는 줄은 문구·무게 표시 관련 줄만.
8. 작업 브랜치 **feat/i18n**. main에 머지하지 않는다(심사 중 main은 AAB 재빌드 가능 상태 유지). push해도 Vercel은 프리뷰만 뜨므로 무해.
9. 커밋 메시지: 기존 로그 스타일(`feat(i18n): …` 한국어 요약) + 푸터 2줄:
   `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`
   `Claude-Session: https://claude.ai/code/session_01ES7qxyBnRpyUqPWqSUf7hd`
10. 테스트 실행: 개별 `npx vitest run <파일>`, 전체 `npm test`. 각 태스크 끝에 전체가 아닌 **관련 파일**만 돌리고, Task 15·17에서 전체를 돌린다.
11. 영어 번역 톤: 헬스 표준 용어(Set/Rep/Rest/Volume/Routine/Workout), 짧고 캐주얼한 명령형("Log every set"), 이모지·기호는 ko와 동일하게 유지.

## 파일 구조 (신규)

```
src/i18n/index.ts        # t·tn·getLang·hasChosenLang·chooseLang·isLbRegion (코어, ~60줄)
src/i18n/ko.ts           # 한국어 마스터 사전 (키의 원천)
src/i18n/en.ts           # 영어 사전 (전 키 타입 강제, 값은 string | {one, other})
src/i18n/labels.ts       # muscleLabel·equipLabel·goalLabel·goalHint (저장값→표시 라벨)
src/lib/weight.ts        # getUnit·saveUnit·kgToDisplay·displayToKg·fmtWeight·unitLabel·stepInDisplay
src/lib/dateFmt.ts       # dowLabel·monthDayLabel·shortMonthDay·monthTitle (언어 인지 날짜)
src/data/exerciseNamesEn.ts  # 시드 199개 영어 이름 매핑 + exName()
src/screens/LanguageSelect.tsx  # 첫 실행 언어 선택 화면
src/i18n/i18n.test.ts, src/lib/weight.test.ts, src/lib/dateFmt.test.ts,
src/data/exerciseNamesEn.test.ts, src/screens/LanguageSelect.test.tsx,
src/i18n/koreanLeak.test.ts (정적 스캔), src/i18n/enSmoke.test.tsx (영어 스모크)
```

---

### Task 1: 브랜치 + i18n 코어 (`src/i18n/`)

**Files:**
- Create: `src/i18n/index.ts`, `src/i18n/ko.ts`, `src/i18n/en.ts`, `src/i18n/i18n.test.ts`
- Modify: `src/main.tsx` (html lang 설정 1줄)

**Interfaces (Produces):**
- `type Lang = 'ko' | 'en'`, `type MsgKey = keyof typeof ko`
- `getLang(): Lang` — 미저장/실패 시 'ko'
- `hasChosenLang(): boolean` — localStorage 실패 시 true(선택 화면 안 띄움, tour.ts와 같은 철학)
- `chooseLang(lang: Lang): void` — 언어 저장 + 단위 미저장이면 자동 결정(en+미국계→lb). 새로고침은 호출부 책임
- `isLbRegion(tag: string): boolean` — 'en-US' 등 BCP-47 태그의 지역이 US/LR/MM인가
- `t(key: MsgKey, params?: Record<string, string | number>): string` — `{x}` 보간, en 누락 시 ko 폴백
- `tn(key: MsgKey, count: number, params?): string` — `{n}`에 count 자동 주입. ko=단일 템플릿, en 값이 `{one, other}`면 count로 선택

- [ ] **Step 1: 브랜치 생성**

```bash
git checkout -b feat/i18n
```

- [ ] **Step 2: 실패하는 테스트 작성** — `src/i18n/i18n.test.ts`

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getLang, hasChosenLang, chooseLang, isLbRegion, t, tn } from './index'
import { ko } from './ko'
import { en } from './en'

describe('i18n 코어', () => {
  beforeEach(() => localStorage.clear())

  it('기본 언어는 ko, 저장하면 en', () => {
    expect(getLang()).toBe('ko')
    expect(hasChosenLang()).toBe(false)
    localStorage.setItem('health:lang', 'en')
    expect(getLang()).toBe('en')
    expect(hasChosenLang()).toBe(true)
  })

  it('t: ko 조회와 {x} 보간', () => {
    expect(t('common.confirm')).toBe('확인')
    expect(t('test.hello', { name: '철수' })).toBe('안녕, 철수')
  })

  it('t: en 모드 조회, 누락 키는 ko 폴백', () => {
    localStorage.setItem('health:lang', 'en')
    expect(t('common.confirm')).toBe('OK')
    // en에서 키를 지운 상황을 강제해 폴백 확인
    const backup = (en as Record<string, unknown>)['test.hello']
    delete (en as Record<string, unknown>)['test.hello']
    expect(t('test.hello', { name: 'Kim' })).toBe('안녕, Kim')
    ;(en as Record<string, unknown>)['test.hello'] = backup
  })

  it('tn: ko는 단일 템플릿, en은 one/other 선택', () => {
    expect(tn('test.sets', 1)).toBe('1세트')
    expect(tn('test.sets', 3)).toBe('3세트')
    localStorage.setItem('health:lang', 'en')
    expect(tn('test.sets', 1)).toBe('1 set')
    expect(tn('test.sets', 3)).toBe('3 sets')
  })

  it('isLbRegion: 미국계만 true', () => {
    expect(isLbRegion('en-US')).toBe(true)
    expect(isLbRegion('en-GB')).toBe(false)
    expect(isLbRegion('ko-KR')).toBe(false)
    expect(isLbRegion('en')).toBe(false)
  })

  it('chooseLang: 단위 미저장이면 자동 결정, 있으면 안 건드림', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
    chooseLang('en')
    expect(localStorage.getItem('health:lang')).toBe('en')
    expect(localStorage.getItem('health:unit')).toBe('lb')
    localStorage.clear()
    chooseLang('ko')
    expect(localStorage.getItem('health:unit')).toBe('kg')
    localStorage.setItem('health:unit', 'kg')
    chooseLang('en') // 이미 kg로 정해져 있으면 유지
    expect(localStorage.getItem('health:unit')).toBe('kg')
    vi.restoreAllMocks()
  })

  it('en 사전은 ko의 모든 키를 가진다(타입+런타임 이중 방어)', () => {
    for (const k of Object.keys(ko)) expect(en, `en에 '${k}' 누락`).toHaveProperty(k)
  })
})
```

- [ ] **Step 3: 실패 확인** — `npx vitest run src/i18n/i18n.test.ts` → FAIL (모듈 없음)

- [ ] **Step 4: 구현** — `src/i18n/ko.ts` (시드 키; 이후 태스크마다 여기에 키를 추가한다)

```ts
// 한국어 마스터 사전 — 키의 원천. 값은 반드시 string(복수형 분기는 en에서만).
// 키 규칙: '<화면|도메인>.<의미>' 플랫 키. 보간은 {x}, 개수는 {n}.
export const ko = {
  'common.confirm': '확인',
  'common.cancel': '취소',
  'common.close': '닫기',
  'common.back': '뒤로',
  'test.hello': '안녕, {name}', // i18n.test 전용 — 스윕 끝나도 지우지 말 것
  'test.sets': '{n}세트',
} as const

export type MsgKey = keyof typeof ko
```

`src/i18n/en.ts`:

```ts
import type { MsgKey } from './ko'

// 영어 사전. ko의 모든 키를 타입으로 강제 — 누락은 컴파일 에러.
// 값이 { one, other }면 tn()이 개수로 고른다.
type Entry = string | { one: string; other: string }

export const en: Record<MsgKey, Entry> = {
  'common.confirm': 'OK',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.back': 'Back',
  'test.hello': 'Hi, {name}',
  'test.sets': { one: '{n} set', other: '{n} sets' },
}
```

`src/i18n/index.ts`:

```ts
import { ko, type MsgKey } from './ko'
import { en } from './en'

export type { MsgKey }
export type Lang = 'ko' | 'en'

const LANG_KEY = 'health:lang'
const UNIT_KEY = 'health:unit'

export function getLang(): Lang {
  try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ko' } catch { return 'ko' }
}

/** 언어를 고른 적 있는가. 저장소 실패 시 true(선택 화면을 띄우지 않는 쪽이 안전). */
export function hasChosenLang(): boolean {
  try { return localStorage.getItem(LANG_KEY) != null } catch { return true }
}

/** lb를 쓰는 지역(미국·라이베리아·미얀마)인가. 'en-US' 같은 태그에서 지역만 본다. */
export function isLbRegion(tag: string): boolean {
  const m = /-([A-Za-z]{2})(?:-|$)/.exec(tag)
  const region = m ? m[1].toUpperCase() : ''
  return region === 'US' || region === 'LR' || region === 'MM'
}

/** 언어 저장 + 단위가 미정이면 지역으로 자동 결정. 새로고침은 호출부 책임. */
export function chooseLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang)
    if (localStorage.getItem(UNIT_KEY) == null) {
      const lb = lang === 'en' && isLbRegion(navigator.language)
      localStorage.setItem(UNIT_KEY, lb ? 'lb' : 'kg')
    }
  } catch { /* 무시 */ }
}

function interpolate(tpl: string, params?: Record<string, string | number>): string {
  if (!params) return tpl
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] != null ? String(params[k]) : m))
}

/** 현재 언어의 문구. en에 없으면 ko 폴백(빈 화면 방지). */
export function t(key: MsgKey, params?: Record<string, string | number>): string {
  const entry = getLang() === 'en' ? (en[key] ?? ko[key]) : ko[key]
  const tpl = typeof entry === 'string' ? entry : entry.other
  return interpolate(tpl, params)
}

/** 개수 문구. {n}에 count가 자동으로 들어간다. */
export function tn(key: MsgKey, count: number, params?: Record<string, string | number>): string {
  const entry = getLang() === 'en' ? (en[key] ?? ko[key]) : ko[key]
  const tpl = typeof entry === 'string' ? entry : (count === 1 ? entry.one : entry.other)
  return interpolate(tpl, { n: count, ...params })
}
```

`src/main.tsx`: import 아래, 렌더 전에 한 줄 추가:

```ts
import { getLang } from './i18n'
document.documentElement.lang = getLang() // 부트 시 한 번 — 언어 변경은 새로고침이라 이걸로 충분
```

- [ ] **Step 5: 통과 확인** — `npx vitest run src/i18n/i18n.test.ts` → PASS
- [ ] **Step 6: 커밋** — `git add src/i18n src/main.tsx && git commit -m "feat(i18n): 경량 번역 코어 — t/tn·ko 마스터·en 타입 강제·언어/단위 저장"`

---

### Task 2: 무게 단위 헬퍼 (`src/lib/weight.ts`)

**Files:**
- Create: `src/lib/weight.ts`, `src/lib/weight.test.ts`

**Interfaces (Produces):**
- `type WeightUnit = 'kg' | 'lb'`
- `getUnit(): WeightUnit` (미저장=kg) / `saveUnit(u: WeightUnit): void`
- `kgToDisplay(kg: number): number` — kg 모드=소수 2자리 반올림(1.25 스텝 보존), lb 모드=소수 1자리
- `displayToKg(v: number): number` — 현재 단위 입력값→kg(반올림 없이 정확 변환)
- `fmtWeight(kg: number): string` — `"60kg"` / `"132.3lb"` (숫자+단위 붙임, 공백 없음 — 기존 표기 관례)
- `unitLabel(): WeightUnit` — 입력칸 뒤 단위 표기용
- `stepInDisplay(incrementKg: number): number` — kg 모드=그대로, lb 모드=1.25→2.5, 2.5→5, 5→10, 그 외 2.5lb 배수 반올림(최소 2.5)

- [ ] **Step 1: 실패하는 테스트 작성** — `src/lib/weight.test.ts`

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { getUnit, saveUnit, kgToDisplay, displayToKg, fmtWeight, stepInDisplay } from './weight'

describe('무게 단위 헬퍼', () => {
  beforeEach(() => localStorage.clear())

  it('기본 단위는 kg, 저장하면 lb', () => {
    expect(getUnit()).toBe('kg')
    saveUnit('lb')
    expect(getUnit()).toBe('lb')
  })

  it('kg 모드: 표시·입력 무변환(소수 2자리 정리만)', () => {
    expect(kgToDisplay(62.5)).toBe(62.5)
    expect(kgToDisplay(61.234972)).toBe(61.23)
    expect(displayToKg(62.5)).toBe(62.5)
    expect(fmtWeight(60)).toBe('60kg')
  })

  it('lb 모드: 변환·왕복 안정(135lb → kg 저장 → 다시 135lb)', () => {
    saveUnit('lb')
    const kg = displayToKg(135)           // 61.23497...kg — 반올림 없이 저장
    expect(kg).toBeCloseTo(61.23497, 4)
    expect(kgToDisplay(kg)).toBe(135)     // 소수 1자리 반올림으로 왕복 안정
    expect(fmtWeight(60)).toBe('132.3lb') // 60kg = 132.277...lb
  })

  it('lb 스텝 매핑: 1.25→2.5, 2.5→5, 5→10, 그 외 2.5 배수(최소 2.5)', () => {
    saveUnit('lb')
    expect(stepInDisplay(1.25)).toBe(2.5)
    expect(stepInDisplay(2.5)).toBe(5)
    expect(stepInDisplay(5)).toBe(10)
    expect(stepInDisplay(2)).toBe(5)      // 2kg=4.41lb → 5lb
    expect(stepInDisplay(0.5)).toBe(2.5)  // 최소 2.5lb
  })

  it('kg 모드 스텝은 그대로', () => {
    expect(stepInDisplay(1.25)).toBe(1.25)
  })
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/lib/weight.test.ts` → FAIL
- [ ] **Step 3: 구현** — `src/lib/weight.ts`

```ts
// 무게 단위(kg/lb) 표시 계층. 저장은 언제나 kg 캐논 — 여기서는 "보여줄 때"와
// "입력받을 때"만 변환한다. 단위 변경은 저장 후 새로고침이라 캐시 없이 매번 읽는다.
export type WeightUnit = 'kg' | 'lb'

const UNIT_KEY = 'health:unit'
const KG_PER_LB = 0.45359237 // 국제 정의값

export function getUnit(): WeightUnit {
  try { return localStorage.getItem(UNIT_KEY) === 'lb' ? 'lb' : 'kg' } catch { return 'kg' }
}

export function saveUnit(u: WeightUnit): void {
  try { localStorage.setItem(UNIT_KEY, u) } catch { /* 무시 */ }
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round2 = (n: number) => Math.round(n * 100) / 100

/** kg 값 → 현재 단위의 표시 숫자. lb는 1자리, kg는 2자리(1.25 스텝 보존) 반올림. */
export function kgToDisplay(kg: number): number {
  return getUnit() === 'lb' ? round1(kg / KG_PER_LB) : round2(kg)
}

/** 현재 단위의 입력 숫자 → 저장용 kg. 반올림 없이 정확 변환(표시 반올림이 왕복을 보장). */
export function displayToKg(v: number): number {
  return getUnit() === 'lb' ? v * KG_PER_LB : v
}

/** "60kg" / "132.3lb" — 목록·요약 등 문자열 표시용(공백 없이 붙임, 기존 표기 관례). */
export function fmtWeight(kg: number): string {
  return `${kgToDisplay(kg)}${getUnit()}`
}

/** 입력칸 뒤에 붙는 단위 라벨. */
export function unitLabel(): WeightUnit {
  return getUnit()
}

/** 운동별 kg 증량폭 → 현재 단위의 자연스러운 스텝. */
export function stepInDisplay(incrementKg: number): number {
  if (getUnit() === 'kg') return incrementKg
  if (incrementKg === 1.25) return 2.5
  if (incrementKg === 2.5) return 5
  if (incrementKg === 5) return 10
  return Math.max(2.5, Math.round(incrementKg / KG_PER_LB / 2.5) * 2.5)
}
```

- [ ] **Step 4: 통과 확인** — `npx vitest run src/lib/weight.test.ts` → PASS
- [ ] **Step 5: 커밋** — `feat(unit): kg 캐논 + lb 표시 변환 헬퍼(왕복 안정·스텝 매핑)`

---

### Task 3: 첫 실행 언어 선택 화면 + 라우팅 게이트

**Files:**
- Create: `src/screens/LanguageSelect.tsx`, `src/screens/LanguageSelect.test.tsx`
- Modify: `src/App.tsx` (라우트 1줄), `src/components/TabBar.tsx:60` (숨김 경로 추가), `src/screens/Home.tsx:82-83` (게이트 추가), `src/screens/Home.test.tsx` (케이스 추가)

**Interfaces:**
- Consumes: `hasChosenLang`, `chooseLang` (Task 1), `isTourSeen`+`GUIDE_TOUR_ID` (기존)
- Produces: 라우트 `/language`

**설계:** 이 화면은 언어를 고르기 **전**이므로 t()를 쓰지 않고 두 언어를 병기한다(한글 잔여 스캔 allowlist 대상). 기기 언어에 맞는 쪽을 `.on` 스타일로 미리 강조하고, 어느 버튼이든 **한 번 탭 = 저장 + `/guide` 이동**.

- [ ] **Step 1: 실패하는 테스트 작성** — `src/screens/LanguageSelect.test.tsx`

```tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import LanguageSelect from './LanguageSelect'

function renderScreen() {
  return render(
    <MemoryRouter initialEntries={['/language']}>
      <Routes>
        <Route path="/language" element={<LanguageSelect />} />
        <Route path="/guide" element={<div>guide-screen</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('언어 선택 화면', () => {
  beforeEach(() => localStorage.clear())

  it('두 언어 버튼이 보이고, 한국어 폰이면 한국어가 미리 강조된다', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
    renderScreen()
    expect(screen.getByRole('button', { name: /한국어/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /English/ })).toHaveAttribute('aria-pressed', 'false')
    vi.restoreAllMocks()
  })

  it('English 탭 → en 저장 + 가이드로 이동', async () => {
    renderScreen()
    await userEvent.click(screen.getByRole('button', { name: /English/ }))
    expect(localStorage.getItem('health:lang')).toBe('en')
    expect(screen.getByText('guide-screen')).toBeInTheDocument()
  })
})
```

주의: 이 저장소 테스트가 `userEvent`를 안 쓰고 `fireEvent`를 쓴다면(기존 테스트 파일 상단 import를 확인) 같은 방식으로 맞춘다.

- [ ] **Step 2: 실패 확인** — `npx vitest run src/screens/LanguageSelect.test.tsx` → FAIL
- [ ] **Step 3: 화면 구현** — `src/screens/LanguageSelect.tsx`

```tsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { chooseLang, type Lang } from '../i18n'

// 첫 실행(언어 미선택 && 가이드 미열람)에만 뜨는 언어 선택. 언어를 고르기 전이므로
// t()를 쓰지 않고 두 언어를 각자의 언어로 병기한다. 탭 한 번 = 저장 + 가이드로.
const OPTIONS: { lang: Lang; title: string; sub: string }[] = [
  { lang: 'ko', title: '한국어', sub: '한국어로 계속하기' },
  { lang: 'en', title: 'English', sub: 'Continue in English' },
]

export default function LanguageSelect() {
  const navigate = useNavigate()
  // 기기 언어에 맞는 쪽을 미리 강조 — 보통 그 버튼을 그대로 누르면 끝난다.
  const [focus] = useState<Lang>(() => (navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'))

  function pick(lang: Lang) {
    chooseLang(lang)
    navigate('/guide', { replace: true })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 96px)', justifyContent: 'center' }}>
      <img src="/icon-192.png" alt="FitMate" width={56} height={56} style={{ borderRadius: 16, display: 'block', margin: '0 auto 18px' }} />
      <div className="num-font" style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.1em', color: 'var(--accent)', textAlign: 'center', marginBottom: 26 }}>FITMATE</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {OPTIONS.map((o) => (
          <button
            key={o.lang}
            type="button"
            aria-pressed={focus === o.lang}
            onClick={() => pick(o.lang)}
            className="block"
            style={{
              textAlign: 'left', padding: '16px 18px', borderRadius: 14, minHeight: 0,
              background: focus === o.lang ? 'var(--accent-tint)' : '#fff',
              border: `1.5px solid ${focus === o.lang ? 'var(--accent)' : 'var(--border)'}`,
            }}
          >
            <span style={{ display: 'block', fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>{o.title}</span>
            <span style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: 'var(--muted)', marginTop: 2 }}>{o.sub}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: 라우팅 연결**
  - `src/App.tsx`: import 추가 + `<Route path="/guide" …>` 옆에 `<Route path="/language" element={<LanguageSelect />} />`
  - `src/components/TabBar.tsx:60`을 다음으로: `if (pathname === '/guide' || pathname === '/workout' || pathname === '/language') return null`
  - `src/screens/Home.tsx` — 기존 82-83줄

    ```tsx
    const [needGuide] = useState(() => !isTourSeen(GUIDE_TOUR_ID))
    if (needGuide) return <Navigate to="/guide" replace />
    ```

    를 다음으로(언어 게이트가 **먼저**):

    ```tsx
    const [needLang] = useState(() => !hasChosenLang() && !isTourSeen(GUIDE_TOUR_ID))
    const [needGuide] = useState(() => !isTourSeen(GUIDE_TOUR_ID))
    if (needLang) return <Navigate to="/language" replace />
    if (needGuide) return <Navigate to="/guide" replace />
    ```

    import에 `hasChosenLang`(`../i18n`) 추가.

- [ ] **Step 5: Home 게이트 테스트 추가** — `src/screens/Home.test.tsx`에 3케이스 추가. 파일의 기존 렌더 헬퍼가 있으면 그걸 쓰되, 없으면 아래 자립형 렌더를 그대로 쓴다(리다이렉트 목적지를 스텁 라우트로 단언):

```tsx
function renderHomeWithGates() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/language" element={<div>lang-screen</div>} />
        <Route path="/guide" element={<div>guide-screen</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

it('신규 설치(언어 미선택+가이드 미열람) → /language로 보낸다', () => {
  renderHomeWithGates()
  expect(screen.getByText('lang-screen')).toBeInTheDocument()
})
it('기존 사용자(가이드 열람+언어 미선택) → 홈 그대로(한국어)', () => {
  localStorage.setItem('health:tour:app-guide', '1')
  renderHomeWithGates()
  expect(screen.queryByText('lang-screen')).toBeNull()
  expect(screen.queryByText('guide-screen')).toBeNull()
})
it('언어 선택 완료+가이드 미열람 → /guide로 보낸다', () => {
  localStorage.setItem('health:lang', 'en')
  renderHomeWithGates()
  expect(screen.getByText('guide-screen')).toBeInTheDocument()
})
```

각 케이스 앞에서 `localStorage.clear()`(이 파일 beforeEach에 이미 있으면 생략).

- [ ] **Step 6: 통과 확인** — `npx vitest run src/screens/LanguageSelect.test.tsx src/screens/Home.test.tsx` → PASS
- [ ] **Step 7: 커밋** — `feat(i18n): 첫 실행 언어 선택 화면 + 홈 게이트(신규 설치만, 기존 사용자 무변화)`

---

### Task 4: 설정에 언어·단위 항목 + reload 헬퍼

**Files:**
- Modify: `src/lib/refresh.ts` (reloadApp 추가), `src/screens/Settings.tsx:396-411` (앱 섹션), `src/components/icons.tsx` (GlobeIcon·ScaleIcon), `src/i18n/ko.ts`·`en.ts` (키 추가), `src/screens/Settings.test.tsx`

**Interfaces:**
- Consumes: `getLang`·`chooseLang`(Task 1), `getUnit`·`saveUnit`(Task 2), `appConfirm`(기존)
- Produces: `reloadApp(): void` (`src/lib/refresh.ts`) — 테스트에서 mock 가능한 location.reload 래퍼

- [ ] **Step 1: `reloadApp` 추가** — `src/lib/refresh.ts` 끝에:

```ts
/** 언어·단위 변경 후 전체 반영용 새로고침. location.reload를 직접 부르면 테스트에서 막을 수 없어 래핑. */
export function reloadApp(): void {
  location.reload()
}
```

- [ ] **Step 2: 실패하는 테스트 작성** — `src/screens/Settings.test.tsx`에 추가(이 파일의 기존 렌더 헬퍼·AppDialog 확인 패턴을 그대로 따른다):

```tsx
// import * as refresh from '../lib/refresh'  — 모듈 네임스페이스 spy용
// AppDialog는 전역 1개(App.tsx에 마운트)이므로 이 테스트 렌더에도 <AppDialog />를 함께 마운트한다.
it('언어 행: 확인창 승인 → en 저장 + 새로고침', async () => {
  const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
  renderSettings() // 이 파일의 기존 렌더 헬퍼 + <AppDialog /> 동반 마운트
  fireEvent.click(screen.getByText('언어 / Language'))
  fireEvent.click(await screen.findByText('바꾸기')) // appConfirm confirmText
  await waitFor(() => expect(localStorage.getItem('health:lang')).toBe('en'))
  expect(reload).toHaveBeenCalledTimes(1)
})
it('단위 행: 확인창 승인 → lb 저장 + 새로고침', async () => {
  const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
  renderSettings()
  fireEvent.click(screen.getByText('무게 단위'))
  fireEvent.click(await screen.findByText('바꾸기'))
  await waitFor(() => expect(localStorage.getItem('health:unit')).toBe('lb'))
  expect(reload).toHaveBeenCalledTimes(1)
})
it('확인창 취소 → 저장·새로고침 없음', async () => {
  const reload = vi.spyOn(refresh, 'reloadApp').mockImplementation(() => {})
  renderSettings()
  fireEvent.click(screen.getByText('언어 / Language'))
  fireEvent.click(await screen.findByText('취소'))
  await waitFor(() => expect(screen.queryByText('바꾸기')).toBeNull())
  expect(localStorage.getItem('health:lang')).toBeNull()
  expect(reload).not.toHaveBeenCalled()
})
```

클릭 이벤트 방식(fireEvent vs userEvent)과 시트 버튼 셀렉터는 `src/components/AppDialog.test.tsx`의 기존 방식에 맞춘다(위 코드는 fireEvent 기준 초안).

- [ ] **Step 3: 실패 확인** — `npx vitest run src/screens/Settings.test.tsx` → 새 3케이스 FAIL
- [ ] **Step 4: 구현**
  - `src/components/icons.tsx`에 기존 아이콘 스타일(24 viewBox·stroke=currentColor·strokeWidth 2)대로 추가:

    ```tsx
    export function GlobeIcon() {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17-2.5-2.6-2.5-14.4 0-17Z" />
        </svg>
      )
    }
    export function ScaleIcon() {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
          <path d="M12 12l3-3.5M12 12a4.5 4.5 0 0 0-4.5 4.5h9A4.5 4.5 0 0 0 12 12Z" />
        </svg>
      )
    }
    ```

  - 사전 키 추가(ko / en):

    ```
    'settings.language': '언어 / Language'      / 'Language'
    'settings.language.confirm': 'English로 바꿀까요?'  / 'Switch to 한국어?'   ← 값이 "반대 언어"를 가리키게: ko 사전엔 en으로 바꾸는 문구, en 사전엔 ko로 바꾸는 문구
    'settings.language.confirmMsg': '앱을 다시 불러와요. 기록은 그대로예요.' / 'The app will reload. Your data is untouched.'
    'settings.unit': '무게 단위'                / 'Weight unit'
    'settings.unit.confirm': '{unit}(으)로 바꿀까요?' / 'Switch to {unit}?'
    'settings.unit.confirmMsg': '표시만 바뀌어요. 저장된 기록은 그대로예요.' / 'Display only — saved records are untouched.'
    'settings.change': '바꾸기'                 / 'Switch'
    ```

  - `src/screens/Settings.tsx` — "앱" 섹션(`완전 새로고침` 행 **위**)에 두 행 추가 + 핸들러:

    ```tsx
    async function changeLang() {
      const target = getLang() === 'ko' ? 'en' : 'ko'
      if (!(await appConfirm(t('settings.language.confirm'), { message: t('settings.language.confirmMsg'), confirmText: t('settings.change') }))) return
      chooseLang(target)
      reloadApp()
    }
    async function changeUnit() {
      const target = getUnit() === 'kg' ? 'lb' : 'kg'
      if (!(await appConfirm(t('settings.unit.confirm', { unit: target }), { message: t('settings.unit.confirmMsg'), confirmText: t('settings.change') }))) return
      saveUnit(target)
      reloadApp()
    }
    ```

    ```tsx
    <button className="menurow" onClick={() => void changeLang()}>
      <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><GlobeIcon /></span>
      <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.language')}</span>
      <span className="mr-val">{getLang() === 'ko' ? '한국어' : 'English'}</span>
    </button>
    <button className="menurow" onClick={() => void changeUnit()}>
      <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><ScaleIcon /></span>
      <span className="mr-label" style={{ flex: 1, minWidth: 0 }}>{t('settings.unit')}</span>
      <span className="mr-val">{getUnit()}</span>
    </button>
    ```

- [ ] **Step 5: 통과 확인** — `npx vitest run src/screens/Settings.test.tsx` → PASS
- [ ] **Step 6: 커밋** — `feat(i18n): 설정에 언어·무게 단위 항목(확인창 후 새로고침)`

---

### Task 5: 운동 이름 영어 매핑 199개 + `exName`

**Files:**
- Create: `src/data/exerciseNamesEn.ts`, `src/data/exerciseNamesEn.test.ts`

**Interfaces:**
- Consumes: `getLang`(Task 1)
- Produces: `exName(name: string): string` — en 모드+매핑 존재 시 영어, 아니면 원본(사용자 정의 운동 통과). `EXERCISE_NAMES_EN: Record<string, string>`

- [ ] **Step 1: 실패하는 테스트 작성** — `src/data/exerciseNamesEn.test.ts`

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { EXERCISE_NAMES_EN, exName } from './exerciseNamesEn'
import { DEFAULT_EXERCISES } from './defaultExercises'

describe('운동 이름 영어 매핑', () => {
  beforeEach(() => localStorage.clear())

  it('시드 199개 전부 영어 이름이 있다', () => {
    for (const e of DEFAULT_EXERCISES) expect(EXERCISE_NAMES_EN[e.name], `'${e.name}' 매핑 누락`).toBeTruthy()
  })

  it('ko 모드: 원본 그대로', () => {
    expect(exName('벤치프레스')).toBe('벤치프레스')
  })

  it('en 모드: 매핑은 영어, 사용자 정의 운동은 그대로', () => {
    localStorage.setItem('health:lang', 'en')
    expect(exName('벤치프레스')).toBe('Bench Press')
    expect(exName('내가 만든 운동')).toBe('내가 만든 운동')
  })
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/data/exerciseNamesEn.test.ts` → FAIL
- [ ] **Step 3: 구현** — `src/data/exerciseNamesEn.ts`. 아래 표를 **그대로 전부** 옮긴다(부위 주석 포함, defaultExercises.ts와 같은 순서 유지):

```ts
import { getLang } from '../i18n'

// 시드 운동의 표시용 영어 이름. DB의 한국어 이름은 절대 바꾸지 않는다(기록·루틴이 이름으로 연결).
// 사용자 정의 운동은 매핑이 없으므로 입력한 그대로 표시된다.
export const EXERCISE_NAMES_EN: Record<string, string> = {
  // 가슴
  '벤치프레스': 'Bench Press',
  '인클라인 벤치프레스': 'Incline Bench Press',
  '디클라인 벤치프레스': 'Decline Bench Press',
  '덤벨 벤치프레스': 'Dumbbell Bench Press',
  '인클라인 덤벨 프레스': 'Incline Dumbbell Press',
  '디클라인 덤벨 프레스': 'Decline Dumbbell Press',
  '스미스머신 벤치프레스': 'Smith Machine Bench Press',
  '체스트 프레스 머신': 'Chest Press Machine',
  '덤벨 플라이': 'Dumbbell Fly',
  '인클라인 덤벨 플라이': 'Incline Dumbbell Fly',
  '펙덱 플라이': 'Pec Deck Fly',
  '케이블 크로스오버': 'Cable Crossover',
  '로우 케이블 플라이': 'Low Cable Fly',
  '딥스': 'Dips',
  '푸쉬업': 'Push-Up',
  '인클라인 푸쉬업': 'Incline Push-Up',
  '디클라인 푸쉬업': 'Decline Push-Up',
  '와이드 푸쉬업': 'Wide Push-Up',
  '무릎 푸쉬업': 'Knee Push-Up',
  '인클라인 케이블 플라이': 'Incline Cable Fly',
  '하이 케이블 플라이': 'High Cable Fly',
  '스미스머신 인클라인 벤치프레스': 'Smith Machine Incline Bench Press',
  '인클라인 체스트 프레스 머신': 'Incline Chest Press Machine',
  '케이블 체스트 프레스': 'Cable Chest Press',
  '어시스트 딥스': 'Assisted Dips',
  '스벤드 프레스': 'Svend Press',
  '플로어 프레스': 'Floor Press',
  '클로즈그립 푸쉬업': 'Close-Grip Push-Up',
  '아처 푸쉬업': 'Archer Push-Up',
  '스파이더맨 푸쉬업': 'Spiderman Push-Up',
  // 등
  '데드리프트': 'Deadlift',
  '바벨 로우': 'Barbell Row',
  '펜들레이 로우': 'Pendlay Row',
  '덤벨 로우': 'Dumbbell Row',
  '스미스머신 로우': 'Smith Machine Row',
  '티바 로우': 'T-Bar Row',
  '랫풀다운': 'Lat Pulldown',
  '와이드 그립 랫풀다운': 'Wide-Grip Lat Pulldown',
  '클로즈그립 랫풀다운': 'Close-Grip Lat Pulldown',
  '시티드 케이블 로우': 'Seated Cable Row',
  '머신 로우': 'Machine Row',
  '케이블 풀오버': 'Cable Pullover',
  '바벨 슈러그': 'Barbell Shrug',
  '덤벨 슈러그': 'Dumbbell Shrug',
  '백 익스텐션': 'Back Extension',
  '풀업': 'Pull-Up',
  '친업': 'Chin-Up',
  '네거티브 풀업': 'Negative Pull-Up',
  '인버티드 로우': 'Inverted Row',
  '슈퍼맨': 'Superman',
  '원암 케이블 로우': 'One-Arm Cable Row',
  '시티드 머신 로우': 'Seated Machine Row',
  '체스트 서포티드 로우': 'Chest-Supported Row',
  '랜드마인 로우': 'Landmine Row',
  '스트레이트암 풀다운': 'Straight-Arm Pulldown',
  '뉴트럴 그립 랫풀다운': 'Neutral-Grip Lat Pulldown',
  '원암 랫풀다운': 'One-Arm Lat Pulldown',
  '어시스트 풀업': 'Assisted Pull-Up',
  '어시스트 친업': 'Assisted Chin-Up',
  '와이드 그립 풀업': 'Wide-Grip Pull-Up',
  '뉴트럴 그립 풀업': 'Neutral-Grip Pull-Up',
  '케이블 슈러그': 'Cable Shrug',
  '스미스머신 슈러그': 'Smith Machine Shrug',
  '굿모닝': 'Good Morning',
  '덤벨 풀오버': 'Dumbbell Pullover',
  // 어깨
  '오버헤드 프레스(바벨)': 'Overhead Press (Barbell)',
  '밀리터리 프레스': 'Military Press',
  '덤벨 숄더 프레스': 'Dumbbell Shoulder Press',
  '아놀드 프레스': 'Arnold Press',
  '스미스머신 숄더 프레스': 'Smith Machine Shoulder Press',
  '숄더 프레스 머신': 'Shoulder Press Machine',
  '사이드 레터럴 레이즈': 'Side Lateral Raise',
  '케이블 레터럴 레이즈': 'Cable Lateral Raise',
  '머신 레터럴 레이즈': 'Machine Lateral Raise',
  '프론트 레이즈': 'Front Raise',
  '벤트오버 리어 델트 레이즈': 'Bent-Over Rear Delt Raise',
  '리어 델트 펙덱': 'Reverse Pec Deck',
  '페이스풀': 'Face Pull',
  '업라이트 로우': 'Upright Row',
  '파이크 푸쉬업': 'Pike Push-Up',
  '핸드스탠드 푸쉬업': 'Handstand Push-Up',
  '푸시 프레스': 'Push Press',
  '비하인드 넥 프레스': 'Behind-the-Neck Press',
  '랜드마인 프레스': 'Landmine Press',
  '케틀벨 숄더 프레스': 'Kettlebell Shoulder Press',
  '덤벨 업라이트 로우': 'Dumbbell Upright Row',
  '케이블 업라이트 로우': 'Cable Upright Row',
  '덤벨 프론트 레이즈': 'Dumbbell Front Raise',
  '케이블 프론트 레이즈': 'Cable Front Raise',
  '플레이트 프론트 레이즈': 'Plate Front Raise',
  '인클라인 리어 델트 레이즈': 'Incline Rear Delt Raise',
  '케이블 리어 델트 플라이': 'Cable Rear Delt Fly',
  '시티드 사이드 레터럴 레이즈': 'Seated Lateral Raise',
  '리닝 케이블 레터럴 레이즈': 'Leaning Cable Lateral Raise',
  // 이두
  '바벨 컬': 'Barbell Curl',
  'EZ바 컬': 'EZ-Bar Curl',
  '덤벨 컬': 'Dumbbell Curl',
  '해머 컬': 'Hammer Curl',
  '인클라인 덤벨 컬': 'Incline Dumbbell Curl',
  '프리처 컬': 'Preacher Curl',
  '스파이더 컬': 'Spider Curl',
  '컨센트레이션 컬': 'Concentration Curl',
  '케이블 컬': 'Cable Curl',
  '머신 컬': 'Machine Curl',
  '리버스 바벨 컬': 'Reverse Barbell Curl',
  '와이드 그립 바벨 컬': 'Wide-Grip Barbell Curl',
  '케틀벨 컬': 'Kettlebell Curl',
  '리스트 컬': 'Wrist Curl',
  '리버스 리스트 컬': 'Reverse Wrist Curl',
  '덤벨 프리처 컬': 'Dumbbell Preacher Curl',
  '케이블 해머 컬': 'Cable Hammer Curl',
  '머신 프리처 컬': 'Machine Preacher Curl',
  '하이 케이블 컬': 'High Cable Curl',
  // 삼두
  '클로즈그립 벤치프레스': 'Close-Grip Bench Press',
  '라잉 트라이셉스 익스텐션': 'Lying Triceps Extension',
  'EZ바 스컬크러셔': 'EZ-Bar Skull Crusher',
  '오버헤드 덤벨 익스텐션': 'Overhead Dumbbell Extension',
  '트라이셉스 킥백': 'Triceps Kickback',
  '케이블 푸쉬다운': 'Cable Pushdown',
  '로프 푸쉬다운': 'Rope Pushdown',
  '오버헤드 케이블 익스텐션': 'Overhead Cable Extension',
  '딥 머신': 'Dip Machine',
  '벤치 딥스': 'Bench Dips',
  '다이아몬드 푸쉬업': 'Diamond Push-Up',
  '원암 덤벨 익스텐션': 'One-Arm Dumbbell Extension',
  '덤벨 스컬크러셔': 'Dumbbell Skull Crusher',
  '바벨 오버헤드 익스텐션': 'Barbell Overhead Extension',
  '케이블 킥백': 'Cable Kickback',
  '원암 케이블 푸쉬다운': 'One-Arm Cable Pushdown',
  '리버스 그립 푸쉬다운': 'Reverse-Grip Pushdown',
  '트라이셉스 익스텐션 머신': 'Triceps Extension Machine',
  'JM 프레스': 'JM Press',
  '링 딥스': 'Ring Dips',
  // 하체
  '백스쿼트': 'Back Squat',
  '프론트 스쿼트': 'Front Squat',
  '고블릿 스쿼트': 'Goblet Squat',
  '스미스머신 스쿼트': 'Smith Machine Squat',
  '루마니안 데드리프트': 'Romanian Deadlift',
  '런지': 'Lunge',
  '워킹 런지': 'Walking Lunge',
  '불가리안 스플릿 스쿼트': 'Bulgarian Split Squat',
  '힙 쓰러스트': 'Hip Thrust',
  '레그 프레스': 'Leg Press',
  '핵 스쿼트': 'Hack Squat',
  '레그 익스텐션': 'Leg Extension',
  '레그 컬': 'Leg Curl',
  '카프 레이즈': 'Calf Raise',
  '시티드 카프 레이즈': 'Seated Calf Raise',
  '맨몸 스쿼트': 'Bodyweight Squat',
  '점프 스쿼트': 'Jump Squat',
  '맨몸 런지': 'Bodyweight Lunge',
  '글루트 브릿지': 'Glute Bridge',
  '월 싯': 'Wall Sit',
  '스텝업': 'Step-Up',
  '맨몸 카프 레이즈': 'Bodyweight Calf Raise',
  '피스톨 스쿼트': 'Pistol Squat',
  '스모 데드리프트': 'Sumo Deadlift',
  '박스 스쿼트': 'Box Squat',
  '오버헤드 스쿼트': 'Overhead Squat',
  '저처 스쿼트': 'Zercher Squat',
  '펜듈럼 스쿼트': 'Pendulum Squat',
  '벨트 스쿼트': 'Belt Squat',
  '시시 스쿼트': 'Sissy Squat',
  '사이드 런지': 'Side Lunge',
  '리버스 런지': 'Reverse Lunge',
  '덤벨 런지': 'Dumbbell Lunge',
  '덤벨 스텝업': 'Dumbbell Step-Up',
  '덤벨 루마니안 데드리프트': 'Dumbbell Romanian Deadlift',
  '스티프 레그 데드리프트': 'Stiff-Leg Deadlift',
  '케틀벨 스윙': 'Kettlebell Swing',
  '싱글 레그 레그 프레스': 'Single-Leg Leg Press',
  '라잉 레그 컬': 'Lying Leg Curl',
  '시티드 레그 컬': 'Seated Leg Curl',
  '어덕션 머신': 'Adduction Machine',
  '어브덕션 머신': 'Abduction Machine',
  // 복근
  '플랭크': 'Plank',
  '사이드 플랭크': 'Side Plank',
  '크런치': 'Crunch',
  '싯업': 'Sit-Up',
  '레그 레이즈': 'Leg Raise',
  '행잉 레그 레이즈': 'Hanging Leg Raise',
  '마운틴 클라이머': 'Mountain Climber',
  '러시안 트위스트': 'Russian Twist',
  '바이시클 크런치': 'Bicycle Crunch',
  'V업': 'V-Up',
  '할로우 홀드': 'Hollow Hold',
  '케이블 크런치': 'Cable Crunch',
  '리버스 크런치': 'Reverse Crunch',
  '디클라인 싯업': 'Decline Sit-Up',
  '플러터 킥': 'Flutter Kick',
  '데드버그': 'Dead Bug',
  '토즈 투 바': 'Toes to Bar',
  '행잉 니레이즈': 'Hanging Knee Raise',
  '앱 롤아웃': 'Ab Rollout',
  '덤벨 사이드 벤드': 'Dumbbell Side Bend',
  '앱 크런치 머신': 'Ab Crunch Machine',
  '케이블 우드촙': 'Cable Woodchop',
  '케이블 트위스트': 'Cable Twist',
  '케이블 사이드 벤드': 'Cable Side Bend',
}

/** 화면 표시용 운동 이름. en 모드+매핑 있으면 영어, 그 외(사용자 정의 포함) 원본. */
export function exName(name: string): string {
  return getLang() === 'en' ? (EXERCISE_NAMES_EN[name] ?? name) : name
}
```

- [ ] **Step 4: 통과 확인** — `npx vitest run src/data/exerciseNamesEn.test.ts` → PASS. 누락이 나오면 defaultExercises.ts의 해당 이름을 보고 표에 추가한다(이름 오타 금지 — 시드와 글자 단위로 동일해야 함).
- [ ] **Step 5: 커밋** — `feat(i18n): 시드 운동 199개 영어 이름 매핑 + exName 표시 헬퍼`

---

### Task 6: 부위·장비·목표 라벨 + ExercisePicker 표시·검색

**Files:**
- Create: `src/i18n/labels.ts`, `src/i18n/labels.test.ts`
- Modify: `src/components/ExercisePicker.tsx`, `src/data/exerciseInfo.ts`(EN 맵 추가), `src/components/ExercisePicker.test.tsx`(en 검색 케이스 추가)

**Interfaces:**
- Consumes: `getLang`·`t`(Task 1), `exName`(Task 5), `MUSCLES`·`EQUIPMENT_LABELS`·`TRAINING_GOAL_LABELS`(기존 types.ts — **수정하지 않음**, 저장값·타입 유지)
- Produces:
  - `muscleLabel(m: Muscle): string` — ko=그대로('가슴'), en=Chest/Back/Shoulders/Biceps/Triceps/Legs/Abs
  - `equipLabel(e: Equipment): string` — ko=EQUIPMENT_LABELS 그대로, en=Free Weight/Machine/Bodyweight
  - `goalLabel(g: TrainingGoal): string`·`goalHint(g: TrainingGoal): string` — TRAINING_GOAL_LABELS의 표시 래퍼
  - `exInfo(name: string): string | undefined` — 픽커 보조설명(exerciseInfo)의 언어별 조회

- [ ] **Step 1: 실패하는 테스트 작성** — `src/i18n/labels.test.ts`

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { muscleLabel, equipLabel } from './labels'
import { MUSCLES, EQUIPMENTS } from '../types'

describe('부위·장비 라벨', () => {
  beforeEach(() => localStorage.clear())
  it('ko: 저장값 그대로', () => {
    expect(muscleLabel('가슴')).toBe('가슴')
    expect(equipLabel('freeweight')).toBe('프리웨이트')
  })
  it('en: 전 부위·전 장비 매핑 존재', () => {
    localStorage.setItem('health:lang', 'en')
    for (const m of MUSCLES) expect(muscleLabel(m)).toMatch(/^[A-Za-z ]+$/)
    for (const e of EQUIPMENTS) expect(equipLabel(e)).toMatch(/^[A-Za-z ]+$/)
    expect(muscleLabel('가슴')).toBe('Chest')
  })
})
```

- [ ] **Step 2: 실패 확인** 후 **구현** — `src/i18n/labels.ts`

```ts
import type { Equipment, Muscle, TrainingGoal } from '../types'
import { EQUIPMENT_LABELS, TRAINING_GOAL_LABELS } from '../types'
import { getLang, t } from './index'

// 저장값(한국어 부위명·영문 장비 코드)은 그대로 두고 표시만 바꾸는 라벨 계층.
const MUSCLE_EN: Record<Muscle, string> = {
  '가슴': 'Chest', '등': 'Back', '어깨': 'Shoulders', '이두': 'Biceps',
  '삼두': 'Triceps', '하체': 'Legs', '복근': 'Abs',
}
const EQUIP_EN: Record<Equipment, string> = {
  freeweight: 'Free Weight', machine: 'Machine', bodyweight: 'Bodyweight',
}

export function muscleLabel(m: Muscle): string {
  return getLang() === 'en' ? MUSCLE_EN[m] : m
}
export function equipLabel(e: Equipment): string {
  return getLang() === 'en' ? EQUIP_EN[e] : EQUIPMENT_LABELS[e]
}
// 훈련 목표 라벨·힌트 — 키는 Task 12에서 설정 화면 스윕 때 ko/en 사전에 추가된다.
export function goalLabel(g: TrainingGoal): string {
  return getLang() === 'en'
    ? ({ strength: 'Strength', hypertrophy: 'Muscle Growth', endurance: 'Endurance' } as const)[g]
    : TRAINING_GOAL_LABELS[g].label
}
export function goalHint(g: TrainingGoal): string {
  return getLang() === 'en'
    ? ({ strength: 'Heavy weight · few reps', hypertrophy: 'Moderate weight · 8–12 reps', endurance: 'Light weight · many reps' } as const)[g]
    : TRAINING_GOAL_LABELS[g].hint
}
export { t } // 편의 재수출 금지 — 이 줄은 넣지 말 것(각 파일이 ../i18n에서 직접 import)
```

마지막 줄 주석대로 `export { t }`는 **작성하지 않는다**(잘못된 예시 방지용 명시).

- [ ] **Step 3: `exerciseInfo.ts`에 EN 추가** — 파일을 열어 `EXERCISE_INFO`의 모든 키를 그대로 복제한 `EXERCISE_INFO_EN: Record<string, string>`을 만들고 각 한국어 보조설명을 자연스러운 영어 한 줄로 번역한다(예: 자극 부위·팁 설명체 유지). 같은 파일에 조회 헬퍼 추가:

```ts
import { getLang } from '../i18n'
/** 픽커 보조설명. en 번역이 없으면 숨기는 대신 ko를 보여준다(정보 손실 방지). */
export function exInfo(name: string): string | undefined {
  if (getLang() === 'en') return EXERCISE_INFO_EN[name] ?? EXERCISE_INFO[name]
  return EXERCISE_INFO[name]
}
```

완전성 테스트를 `labels.test.ts`에 추가: `Object.keys(EXERCISE_INFO)` 전부가 `EXERCISE_INFO_EN`에 존재.

- [ ] **Step 4: ExercisePicker 적용** — `src/components/ExercisePicker.tsx`:
  - 46-54줄 results 필터의 `matchesQuery(e.name, q)`를 `(matchesQuery(e.name, q) || exName(e.name).toLowerCase().includes(q.trim().toLowerCase()))`로 — 영어 이름 부분일치 추가, 한국어·초성 검색은 그대로.
  - 표시: 143줄 `{e.name}` → `{exName(e.name)}`, 144줄 `{e.muscle} · {EQUIPMENT_LABELS[e.equipment]}` → `{muscleLabel(e.muscle)} · {equipLabel(e.equipment)}`, 146줄 `EXERCISE_INFO[e.name]` 2곳 → `exInfo(e.name)`.
  - 칩·셀렉트: 124줄 `{m}` → `{muscleLabel(m)}`, 94·132줄 `EQUIPMENT_LABELS[eq]` → `equipLabel(eq)`, 89줄 option `{m}` → `{muscleLabel(m)}`(value는 저장값 m 유지).
  - 문구 → t() 키 추가: `picker.title`('운동 고르기'/'Pick an exercise'), `picker.search.placeholder`('운동 이름 검색 (예: 벤치, ㅂㅊ)'/'Search exercises (e.g. bench)'), `picker.all`('전체'/'All'), `picker.allEquip`('전체 장비'/'All equipment'), `picker.empty.filtered`·`picker.empty.query`·`picker.empty.initial`(155-160줄 3분기), `picker.create.title`('직접 추가'/'Add your own'), `picker.create.name`('운동 이름'/'Exercise name'), `picker.create.namePh`('예: 케이블 플라이'/'e.g. Cable Fly'), `picker.create.muscle`('부위'/'Muscle'), `picker.create.equip`('장비'/'Equipment'), `picker.create.submit`('추가하고 담기'/'Add & select'), `picker.create.cta`('+ "{q}" 직접 추가'/'+ Add "{q}"'), `picker.create.ctaEmpty`('+ 목록에 없는 운동 직접 추가'/"+ Add an exercise that's not listed"), `common.back`·`common.close` 재사용, aria('운동 검색', '부위 필터', '장비 필터')도 키로.
- [ ] **Step 5: en 검색 테스트 추가** — `src/components/ExercisePicker.test.tsx`에: en 모드에서 "bench" 검색 → 'Bench Press' 노출, 'ㅂㅊ' 초성도 여전히 동작(ko 모드) 케이스. 기존 케이스는 ko 기본값이라 무수정 통과해야 한다.
- [ ] **Step 6: 통과 확인** — `npx vitest run src/i18n/labels.test.ts src/components/ExercisePicker.test.tsx`
- [ ] **Step 7: 커밋** — `feat(i18n): 부위·장비·목표 라벨 + 픽커 영어 표시·검색`

---

### Task 7: 날짜 포맷 + historyView 표시 문자열

**Files:**
- Create: `src/lib/dateFmt.ts`, `src/lib/dateFmt.test.ts`
- Modify: `src/logic/historyView.ts`, `src/logic/historyView.test.ts`(en 케이스 추가)

**Interfaces:**
- Consumes: `getLang`·`t`·`tn`(Task 1), `fmtWeight`(Task 2), `exName`(Task 5)
- Produces (`src/lib/dateFmt.ts`):
  - `dowLabel(dayIndex: number): string` — 0=일요일. ko '일'…'토' / en 'Sun'…'Sat'
  - `monthDayLabel(dateKey: string): string` — 'YYYY-MM-DD' → '8월 11일' / 'Aug 11'
  - `shortMonthDay(dateKey: string): string` — '8/11' (언어 공통)
  - `monthTitle(year: number, month0: number): string` — '2026년 8월' / 'August 2026' (month0=0-based)
- historyView 산출물의 **필드명·타입은 전부 유지**(화면 쪽 무수정) — 값만 언어를 따른다.

- [ ] **Step 1: 실패하는 테스트 작성** — `src/lib/dateFmt.test.ts`: ko 기본('8월 11일', '일', '2026년 8월') / en 세팅 후('Aug 11', 'Sun', 'August 2026') / shortMonthDay 공통('8/11') 각각 단언.
- [ ] **Step 2: 실패 확인** 후 **구현**:

```ts
import { getLang } from '../i18n'

// 언어 인지 날짜 표기. dateKey는 'YYYY-MM-DD'(historyView·calendar 공통 형식).
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토']
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MON_EN_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function dowLabel(dayIndex: number): string {
  return (getLang() === 'en' ? DOW_EN : DOW_KO)[dayIndex]
}
export function monthDayLabel(dateKey: string): string {
  const m = +dateKey.slice(5, 7), d = +dateKey.slice(8, 10)
  return getLang() === 'en' ? `${MON_EN[m - 1]} ${d}` : `${m}월 ${d}일`
}
export function shortMonthDay(dateKey: string): string {
  return `${+dateKey.slice(5, 7)}/${+dateKey.slice(8, 10)}`
}
export function monthTitle(year: number, month0: number): string {
  return getLang() === 'en' ? `${MON_EN_FULL[month0]} ${year}` : `${year}년 ${month0 + 1}월`
}
```

- [ ] **Step 3: historyView 이관** — `src/logic/historyView.ts`:
  - 43·49-51줄의 `DOW`·`dowKr`·`monthDayLabel`·`shortMonthDay` 자체 정의를 지우고 `dateFmt`에서 import로 교체. `dowKr`는 시그니처가 dateKey 기준이므로 `export function dowKr(dateKey: string): string { return dowLabel(parseKey(dateKey).getDay()) }`로 유지(호출부 무수정). 이름 변경 금지.
  - 표시 문자열을 언어 인지로: 61줄 `'운동 기록'`→`t('history.title.fallback')`, `'운동'`→`t('history.exercise.fallback')`, 63줄 `외 ${more}건`→`tn('history.title.more', more, { name })`(ko `'{name} 외 {n}건'` / en `{ one: '{name} +1 more', other: '{name} +{n} more' }` — 호출부는 `return more > 0 ? tn(...) : name`), 133·138-145줄 delta(`'첫 기록'`→`t('history.delta.first')`, `'유지'`→`t('history.delta.flat')`, `▲ +${diff}kg`→`` `▲ +${fmtWeight(diff)}` `` — fmtWeight가 단위까지 붙임, 횟수는 `tn('unit.repsN', dr)` ko `'{n}회'` / en `{one:'{n} rep',other:'{n} reps'}`), 160-161줄 chips(`'맨몸'`→`t('common.bodyweight')`, `${x.weight}kg`→`fmtWeight(x.weight)`, `${x.reps}회`→`tn('unit.repsN', x.reps)`), 169줄 best 동일 치환, 194줄 wLabel `'맨몸'`→`t('common.bodyweight')`, 그리고 무게 숫자 자체(194줄 `${p.weight}`)는 `String(kgToDisplay(p.weight))`로.
  - 127줄 `name`(운동 이름)은 **여기서 exName을 적용하지 않는다** — 화면 렌더 쪽(Task 9)에서 exName 처리(정렬·검색 로직과 분리 유지). 대신 이 결정을 파일 주석으로 남긴다.
  - `Period` 타입('1개월' 등)은 저장·비교 값이므로 그대로 두고, 표시용 `periodLabel(p: Period): string`을 historyView에 추가(en: '1M'/'3M'/'6M'/'All' — t() 키 `history.period.*`).
- [ ] **Step 4: 테스트** — historyView.test.ts 기존 케이스는 ko라 통과 유지. en 케이스 추가: en 세팅 후 `sessionTitle` more 분기('Bench Press +2 more'는 아님 — name은 ko 캐논이므로 `'벤치프레스 +2 more'`), delta `'▲ +5.5lb'`(unit lb 세팅 시), chips `'132.3lb'`. `npx vitest run src/lib/dateFmt.test.ts src/logic/historyView.test.ts`
- [ ] **Step 5: 커밋** — `feat(i18n): 언어 인지 날짜 포맷 + 기록 로직 표시 문자열 이관`

---

## 문구 스윕 공통 레시피 (Task 8~13에서 반복 적용)

각 스윕 태스크는 대상 파일마다 아래 4단계를 수행한다:

1. **추출**: 파일 안 사용자 노출 한국어(JSX 텍스트·placeholder·aria-label·appConfirm/appAlert 인자·버튼 라벨·에러 메시지)를 전부 찾는다: `rg -n "[가-힣]" <파일>`. **주석은 제외**(그대로 둔다).
2. **키 등록**: `ko.ts`에 `'<접두>.<의미>': '<원문 그대로>'` 추가 → `en.ts`에 번역 추가(개수 문구는 `{one, other}`). 원문을 한 글자도 바꾸지 않는다(기존 테스트가 문구를 단언함).
3. **치환**: 호출부를 `t('키')`/`tn('키', n)`으로. 무게 표시는 `fmtWeight`/`kgToDisplay`+`unitLabel`, 무게 입력은 `displayToKg`, 스텝은 `stepInDisplay`, 운동 이름 표시는 `exName`, 부위·장비는 `muscleLabel`/`equipLabel`, 날짜는 `dateFmt`. **문구가 아니라 데이터·비교값으로 남아야 하는 한국어 줄**(예: `Period = '1개월'` 유니온, 상수 배열)은 줄 끝에 `// i18n-ok` 주석을 달아 잔여 스캔(Task 15)에서 면제시킨다 — 표시용 라벨 함수가 따로 있는 경우에만 허용.
   또 하나: **모듈 최상단 상수 배열/객체에 문구가 든 경우**(Guide.tsx의 FLOW 등)는 t()를 모듈 레벨에서 부르지 말고 배열을 함수로 바꾸거나 렌더 안으로 옮긴다(Global Constraint 5).
4. **검증**: 해당 화면 테스트 실행(ko 기본이라 무수정 통과가 원칙 — 깨지면 문구가 바뀐 것이니 ko.ts 원문을 교정) + `rg -n "[가-힣]" <파일>` 재실행으로 주석 외 잔여 0 확인.

**작업 예시** (CompletedSetRow.tsx 실제 코드 기준):

```tsx
// 전: <span className="setrow-label skip">건너뜀</span>
// 후: <span className="setrow-label skip">{t('set.skipped')}</span>            // ko '건너뜀' / en 'Skipped'

// 전: {set.drops.map((d) => `${d.weight}kg×${d.reps}`).join(' → ')}
// 후: {set.drops.map((d) => `${fmtWeight(d.weight)}×${d.reps}`).join(' → ')}

// 전: <NumberField decimal value={set.weight} onChange={(n) => onEdit(n, set.reps)} … /><span className="u">kg</span>
// 후: <NumberField decimal value={kgToDisplay(set.weight)} onChange={(n) => onEdit(displayToKg(n), set.reps)} … /><span className="u">{unitLabel()}</span>
//     (reps 쪽 onEdit의 set.weight 전달은 kg 캐논 그대로 — 변환은 표시·입력 두 지점뿐)

// 전: aria-label={`${index + 1}세트 무게`}
// 후: aria-label={t('set.aria.weight', { n: index + 1 })}                      // ko '{n}세트 무게' / en 'Set {n} weight'
```

**키 접두 규칙**: `workout.*`(운동 중) `set.*`(세트 행) `routine.*` `rec.*`(추천) `history.*` `stats.*` `body.*` `home.*` `grit.*` `suggest.*`(무게 제안) `settings.*` `backup.*` `drive.*` `guide.*` `import.*` `notif.*`(알림) `banner.*` `dialog.*` `unit.*` `common.*`. 같은 문구가 3곳 이상이면 `common.*`으로.

---

### Task 8: 스윕 — 운동 플로우

**Files (Modify):** `src/screens/Workout.tsx`(한국어 206줄 — 최대), `src/components/CompletedSetRow.tsx`, `src/components/UpcomingSetRow.tsx`, `src/components/Stepper.tsx`(aria '줄이기/늘리기'), `src/components/NumberField.tsx`, `src/components/ExerciseMemo.tsx`, `src/components/RestTimerBar.tsx`, `src/components/StartSuggestModal.tsx`, `src/components/FinishCard.tsx`, `src/components/GritCelebration.tsx`, `src/lib/duration.ts`, `src/lib/setSummary.ts`, `src/lib/activeWorkout.ts`, `src/hooks/useElapsed.ts` + `ko.ts`/`en.ts`

**Interfaces:** Consumes Task 1·2·5·6 전부. 신규 export 없음.

- [ ] **Step 1**: 위 레시피로 파일별 추출→키 등록→치환. Workout.tsx가 크므로 화면 안 영역(헤더/운동 탭/세트 카드/전환 시트/⋯메뉴/완료 배너) 단위로 나눠 진행하고 영역마다 `npx vitest run src/screens/Workout.test.tsx`로 즉시 확인한다.
- [ ] **Step 2**: 무게 지점 통합 — Workout.tsx의 무게 Stepper는 `value={kgToDisplay(kg값)}` `step={stepInDisplay(ex.incrementKg)}` `unit={unitLabel()}` `onChange={(n) => 저장(displayToKg(n))}` 패턴으로. 횟수·세트 Stepper는 무변환. `rg -n "kg" src/screens/Workout.tsx`로 전 지점 확인(단, "background" 매치는 무시).
- [ ] **Step 3**: 특이사항 — ① 운동 이름 렌더 전부 `exName` 경유(운동 탭·카드 제목·전환 시트 목록). ② 코치마크/안내 문구는 **실제 동작 서술과 일치**해야 하므로 en 번역도 동작을 정확히 묘사("Tap ✓ to finish the set" 등). ③ `.stepper.big.fit` 클래스 로직은 건드리지 않는다(문구만). ④ GritCelebration의 "+N" 칩·카운트업 숫자는 언어 무관, 문구만 키로.
- [ ] **Step 4**: 검증 — `npx vitest run src/screens/Workout.test.tsx src/components` 관련 테스트 전부 + 파일별 잔여 한국어(주석 제외) 0.
- [ ] **Step 5: 커밋** — `feat(i18n): 운동 플로우 문구·무게 표시 이관(운동 중 화면·세트 행·타이머)`

---

### Task 9: 스윕 — 기록·통계·신체

**Files (Modify):** `src/screens/History.tsx`(70줄), `src/components/HistoryDetailSheet.tsx`, `src/logic/calendar.ts`, `src/screens/Stats.tsx`, `src/screens/Trend.tsx`, `src/screens/BodyInfo.tsx`, `src/components/BodyCompPrompt.tsx`, `src/components/RecommendBodyLogToggles.tsx` + 사전

- [ ] **Step 1**: 레시피 적용. 특이사항:
  - History 달력의 요일 헤더·월 제목은 `dowLabel`/`monthTitle`(Task 7) 사용. 운동별 탭 카드 이름은 `exName(group.name)`, 부위별 탭은 `muscleLabel(group.muscle)`, 기간 칩은 `periodLabel(p)`.
  - Trend/Stats 차트의 무게 축·라벨은 `kgToDisplay` 숫자 + 필요한 곳에 `unitLabel()`. 볼륨 숫자는 kg 기반 그대로(定義 변경 금지 — 볼륨 단위 표기가 있으면 `unitLabel()`로 표기만).
  - BodyInfo(체중·골격근량 kg 입력)는 `kgToDisplay`/`displayToKg`/`unitLabel` 적용, 체지방률 %는 무변환.
  - 운동 이름 기준으로 **정렬**하는 UI가 있으면 en 모드에선 `exName` 결과 기준으로 정렬한다(스펙 §4 — 없으면 넘어감).
- [ ] **Step 2**: 검증 — `npx vitest run src/screens/History.test.tsx src/components/HistoryDetailSheet.test.tsx src/logic/calendar.test.ts` + 잔여 스캔.
- [ ] **Step 3: 커밋** — `feat(i18n): 기록·통계·신체 화면 문구·단위 표시 이관`

---

### Task 10: 스윕 — 홈·그릿·무게 제안 로직

**Files (Modify):** `src/screens/Home.tsx`(55줄), `src/components/GritCard.tsx`, `src/screens/Grit.tsx`, `src/logic/grit.ts`(문구 부분), `src/logic/homeStats.ts`, `src/logic/stats.ts`, `src/logic/suggest.ts`(33줄), `src/logic/progression.ts`(41줄), `src/logic/suggestionConstants.ts`(37줄), `src/logic/prescription.ts`, `src/logic/startSuggestions.ts`, `src/logic/recDecline.ts`, `src/logic/oneRepMax.ts`, `src/logic/detraining.ts`, `src/logic/bodyEstimate.ts`, `src/lib/gritBackfill.ts` + 사전

- [ ] **Step 1**: 레시피 적용. 특이사항:
  - 로직 파일의 한국어 대부분은 주석(그대로 둠) — **반환 문자열만** 이관. `rg -n "return .*[가-힣]|'[가-힣]" src/logic/suggest.ts` 식으로 반환·리터럴만 짚는다.
  - 제안 문구 속 무게(`+2.5kg` 등)는 `fmtWeight` 경유 — 제안 **계산**은 kg 그대로(Global Constraint 2), 문구만 변환.
  - 그릿 문구(불타는 표시·상승 연출 문구·빈 상태 3분기 — ISSUE-007 회귀 테스트 있음)는 원문 그대로 키로 옮겨 ko 테스트를 깨지 않는다.
- [ ] **Step 2**: 검증 — `npx vitest run src/screens/Home.test.tsx src/screens/Grit.test.tsx src/screens/Grit.regression-1.test.tsx src/logic/grit.test.ts src/logic/suggest.test.ts src/logic/progression.test.ts src/logic/startSuggestions.test.ts` + 잔여 스캔.
- [ ] **Step 3: 커밋** — `feat(i18n): 홈·그릿·무게 제안 문구 이관(계산은 kg 캐논 유지)`

---

### Task 11: 스윕 — 루틴·추천·데모

**Files (Modify):** `src/screens/Routines.tsx`, `src/screens/RoutineEdit.tsx`(86줄), `src/screens/Recommended.tsx`, `src/data/recommendedRoutines.ts`, `src/screens/Session.tsx`(데모 전용 화면), `src/lib/demo.ts`, `src/repo.ts`(UI 문자열만), `src/types.ts`(UI 문자열만 — 타입·저장값 불변) + 사전

- [ ] **Step 1**: 레시피 적용. RoutineEdit의 무게·증량폭 입력은 Task 8과 같은 `kgToDisplay`/`displayToKg`/`stepInDisplay`/`unitLabel` 패턴.
- [ ] **Step 2**: 추천 루틴 EN — `recommendedRoutines.ts`의 `RecommendedRoutine`에 `bodybuilderEn: string`·`taglineEn: string`·`routineNameEn: string` 필드를 추가하고 10명 전부 채운다(아놀드 슈워제네거=Arnold Schwarzenegger, 로니 콜먼=Ronnie Coleman, 톰 플라츠=Tom Platz, 도리안 예이츠=Dorian Yates, 제이 커틀러=Jay Cutler, 필 히스=Phil Heath, 크리스 범스테드=Chris Bumstead, 프랭크 제인=Frank Zane, 리 헤이니=Lee Haney, 박재훈=Jaehoon Park; 루틴명 예 '아놀드 · 가슴/등'→'Arnold · Chest/Back'; tagline은 의미 번역). Recommended.tsx 렌더에서 언어에 따라 En 필드 선택.
  - **⚠ 핵심 함정**: 루틴 적용 시 **운동(exercises)의 name은 한국어 캐논 그대로** 넘겨야 한다 — 카탈로그 이름 매칭이 깨지면 중복 운동이 생긴다. 언어에 따라 바꾸는 건 **루틴 이름(사용자 소유 라벨) 하나뿐**: 적용 시점에 `getLang()==='en' ? r.routineNameEn : r.routine.name`. 기존 테스트(카탈로그 이름 일치 검증)가 지켜준다.
- [ ] **Step 3**: 데모 EN — `demo.ts`: `DEMO_ROUTINE_NAME`(ko 상수)을 유지하고 `DEMO_ROUTINE_NAME_EN = '🧪 Demo Routine (auto-deleted)'`를 추가. 생성 시 `getLang()`에 따라 이름 선택, `cleanupOrphanDemos`의 필터는 **두 이름 모두** 잡도록 `[DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN].includes(r.name)`으로. note `'체험용 기록'`→생성 시점 t(). 데모 운동 name('벤치프레스')은 캐논 유지(Step 2와 같은 이유).
- [ ] **Step 4**: 검증 — `npx vitest run src/screens/Routines.test.tsx src/screens/RoutineEdit.test.tsx src/screens/Session.test.tsx src/lib/demo.test.ts src/data/recommendedRoutines.test.ts` + 잔여 스캔.
- [ ] **Step 5: 커밋** — `feat(i18n): 루틴·추천(보디빌더 EN)·데모 이관 — 운동 이름은 캐논 유지`

---

### Task 12: 스윕 — 설정·백업·다이얼로그

**Files (Modify):** `src/screens/Settings.tsx` 잔여 전체(93줄), `src/lib/dialog.ts`(기본 버튼 '확인'·'취소'), `src/components/AppDialog.tsx`, `src/components/BackupNudge.tsx`, `src/logic/backup.ts`, `src/logic/backupPolicy.ts`, `src/logic/backupEnvelope.ts`, `src/lib/backupStatus.ts`, `src/lib/backupRun.ts`, `src/lib/driveBackup.ts`, `src/lib/driveApi.ts`, `src/lib/googleAuth.ts`, `src/lib/exportFile.ts`, `src/lib/localSnapshot.ts`, `src/lib/importSnapshot.ts`, `src/lib/refresh.ts`, `src/screens/Guide.tsx`의 초기설정 토글 공용 컴포넌트가 아닌 Settings 소속 문구 + 사전

- [ ] **Step 1**: 레시피 적용. 특이사항:
  - `dialog.ts`의 기본 버튼 라벨은 **호출 시점** `t('common.confirm')`/`t('common.cancel')`(Global Constraint 5 — 모듈 상수 금지).
  - `backupAgeLabel`·`driveIssueMessage` 등 상태→문구 함수는 반환만 t()로.
  - Settings의 훈련 목표 세그먼트: `TRAINING_GOAL_LABELS[g].label`→`goalLabel(g)`, `GOAL_DETAIL`은 t() 키 3개(`'72% · 10회'`→en `'72% · 10 reps'`).
  - 에러 메시지(`parseBackup` throw 등)도 사용자 노출이므로 키로.
- [ ] **Step 2**: 검증 — `npx vitest run src/screens/Settings.test.tsx src/screens/Settings.regression-1.test.tsx src/logic/backup.test.ts src/logic/backupPolicy.test.ts src/components/BackupNudge.test.tsx src/components/AppDialog.test.tsx` + 잔여 스캔.
- [ ] **Step 3: 커밋** — `feat(i18n): 설정·백업·확인창 문구 이관`

---

### Task 13: 스윕 — 가이드·가져오기·알림·배너

**Files (Modify):** `src/screens/Guide.tsx`(21줄 — FLOW 배열·칩·버튼), `src/components/CoachMarks.tsx`(셸 문구), 각 화면의 코치마크 스텝 정의(`src/lib/tour.ts` 사용처 — Workout·History 등에 이미 Task 8·9에서 처리됐는지 `rg -l "CoachMarks" src/screens`로 확인해 잔여만), `src/screens/ImportRoutine.tsx`, `src/screens/ImportRoutineGuide.tsx`(37줄), `src/logic/routineImport.ts`(95줄 `ROUTINE_IMPORT_PROMPT` + 에러 메시지), `src/lib/notify.ts`(31-32줄), `src/lib/restTimerNative.ts`(7-8줄 상수→함수), `src/components/OverlayPermissionBanner.tsx`, `src/components/RestPermissionBanner.tsx`, `src/components/icons.tsx`(aria만), `src/lib/sound.ts` + 사전

- [ ] **Step 1**: 레시피 적용. `restTimerNative.ts`는 Global Constraint 5의 대표 사례:

```ts
// 전: const REST_NOTIF_TITLE = '휴식 끝! 💪'
// 후: const restNotifTitle = () => t('notif.restDone.title')   // ko '휴식 끝! 💪' / en 'Rest over! 💪'
//     쓰는 곳(schedule 함수 안)에서 restNotifTitle() 호출
```

- [ ] **Step 2**: AI 프롬프트 EN — `routineImport.ts`에 `ROUTINE_IMPORT_PROMPT_EN`을 추가한다. **JSON 스키마·필드명·규칙 항목 수는 ko 프롬프트와 1:1 동일**해야 한다(파서 공용). ko 원문(95줄~)을 옆에 두고 규칙·형식 블록을 그대로 영어로 옮기되, muscle 값 설명은 "muscle must be one of: 가슴, 등, 어깨, 이두, 삼두, 하체, 복근 (Korean labels — copy exactly)"처럼 **한국어 저장값을 그대로 쓰라고 명시**한다(파서·카탈로그 매칭이 한국어 기준). `ImportRoutine.tsx`에서 `getLang()`에 따라 프롬프트 선택. 복사 버튼·안내 문구는 t().
- [ ] **Step 3**: `ImportRoutineGuide.tsx` 문구 t() 이관. 스크린샷 이미지는 여기서 바꾸지 않는다(Task 16에서 영어 UI 완성 후 재촬영·교체 — 이미지 경로에 언어 분기만 준비: `guideImg(n)` 헬퍼로 `…-en.png` 선택, en 파일이 없는 동안은 ko 파일로 폴백).
- [ ] **Step 4**: 검증 — `npx vitest run src/screens/Guide.test.tsx src/logic/routineImport.test.ts src/components/CoachMarks.test.tsx src/components/OverlayPermissionBanner.test.tsx src/components/RestPermissionBanner.test.tsx src/lib/restTimerNative.test.ts` + 잔여 스캔.
- [ ] **Step 5: 커밋** — `feat(i18n): 가이드·AI 가져오기(EN 프롬프트)·알림·배너 이관`

---

### Task 14: Android 오버레이 문구를 JS에서 전달

**Files:**
- Modify: `src/lib/restOverlayNative.ts`(인터페이스·start 호출), `android/app/src/main/java/com/lumomate/fitmate/RestOverlayPlugin.java:34-43`, `android/app/src/main/java/com/lumomate/fitmate/RestOverlayService.java:60-77`, `src/lib/restOverlayNative.test.ts`

**Interfaces:**
- Consumes: `t`(Task 1)
- Produces: 플러그인 옵션 확장 `startRestOverlay(opts: { remainingMs: number; notifTitle?: string; channelName?: string })` — 옵션 생략 시 Java 기본값(기존 한국어) 사용 = 하위호환

- [ ] **Step 1: JS 쪽** — `src/lib/restOverlayNative.ts`:

```ts
// 4-9줄 인터페이스에:
startRestOverlay(opts: { remainingMs: number; notifTitle?: string; channelName?: string }): Promise<void>

// 35-40줄 start 함수에서 현재 언어 문구를 실어 보낸다(앱 언어 ≠ 시스템 언어여도 일치):
await RestOverlay.startRestOverlay({
  remainingMs,
  notifTitle: t('notif.overlay.title'),      // ko '휴식 중' / en 'Resting'
  channelName: t('notif.overlay.channel'),   // ko '휴식 타이머' / en 'Rest timer'
})
```

ko.ts/en.ts에 두 키 추가. 테스트(`restOverlayNative.test.ts`)의 start 호출 단언에 필드 2개를 반영(기존 테스트가 인자를 정확 매칭하면 수정 필요).

- [ ] **Step 2: Java 플러그인** — `RestOverlayPlugin.java` `startRestOverlay`에 문자열 전달 추가:

```java
String notifTitle = call.getString("notifTitle");
String channelName = call.getString("channelName");
i.putExtra(RestOverlayService.EXTRA_NOTIF_TITLE, notifTitle);
i.putExtra(RestOverlayService.EXTRA_CHANNEL_NAME, channelName);
```

- [ ] **Step 3: Java 서비스** — `RestOverlayService.java`:

```java
// 상수 추가(34줄 근처):
public static final String EXTRA_NOTIF_TITLE = "notifTitle";
public static final String EXTRA_CHANNEL_NAME = "channelName";

// onStartCommand에서 읽어 buildNotification에 전달:
String notifTitle = intent.getStringExtra(EXTRA_NOTIF_TITLE);
String channelName = intent.getStringExtra(EXTRA_CHANNEL_NAME);
startForeground(NOTIF_ID, buildNotification(notifWhen, notifTitle, channelName));

// buildNotification(long whenMs, String title, String channelName)로 시그니처 확장:
//   채널 생성부 "휴식 타이머" → channelName != null ? channelName : "휴식 타이머"
//   .setContentTitle("휴식 중") → .setContentTitle(title != null ? title : "휴식 중")
// (null 기본값 유지 = 구 JS와의 하위호환)
```

주의: 알림 채널 이름은 **최초 생성 시 박제**된다(Android 특성) — 기존 설치 사용자는 시스템 설정의 채널명이 한국어로 남을 수 있는데, 이는 OS 동작이라 허용(스펙 범위 외). 새 설치는 첫 언어대로 생성됨.

- [ ] **Step 4: 검증** — `npx vitest run src/lib/restOverlayNative.test.ts` PASS + `npm run build:native`가 타입 에러 없이 통과하는지(cap sync까지, 에뮬레이터 실행은 Task 16 수동 항목).
- [ ] **Step 5: 커밋** — `feat(i18n): 안드로이드 오버레이·FGS 알림 문구를 JS 현재 언어로 전달`

---

### Task 15: 영어 스모크 테스트 + 한글 잔여 정적 스캔

**Files:**
- Create: `src/i18n/enSmoke.test.tsx`, `src/i18n/koreanLeak.test.ts`

- [ ] **Step 1: 정적 스캔 테스트** — `src/i18n/koreanLeak.test.ts` (스윕 완료의 기계적 증명):

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// 주석 밖 한국어가 남아 있으면 실패 — 문구 스윕의 자동 검증.
// 사전·데이터·언어선택 화면은 한국어가 "데이터"이므로 허용한다.
const ALLOW = new Set([
  'src/i18n/ko.ts',
  'src/i18n/labels.ts',            // 한국어 부위명이 매핑의 "키"
  'src/lib/dateFmt.ts',            // DOW_KO 등 ko 표기 데이터
  'src/data/defaultExercises.ts',
  'src/data/exerciseNamesEn.ts',   // 키가 한국어
  'src/data/exerciseInfo.ts',
  'src/data/recommendedRoutines.ts',
  'src/lib/demo.ts',               // 데모 루틴 이름 상수(ko·en 병행, cleanup이 둘 다 잡음)
  'src/screens/LanguageSelect.tsx',// 두 언어 병기 화면
  'src/types.ts',                  // ko 라벨 원천(표시는 labels.ts 경유)
])

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.|test-setup|vite-env/.test(name)) out.push(p)
  }
  return out
}

/** 줄 꼬리 주석 제거(간이 — 문자열 안 '//'가 지워질 수 있으나 그 경우 한글 누락은 스모크가 잡는다). */
function stripLineComment(line: string): string {
  return line.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')
}

it('주석 밖 한국어 잔여 없음', () => {
  const leaks: string[] = []
  for (const file of walk('src')) {
    const rel = relative('.', file).replace(/\\/g, '/')
    if (ALLOW.has(rel)) continue
    // 블록 주석은 통으로 제거(줄 수 보존을 위해 줄바꿈만 남긴다)
    const noBlock = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
    noBlock.split('\n').forEach((raw, i) => {
      if (/\/\/ i18n-ok/.test(raw)) return // 데이터·비교값으로 남긴 한국어 면제(레시피 3단계)
      const line = stripLineComment(raw)
      if (/[가-힣]/.test(line)) leaks.push(`${rel}:${i + 1}: ${line.trim()}`)
    })
  }
  expect(leaks, `한국어 잔여:\n${leaks.join('\n')}`).toEqual([])
})
```

- [ ] **Step 2: 실행 → 남은 곳 전부 이관** — `npx vitest run src/i18n/koreanLeak.test.ts`. 실패 목록에 뜨는 파일을 스윕 레시피로 마저 이관한다(여기서 스윕 누락이 전부 드러난다 — Task 8~13 대상 밖 파일 포함). 통과할 때까지 반복.
- [ ] **Step 3: 영어 스모크** — `src/i18n/enSmoke.test.tsx`. 대표 화면을 en으로 렌더해 한국어 미노출을 단언:

```tsx
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Settings from '../screens/Settings'
import Routines from '../screens/Routines'

// 대표 화면을 영어로 렌더해 "한국어가 눈에 보이는" 회귀를 잡는 스모크.
// (정적 스캔이 소스를 지키고, 이건 렌더 결과를 지킨다 — 이중 방어)
async function noKorean(ui: React.ReactElement) {
  const { container } = render(<MemoryRouter>{ui}</MemoryRouter>)
  await new Promise((r) => setTimeout(r, 50)) // getSettings 등 초기 비동기 로드 대기
  expect(container.textContent).not.toMatch(/[가-힣]/)
}

describe('영어 모드 스모크', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('health:lang', 'en')
    localStorage.setItem('health:tour:app-guide', '1')
  })
  it('설정 화면', async () => { await noKorean(<Settings />) })
  it('루틴 화면', async () => { await noKorean(<Routines />) })
})
```

Home·History도 같은 패턴으로 추가하되, 각 화면 기존 테스트의 렌더 헬퍼(라우터·fake-indexeddb 준비)를 재사용한다. 렌더에 데이터 준비가 과하게 필요하면 빈 상태 렌더로 충분(빈 상태 문구도 번역 대상이므로 의미 있음).

- [ ] **Step 4: 전체 테스트** — `npm test` → 기존 527 + 신규 전부 PASS.
- [ ] **Step 5: 커밋** — `test(i18n): 한글 잔여 정적 스캔 + 영어 스모크(이중 방어)`

---

### Task 16: E2E 검증(browse) + 설명서 스크린샷 영어판 + 빌드 확인

**Files:**
- Modify: `public/`의 가져오기 설명서 스크린샷(영어판 추가 — 경로는 ImportRoutineGuide.tsx의 `guideImg` 헬퍼 기준 `…-en.png`)

- [ ] **Step 1: 빌드 확인** — `npm run build` (tsc -b가 en 사전 완전성 등 타입을 최종 검증)
- [ ] **Step 2: dev 서버 + browse로 ko 회귀** — `npm run dev` 후 browse 스킬로 `http://localhost:5173`:
  - localStorage에 `health:tour:app-guide=1`만 있는 상태(기존 사용자 시뮬레이션) → 홈이 **한국어**로, 언어 선택 화면 안 뜸, 운동 시작→세트 체크→종료→기록 확인.
- [ ] **Step 3: browse로 en 신규 설치 흐름** — localStorage 비운 새 컨텍스트:
  - 첫 진입 → 언어 선택 화면 → **English** 탭 → 가이드가 영어 → 시작하기 → 루틴 생성(픽커에서 "bench" 검색 → Bench Press) → 운동 시작 → 세트 완료(무게 스테퍼 lb 확인은 설정에서 unit 전환 후) → 종료·그릿 연출 → 기록 달력 'Aug …' 표기 → 설정에서 Weight unit lb 전환 → 무게 표시 lb 확인.
  - 각 화면 스크린샷에서 한국어 노출 육안 확인(자동 스캔 보완).
  - ⚠ browse는 confirm을 자동 수락하는 함정이 있으므로(메모리 참조) 언어 전환 확인창 검증은 화면의 appConfirm 시트(우리 것)로 이뤄지는지 확인만 하면 됨.
- [ ] **Step 4: 설명서 스크린샷 영어판** — en 모드로 `/import`·`/import/guide` 흐름의 앱 화면을 browse로 재촬영해 `…-en.png`로 저장(해상도는 기존 ko 파일과 동일하게), `guideImg` 폴백을 실파일로 교체. AI 챗 화면 스크린샷(외부 앱)은 촬영 불가하므로 ko 이미지 유지 + 캡션만 영어(설명서 텍스트가 이미 번역됨) — 이 결정을 커밋 메시지에 남긴다.
- [ ] **Step 5: 발견 버그 수정** — browse에서 나온 문제(번역 누락·레이아웃 깨짐·lb 반올림 이상)를 수정하고 해당 화면 테스트 재실행.
- [ ] **Step 6: 커밋** — `feat(i18n): E2E 검증 반영 + 가져오기 설명서 영어 스크린샷`

---

### Task 17: 스토어 영문 카피 + 출시 체크리스트 편입 + 마무리

**Files:**
- Modify: `docs/store-listing-copy.md`(영어 섹션 추가), `docs/research/store-launch-checklist-2026.md`(영어 등록 항목 추가)

- [ ] **Step 1: 영어 스토어 카피** — `docs/store-listing-copy.md`에 아래 초안 추가(공개 문구 룰: 경쟁앱 실명·비교 금지 — 초안도 이 룰 준수됨):

```markdown
## English (en-US)

**Title (≤30):** FitMate — Gym Workout Tracker
**Short description (≤80):** Log every set in seconds. No account, no ads, free forever.

**Full description:**
The fastest way to log your workouts. Pick an exercise, tap ✓ after each set — done. No account, no ads, and every feature is free.

■ Log in seconds
Weight, reps, sets — with a rest timer that keeps counting even on your lock screen.

■ Your data stays yours
Everything is stored on your phone. No sign-up, no server. Back up to a file or your own Google Drive, and move phones in one paste.

■ Routines that fit you
Build your own routines, import them from a photo of any workout plan with your favorite AI chatbot, or start from classic bodybuilder splits.

■ Watch yourself get stronger
Calendar history, per-exercise progress charts, muscle-group volume, and the GRIT index that grows with every workout — it never resets to zero.

■ Smart weight suggestions
Evidence-based recommendations learn from your own logs. You always make the final call.

No ads. No paywall. No account. Just lifting.
```

- [ ] **Step 2: 체크리스트 편입** — `docs/research/store-launch-checklist-2026.md`에 "영어(en-US) 등록" 섹션 추가: Play Console 언어 추가 → 위 카피 입력 → **영어 UI 스크린샷 6장**(기존 ko 6장과 같은 구도·같은 제작법: localhost 데모 데이터 주입 + CDP 1080×1920 — `docs/store-assets/` 제작 노트 참조) → 그래픽 이미지 재사용 → 저장. iOS는 ASC 언어 추가 시 동일 카피 사용 메모.
- [ ] **Step 3: 최종 전체 검증** — `npm test`(전체 PASS), `npm run build`, `npx eslint src` 통과. `git log --oneline main..feat/i18n`으로 커밋 열람(태스크당 1커밋 이상).
- [ ] **Step 4: 커밋 + 완료 보고** — `docs(store): 영문 스토어 카피·출시 체크리스트 영어 등록 절차` 커밋. 사용자에게 보고: 병합·배포는 **심사 결과·사용자 승인 후**(Global Constraint 8) — feat/i18n에 대기.

---

## 계획 자체 검토 결과 (스펙 대조)

- 스펙 §1(코어)=Task 1, §2(첫 실행·설정)=Task 3·4, §3(단위)=Task 2·8·9·11, §4(운동 이름·라벨·검색·추천/데모)=Task 5·6·11, §5(날짜)=Task 7·9, §6(알림·오버레이)=Task 13·14, §7(가져오기)=Task 13·16, §8(스토어)=Task 17, §9(테스트)=각 태스크+15·16, §10(제외)=플랜 전반에서 미착수 유지. 커버리지 공백 없음.
- 복수형 메커니즘은 스펙의 "en은 key.one/key.other" 문구를 값 레벨 `{one, other}`로 정제(동일 동작, 타입 완전성 유지) — 스펙 §1 의도 준수.
- iOS 위젯 문구(`ios-live-activity/`)는 스펙 §6대로 범위 외 — Task 14에서 건드리지 않음(맥 작업 시 TODO).
