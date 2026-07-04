# 홈 그릿 히어로 재배치 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈 그릿을 최상단 히어로로 재배치 — 카드 박스 없이 배경에 얹힌 큰 중앙 숫자(2.4rem) + 위 칭호·설명 + 하단 옅은 추이, 운동 시작 버튼 위.

**Architecture:** `GritCard`를 compact row에서 투명 히어로 블록으로 재작성(로직 함수 그대로). 추이는 `gritSeries`로 area+line path 파생, 하단 절대배치. `index.css`에 `.grit-hero` 등 추가(기존 `.grit-flame`·`.grit-score-hot` 재사용). Home에서 `<GritCard>`를 운동 시작 버튼 위로 이동.

**Tech Stack:** React + TypeScript, 인라인 SVG, CSS. 외부 라이브러리 없음.

## Global Constraints

- **불 조건(기존, verbatim):** `rising = daysSinceLastWorkout(sessions, now) !== null && d <= GRIT_GRACE_DAYS`. 오름=주황 발광+불꽃+주황 추이, 내림=검정 숫자+회색 추이.
- **숫자 2.4rem·중앙·800·letter-spacing -1px.** 색 오름 `#ea580c`/내림 `var(--ink)`.
- **카드 박스 없음:** `.grit-hero`는 background transparent·border 0·box-shadow none(base button 오버라이드).
- **추이 색:** 오름 `#ea580c`, 내림 `#94a3b8`. 칭호줄 색 오름 `#c2410c`/내림 `var(--accent)`.
- **계산·상세화면 무변경.** `grit.ts`·`Grit.tsx` 안 건드림.
- 커밋은 작업 단위로.

---

### Task 1: GritCard 히어로 재작성 + CSS

**Files:**
- Rewrite: `src/components/GritCard.tsx`
- Modify: `src/index.css` (하단에 `.grit-hero` 블록 추가)
- Test: `src/components/GritCard.test.tsx` (기존 6 유지 + 추이 2개 추가)

**Interfaces:**
- Consumes: `gritToday/gritTier/gritStateLine/gritSeries/daysSinceLastWorkout/GRIT_GRACE_DAYS` (기존).
- Produces: 없음(리프). testid `grit-flame`(불꽃)·`grit-trend`(추이 svg) 유지/추가.

- [ ] **Step 1: Add trend tests (fail)**

Append inside `describe('GritCard', ...)` in `src/components/GritCard.test.tsx` (before its closing `})`):

```tsx
  it('이력이 2일 이상이면 추이를 그린다', () => {
    render(<GritCard sessions={[wk(3), wk(0)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-trend')).toBeTruthy()
  })
  it('이력이 없으면 추이가 없다', () => {
    render(<GritCard sessions={[]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-trend')).toBeNull()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/GritCard.test.tsx`
Expected: FAIL — `grit-trend` 없음(첫 추가 테스트 실패).

- [ ] **Step 3: Rewrite GritCard.tsx**

Replace the entire contents of `src/components/GritCard.tsx` with:

```tsx
import type { Session } from '../types'
import { gritToday, gritTier, gritStateLine, gritSeries, daysSinceLastWorkout, GRIT_GRACE_DAYS } from '../logic/grit'

interface Props { sessions: Session[]; now: Date; onOpen: () => void }

/** 홈 최상단 그릿 히어로. 카드 박스 없이 배경에 얹힌 큰 숫자 + 칭호·설명 + 하단 옅은 추이. 탭하면 상세로. */
export default function GritCard({ sessions, now, onOpen }: Props) {
  const score = gritToday(sessions, now)
  const { name } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)

  // 오름/유지 국면(오늘 운동 또는 유예 1~2일)이면 불타는 연출. 감소(3일~)·무이력이면 끔.
  const d = daysSinceLastWorkout(sessions, now)
  const rising = d !== null && d <= GRIT_GRACE_DAYS
  const trendColor = rising ? '#ea580c' : '#94a3b8'

  // 하단 배경 추이(최근 42점) area+line. 값 2개 미만이면 생략.
  const pts = series.slice(-42)
  const trend = (() => {
    if (pts.length < 2) return null
    const max = Math.max(1, ...pts.map((p) => p.score))
    const W = 400, H = 44
    const x = (i: number) => (W * i) / (pts.length - 1)
    const y = (v: number) => H - 4 - (H - 8) * (v / max)
    const l = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
    return { line: l, area: `${l} L${W},${H} L0,${H} Z` }
  })()

  return (
    <button className="grit-hero" onClick={onOpen}>
      {trend && (
        <svg className="grit-trend" data-testid="grit-trend" viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="gritTrendGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={trendColor} stopOpacity="0.16" />
              <stop offset="1" stopColor={trendColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={trend.area} fill="url(#gritTrendGrad)" />
          <path d={trend.line} fill="none" stroke={trendColor} strokeWidth="2" strokeOpacity="0.45" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
      <span className="grit-hero-top">
        <span className="grit-tierline" style={{ color: rising ? '#c2410c' : 'var(--accent)' }}>
          {rising && <span className="grit-flame" data-testid="grit-flame" aria-hidden />}GRIT · {name}
        </span>
        <span className="grit-desc">{line}</span>
      </span>
      <span className={'grit-num num-font' + (rising ? ' grit-score-hot' : '')} style={{ color: rising ? '#ea580c' : 'var(--ink)' }}>{score.toLocaleString()}</span>
    </button>
  )
}
```

- [ ] **Step 4: Add CSS**

Append to the end of `src/index.css`:

```css
/* 홈 그릿 히어로 — 카드 박스 없이 배경에 얹힌 큰 숫자 (설계: docs/superpowers/specs/2026-07-04-grit-home-hero-design.md) */
.grit-hero {
  width: 100%;
  background: transparent;
  border: 0;
  box-shadow: none;
  border-radius: 0;
  min-height: 0;
  margin-bottom: 12px;
  padding: 8px 12px 6px;
  text-align: center;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.grit-hero-top { position: relative; z-index: 2; margin-bottom: 2px; }
.grit-tierline { display: block; font-size: 12.5px; font-weight: 800; }
.grit-desc { display: block; font-size: 12px; font-weight: 600; color: var(--muted); margin-top: 2px; }
.grit-num { position: relative; z-index: 2; font-size: 2.4rem; font-weight: 800; line-height: 1.02; letter-spacing: -1px; }
.grit-trend { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 44px; z-index: 1; }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/components/GritCard.test.tsx`
Expected: PASS (기존 6 + 신규 2 = 8 tests).

- [ ] **Step 6: Build**

Run: `npm run build`
Expected: 빌드 성공.

- [ ] **Step 7: Commit**

```bash
git add src/components/GritCard.tsx src/index.css src/components/GritCard.test.tsx
git commit -m "feat(grit): 홈 그릿을 히어로로 재작성(큰 중앙 숫자·배경 추이·박스 제거)"
```

---

### Task 2: Home 최상단으로 이동

`<GritCard>`를 운동 시작 버튼 위(진행 중 운동 블록과 운동 시작 사이)로 옮긴다.

**Files:**
- Modify: `src/screens/Home.tsx` (현재 148행 GritCard → 136행 bigstart 위로)

**Interfaces:**
- Consumes/Produces 변화 없음(props 동일).

- [ ] **Step 1: Remove GritCard from current spot**

In `src/screens/Home.tsx`, delete these lines (currently 147-148, GritCard 주석 + 컴포넌트):

```tsx
      {/* 그릿 지수(상시 노출) — 데모 제외 세션에서 파생 계산 */}
      <GritCard sessions={sessions.filter((s) => !demoRoutineIds.has(s.routineId))} now={now} onOpen={() => navigate('/grit')} />
```

(위아래 빈 줄이 두 개 생기면 하나로 정리.)

- [ ] **Step 2: Insert GritCard above the start button**

Insert the same block right **before** the `{/* 큰 시작 액션 (맨 위) */}` comment (currently line 136):

```tsx
      {/* 그릿 지수(홈 최상단·상시 노출) — 데모 제외 세션에서 파생 계산 */}
      <GritCard sessions={sessions.filter((s) => !demoRoutineIds.has(s.routineId))} now={now} onOpen={() => navigate('/grit')} />

      {/* 큰 시작 액션 (맨 위) */}
```

- [ ] **Step 3: Build + Home tests**

Run: `npm run build && npm test -- src/screens/Home.test.tsx`
Expected: 빌드 성공, Home 테스트 통과.

- [ ] **Step 4: Commit**

```bash
git add src/screens/Home.tsx
git commit -m "feat(grit): 홈 그릿 히어로를 운동 시작 버튼 위(최상단)로 이동"
```

---

### Task 3: 실기기 확인 (browse)

**Files:** 없음(수동 검증).

- [ ] **Step 1: Dev + 오름 상태**

Run: `npm run dev`(백그라운드). IndexedDB에 최근 연속 며칠 origin 세션을 심고 홈 열기 → 최상단에 큰 주황 숫자 + 불꽃 + 하단 주황 추이, 카드 박스 없이 얹힌 느낌 확인. 설명·추이 안 겹침 확인. 스크린샷.

- [ ] **Step 2: 내림 상태**

세션을 4일 전으로 옮겨 새로고침 → 검정 숫자·불 꺼짐·회색 추이 확인. 스크린샷.

- [ ] **Step 3: 위치 확인**

그릿이 운동 시작 버튼 위(최상단)인지, 진행 중 운동 있을 때 순서 자연스러운지 확인.

- [ ] **Step 4: 문제 없으면 커밋 없음**

---

## Self-Review

**Spec coverage 대조:**
- 최상단 배치(운동 시작 위) → Task 2. ✅
- 카드 박스 없음(투명·border0·shadow none) → Task 1 `.grit-hero`. ✅
- 큰 중앙 숫자 2.4rem → Task 1 `.grit-num`. ✅
- 칭호+설명 위, 숫자 아래, 겹침 없음 → Task 1 레이아웃(top 블록 z2 + 숫자 z2, 추이 z1 하단). ✅
- 배경 추이 area+line·오름주황/내림회색 → Task 1 `trend`. ✅
- 불(오름 불꽃+발광, 내림 끔) → 기존 `rising`·`.grit-flame`·`.grit-score-hot` 재사용. ✅
- 상세/계산 무변경 → Task 1·2는 GritCard·index.css·Home만. ✅

**Placeholder scan:** 실제 코드·명령·기대 출력만. TODO/TBD 없음. ✅

**Type consistency:** 함수 시그니처 기존과 일치. testid `grit-flame`(유지)·`grit-trend`(신규) 테스트와 구현 일치. `.grit-flame`/`.grit-score-hot`는 기존 index.css 클래스 재사용(중복 정의 안 함). ✅
