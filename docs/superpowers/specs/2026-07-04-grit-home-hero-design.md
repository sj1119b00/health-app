# 홈 그릿 히어로 재배치 설계

> 2026-07-04. 그릿 지수([2026-07-04-grit-index-design.md])·홈 불타는 표시([2026-07-04-grit-home-fire-design.md]) 후속. 사용자 요청: "그릿 숫자를 크게 중앙에, 홈 최상단에, 아래 설명문. 카드 박스 없이 그냥 얹힌 느낌. 추이도 다시. 설명과 추이 안 겹치게."

## 목표

홈의 그릿을 **최상단 히어로**로 재배치한다: 운동 시작 버튼 위, 카드 박스(테두리·배경·그림자) 없이 페이지 배경에 얹힌 느낌, 큰 중앙 숫자 + 위 칭호·설명 + 하단 옅은 추이. 라이브 목업(`scratchpad/grit-hero-home.html`, 옵션1) 사용자 승인.

**주의(결정 뒤집음):** 이전 오피스아워 결론은 "그릿=보조 장치, 운동 시작(완주 체크리스트)이 핵심"이었다. 이번엔 사용자가 그릿을 **운동 시작 버튼보다 위**로 올리기로 명시 선택 → 그릿이 홈의 첫 요소가 된다. 의도된 변경.

## 레이아웃 (목업 옵션1, verbatim)

카드가 아니라 투명 블록. 세로 중앙 정렬:
1. **칭호줄:** `{불꽃 if 오름}GRIT · {칭호}` — 오름=주황(#c2410c)+불꽃, 내림=파랑(var(--accent)).
2. **설명문:** `gritStateLine` (예: "오늘 운동 완료! 내일도 +6" / "휴식 4일째 — 그릿이 천천히 내려가고 있어요"). 칭호 바로 아래(위쪽에 배치 = 추이와 안 겹침).
3. **큰 숫자:** 2.4rem, 800, letter-spacing -1px, 중앙. 오름=주황(#ea580c)+발광 맥동, 내림=검정(var(--ink)).
4. **추이(배경):** 하단 절대배치 옅은 영역 차트(area+line). 오름=주황(#ea580c), 내림=회색(#94a3b8). 숫자 뒤에 깔리되(z-index 1) 굵은 숫자만 그 위에 떠 자연스럽고, 작은 설명 텍스트는 위에 있어 안 겹침. 점 2개 미만이면 생략.

**불 조건(기존 유지):** `rising = daysSinceLastWorkout ≤ GRIT_GRACE_DAYS(2)`. 오름/유예=불 ON(불꽃+발광+주황 추이), 감소(≥3)·무이력=OFF(검정 숫자+회색 추이).

## 배치

- **`src/components/GritCard.tsx` (재작성):** 기존 compact row → 히어로 블록. `gritToday/gritTier/gritStateLine/gritSeries/daysSinceLastWorkout/GRIT_GRACE_DAYS` 그대로 사용. 추이는 `gritSeries` 마지막 ~42점으로 area+line path 생성(viewBox 0 0 400 44, preserveAspectRatio none). 여전히 `<button>`(탭→onOpen=/grit), 단 테두리·배경·그림자 없는 투명 스타일. 불꽃 `data-testid="grit-flame"` 유지.
- **`src/index.css` (추가):** `.grit-hero`(투명 버튼·중앙·relative·overflow hidden), `.grit-hero-top`, `.grit-tierline`, `.grit-desc`, `.grit-num`(2.4rem), `.grit-trend`(절대 하단). 기존 `.grit-flame`·`.grit-score-hot`(발광 keyframe) **재사용**. reduced-motion 기존 블록이 발광·불꽃 애니 정지 이미 커버.
- **`src/screens/Home.tsx` (수정):** `<GritCard>`를 현재 위치(운동 시작 버튼 아래)에서 **최상단**(진행 중 운동 블록·운동 시작 버튼보다 위)으로 이동. 넘기는 props(데모 제외 sessions, now, onOpen) 불변.

## 데이터 흐름

Home이 데모 제외 세션을 그대로 넘김(불변). 순수 계산, 사이드이펙트 없음. 추이는 `gritSeries`로 파생.

## 엣지 케이스

- 점 <2개(운동 0~1일): 추이 생략, 숫자·칭호·설명만.
- 무이력: 0 GRIT · 시동, 불 OFF, 추이 없음.
- 내림 국면: 불 OFF, 회색 추이, 검정 숫자.

## 범위 밖(YAGNI)

- 상세화면(/grit) 무변경.
- 그릿 계산·백필 로직 무변경.
- 숫자 카운트업 등 추가 연출 없음(기존 발광만).

## 테스트 (`src/components/GritCard.test.tsx`)

기존 6테스트 유지(점수 텍스트·불꽃 present/absent). 추가:
- 운동 이력 2일+ 있으면 추이 path(`.grit-trend`)가 렌더된다.
- 이력 없으면 추이 path가 없다.
(score `getByText`·`grit-flame` testid는 재작성 후에도 유지되어야 함.)
