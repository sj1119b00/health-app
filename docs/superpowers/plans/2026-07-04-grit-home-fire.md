# 홈 그릿 카드 불타는 표시 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈 `GritCard`에서 그릿이 오름/유지 국면(`daysSinceLastWorkout ≤ 2`)일 때 숫자 앞 작은 불꽃 + 숫자 주황 발광을 상시 보여주고, 감소 국면(≥3)·이력 없음이면 없앤다.

**Architecture:** `GritCard`가 `daysSinceLastWorkout`로 `rising` 여부를 계산해, 참이면 불꽃 span과 hot 클래스를 렌더한다. 애니메이션(불꽃 일렁·발광 맥동)은 `index.css`의 keyframes로, reduced-motion에선 정지. 상세화면·계산 로직 무변경.

**Tech Stack:** React + TypeScript, CSS keyframes, Vitest + Testing Library. 외부 라이브러리 추가 없음.

## Global Constraints

- **불 ON 조건(verbatim):** `const d = daysSinceLastWorkout(sessions, now); const rising = d !== null && d <= GRIT_GRACE_DAYS`. `GRIT_GRACE_DAYS`는 `../logic/grit`에서 import(값 2, 하드코딩 금지).
- **색(verbatim):** 주황 `#ea580c`(숫자), 불꽃 `#fde047/#f97316/#ea580c` 그라데이션. 상세화면 단련로와 통일.
- **홈 카드만.** `Grit.tsx`·`grit.ts` 손대지 않는다.
- **reduced-motion 존중.** `@media (prefers-reduced-motion: reduce)`에서 애니메이션 정지(불꽃·발광은 정적 유지).
- 커밋은 작업 단위로.

---

### Task 1: GritCard 불타는 표시 + CSS

`rising`일 때 불꽃 + 발광. TDD로 판정 로직부터.

**Files:**
- Modify: `src/components/GritCard.tsx`
- Modify: `src/index.css` (하단에 `.grit-flame`/`.grit-score-hot` 블록 추가)
- Test: `src/components/GritCard.test.tsx` (기존 파일에 추가)

**Interfaces:**
- Consumes: `daysSinceLastWorkout`, `GRIT_GRACE_DAYS` from `../logic/grit`(기존 export).
- Produces: 없음(리프 컴포넌트). 불꽃 요소는 `data-testid="grit-flame"`.

- [ ] **Step 1: Write the failing test**

Append to `src/components/GritCard.test.tsx` (inside the existing `describe('GritCard', ...)` block, before its closing `})`):

```tsx
  it('오늘 운동했으면 불꽃을 보여준다', () => {
    render(<GritCard sessions={[wk(0)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeTruthy()
  })
  it('유예 구간(2일 이내)도 불꽃을 유지한다', () => {
    render(<GritCard sessions={[wk(2)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeTruthy()
  })
  it('감소 구간(3일~)이면 불꽃을 없앤다', () => {
    render(<GritCard sessions={[wk(4)]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeNull()
  })
  it('이력이 없으면 불꽃이 없다', () => {
    render(<GritCard sessions={[]} now={NOW} onOpen={() => {}} />)
    expect(screen.queryByTestId('grit-flame')).toBeNull()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/GritCard.test.tsx`
Expected: FAIL — `Unable to find an element by: [data-testid="grit-flame"]` (첫 두 테스트가 실패; 마지막 둘은 우연히 통과).

- [ ] **Step 3: Implement in GritCard.tsx**

In `src/components/GritCard.tsx`, change the import line 2 to add the two names:

```tsx
import { gritToday, gritTier, gritStateLine, gritSeries, daysSinceLastWorkout, GRIT_GRACE_DAYS } from '../logic/grit'
```

Add the `rising` computation after the `series` line (after line 11):

```tsx
  // 오름/유지 국면(오늘 운동 또는 유예 1~2일)이면 불타는 연출. 감소(3일~)·무이력이면 끔.
  const d = daysSinceLastWorkout(sessions, now)
  const rising = d !== null && d <= GRIT_GRACE_DAYS
```

Replace the score `<span>` (line 31) with a version that adds the flame + hot class:

```tsx
          {rising && <span className="grit-flame" data-testid="grit-flame" aria-hidden />}
          <span className={'num-font' + (rising ? ' grit-score-hot' : '')} style={{ fontSize: 30, fontWeight: 900, color: rising ? '#ea580c' : 'var(--ink)', lineHeight: 1 }}>{score.toLocaleString()}</span>
```

(The original line was:
`          <span className="num-font" style={{ fontSize: 30, fontWeight: 900, color: 'var(--ink)', lineHeight: 1 }}>{score.toLocaleString()}</span>`)

- [ ] **Step 4: Add CSS**

Append to the end of `src/index.css`:

```css
/* 홈 그릿 카드: 오름 국면 불타는 표시 (설계: docs/superpowers/specs/2026-07-04-grit-home-fire-design.md) */
.grit-flame {
  display: inline-block;
  width: 14px;
  height: 18px;
  position: relative;
  margin-right: 3px;
  vertical-align: -2px;
  flex: 0 0 auto;
}
.grit-flame::before,
.grit-flame::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
}
.grit-flame::before {
  width: 12px;
  height: 16px;
  background: radial-gradient(circle at 50% 75%, #fde047, #f97316 55%, #ea580c);
  box-shadow: 0 0 10px rgba(249, 115, 22, 0.7);
  animation: grit-flame-flicker 0.5s ease-in-out infinite alternate;
}
.grit-flame::after {
  width: 6px;
  height: 9px;
  background: radial-gradient(circle at 50% 80%, #fff7cc, #fbbf24);
  animation: grit-flame-flicker 0.42s ease-in-out infinite alternate-reverse;
}
@keyframes grit-flame-flicker {
  from { transform: translateX(-50%) scaleY(0.92) rotate(-3deg); }
  to   { transform: translateX(-52%) scaleY(1.08) rotate(3deg); }
}
.grit-score-hot {
  text-shadow: 0 0 10px rgba(234, 88, 12, 0.45);
  animation: grit-score-glow 1.8s ease-in-out infinite;
}
@keyframes grit-score-glow {
  0%, 100% { text-shadow: 0 0 8px rgba(234, 88, 12, 0.35); }
  50%      { text-shadow: 0 0 16px rgba(234, 88, 12, 0.6), 0 0 26px rgba(255, 90, 0, 0.3); }
}
@media (prefers-reduced-motion: reduce) {
  .grit-flame::before,
  .grit-flame::after,
  .grit-score-hot { animation: none; }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- src/components/GritCard.test.tsx`
Expected: PASS (기존 2 + 신규 4 = 6 tests).

- [ ] **Step 6: Build + Home tests**

Run: `npm run build && npm test -- src/screens/Home.test.tsx`
Expected: 빌드 성공, Home 테스트 통과.

- [ ] **Step 7: Commit**

```bash
git add src/components/GritCard.tsx src/index.css src/components/GritCard.test.tsx
git commit -m "feat(grit): 홈 카드 오름 국면에 불꽃+발광, 감소 시 제거"
```

---

### Task 2: 실기기 확인 (browse)

홈에서 오늘 운동 시 불꽃·발광, 감소 국면에선 사라지는지 실제 확인.

**Files:** 없음(수동 검증).

- [ ] **Step 1: Dev 서버 + 오름 상태**

Run: `npm run dev`(백그라운드). browse로 열고, IndexedDB에 오늘 날짜 origin 세션을 심어 홈에서 불꽃+주황 발광 확인. 스크린샷.

- [ ] **Step 2: 감소 상태**

세션 날짜를 4일 전으로 바꿔(또는 오늘 세션 제거 후 4일 전 세션만) 새로고침 → 불꽃 없음·숫자 검정 확인. 스크린샷.

- [ ] **Step 3: 경계 확인**

2일 전(유예)=불 있음, 3일 전=불 없음 경계 확인.

- [ ] **Step 4: 문제 없으면 커밋 없음**

---

## Self-Review

**Spec coverage 대조:**
- 오름/유지 불 ON, 감소 OFF → Task 1(`rising = d <= GRIT_GRACE_DAYS`). ✅
- 스타일 A(불꽃+발광) → Task 1(`.grit-flame`·`.grit-score-hot`). ✅
- 홈만·상세 무영향 → Task 1은 GritCard·index.css만. ✅
- reduced-motion 정지 → Task 1 Step 4 미디어쿼리. ✅
- 색 통일 → #ea580c/#f97316/#fde047. ✅

**Placeholder scan:** 실제 코드·명령·기대 출력만. TODO/TBD 없음. ✅

**Type consistency:** `daysSinceLastWorkout(sessions, now): number | null`·`GRIT_GRACE_DAYS: number`는 `logic/grit.ts` 기존 export와 일치. `rising` 계산이 스펙과 동일. testid `grit-flame`가 테스트·구현 일치. ✅
