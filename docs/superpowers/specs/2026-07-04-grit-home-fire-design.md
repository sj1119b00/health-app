# 홈 그릿 카드 "불타는 표시" 설계

> 2026-07-04. 그릿 지수([2026-07-04-grit-index-design.md]) 후속. 사용자 요청: "홈에서 그릿이 올라가고 있으면 불타는 표시를 계속 하고, 내려가는 중이면 없애줘."

## 목표

홈 `GritCard`에서 그릿이 **오르는/유지 국면**일 때 숫자가 불타는(달아오른) 연출을 상시 보여주고, **감소 국면**이면 없앤다. 긍정(오름)만 강조하고 하락은 조용히 — "죄책감 없는" 철학과 정합. **홈 카드만** 바뀌고 상세화면(/grit)은 그대로.

## 언제 켜지나 (사용자 확정)

`daysSinceLastWorkout(sessions, now)` 기준:
- `null`(이력 없음) → **OFF**
- `0`(오늘 운동) → **ON**
- `1~2`(유예, 아직 안 식음) → **ON**
- `≥3`(감소 시작) → **OFF**

즉 **`d !== null && d <= GRIT_GRACE_DAYS(2)`** 이면 불 ON. 유예까지 켜는 이유(사용자 선택): "계속"이라는 요청에 더 맞고, 쉬는 1~2일을 벌주지 않음. 감소가 실제로 시작되는 3일째에 꺼져 "내려가는중이면 없애"와 일치.

## 모양 (스타일 A — 사용자 선택)

라이브 프로토(3안 A/B/C 비교, `scratchpad/grit-fire-styles.html`)에서 **A. 은은한 발광 + 작은 불꽃** 채택.

- **ON:** 숫자 앞에 작은 CSS 불꽃(`.grit-flame`)이 일렁이고, 숫자(`.score`)가 주황(`#ea580c`)으로 바뀌며 text-shadow가 은은하게 맥동.
- **OFF:** 불꽃 없음, 숫자 원래 색(`var(--ink)`). 현재 카드와 동일.
- 색은 상세화면 단련로와 동일 계열(#ea580c/#f97316/#fde047)로 통일.

## 배치

- **`src/components/GritCard.tsx` (수정):** `daysSinceLastWorkout`·`GRIT_GRACE_DAYS`를 `../logic/grit`에서 import. `const rising = d !== null && d <= GRIT_GRACE_DAYS`. `rising`일 때 불꽃 span 렌더 + score span에 hot 클래스/주황색.
  - 불꽃 span: `<span className="grit-flame" data-testid="grit-flame" aria-hidden />` (테스트 판별용 testid).
  - score span: `className={'num-font' + (rising ? ' grit-score-hot' : '')}`, 색은 `rising ? '#ea580c' : 'var(--ink)'` (인라인 색 + 클래스 애니메이션은 서로 다른 속성이라 공존).
- **`src/index.css` (추가):** `.grit-flame`(모양·`@keyframes grit-flame-flicker`), `.grit-score-hot`(`@keyframes grit-score-glow` text-shadow 맥동). keyframes는 인라인 불가라 CSS에.
- **reduced-motion:** `@media (prefers-reduced-motion: reduce)`에서 두 애니메이션을 `animation:none`으로. 불꽃·발광은 정적으로 남겨 "불 켜짐"은 전달하되 흔들림 제거(앱 기존 방침과 일관).

## 데이터 흐름

Home이 이미 데모 제외한 세션을 `GritCard`에 넘긴다(불변). `daysSinceLastWorkout`도 origin·데모 규칙을 그대로 따르므로 추가 필터 불필요. 순수 계산, 사이드이펙트 없음.

## 엣지 케이스

- 이력 없음/감소 국면: 불 OFF(기존 모습 유지).
- 유예 경계: `d===2`는 ON, `d===3`은 OFF(감소 첫날). `GRIT_GRACE_DAYS` 상수 재사용해 규칙 일치.
- 상세화면 무영향: `Grit.tsx`는 안 건드림.

## 범위 밖(YAGNI)

- 상세화면 연출 변경 없음.
- 하락 시 특수 연출(식음·녹 등) 없음 — 그냥 불만 없앰(사용자: "없애줘").
- 그릿 계산/백필 로직 무변경.

## 테스트 (`src/components/GritCard.test.tsx` 추가)

- 오늘 운동(`wk(0)`) → `grit-flame` 있음.
- 유예(`wk(2)`) → `grit-flame` 있음.
- 감소(`wk(4)`) → `grit-flame` 없음.
- 이력 없음(`[]`) → `grit-flame` 없음.
