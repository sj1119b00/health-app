# 무게추천 거절·운동중 편집 UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** FitMate에 5개 UX 개선을 더한다 — 추천 거절 누적 시 끄기 제안, 추천 모달 운동별 선택 적용, 루틴 편집 카드내 종목 변경, 전체 진행바 상단 고정, 운동 중 세트 되돌리기·삭제.

**Architecture:** 기존 React+TS PWA의 화면/컴포넌트를 surgical하게 수정한다. 거절 카운트 판정만 순수 함수(`logic/recDecline.ts`)로 빼서 단위 테스트하고, 나머지는 화면 컴포넌트 통합 테스트로 검증한다. 설정은 IndexedDB 싱글턴(`Settings`)에 필드 2개 추가. CompletedSetRow의 새 props는 모두 옵셔널이라 데모/히스토리 화면은 무변경.

**Tech Stack:** React 19, TypeScript, Vite, Dexie(IndexedDB), Vitest + @testing-library/react + fake-indexeddb.

## Global Constraints

- **Surgical changes only** — 변경 라인은 모두 이 기능과 직결돼야 함. 무관한 리팩토링·포맷팅 금지.
- **기존 테스트 녹색 유지** — 전체 스위트는 항상 통과. 변경으로 깨지는 기존 테스트는 그 Task에서 함께 갱신.
- **추천은 "제안만"** — 자동 적용 없음. 결정은 사용자.
- **세트별 무게 루틴·자유운동 추천은 현행 유지**(이번 배치에서 안 건드림).
- **테스트 관례**: `beforeEach`에서 `cleanup()` + `localStorage.clear()` + `db.delete()/open()` + `ensureSettings()` + `ensureDefaultExercises()`. 데이터는 `repo.ts` 함수로 시드. UI는 aria-label/텍스트 셀렉터로 검증.
- **한글 UI 카피** — 모든 사용자 노출 문구는 한국어.
- **단일 파일 테스트 실행**: `npx vitest run <경로>`. 단일 테스트: `npx vitest run <경로> -t "<이름>"`.

---

## Task 1: 전체 진행바 상단 얇게 고정 (Feature D)

**Files:**
- Modify: `src/screens/Workout.tsx` (고정 헤더 `:772`에 얇은 바 추가, 스크롤 영역 두꺼운 바 `:797-799` 제거)
- Test: `src/screens/Workout.test.tsx`

**Interfaces:**
- Consumes: 기존 `doneSets`/`totalSets` (Workout.tsx:671-672, 메인 return 스코프).
- Produces: `role="progressbar"` `aria-label="전체 진행률"` `aria-valuenow={0..100}` 요소(고정 헤더 내부).

- [ ] **Step 1: 실패 테스트 작성** — `src/screens/Workout.test.tsx`의 `describe` 블록 끝에 추가

```tsx
  it('전체 진행바가 상단 고정 영역에 있고 완료에 따라 찬다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    const bar = () => screen.getByRole('progressbar', { name: '전체 진행률' })
    // 고정(sticky) 래퍼 안에 있다
    expect(bar().closest('div[style*="sticky"]')).not.toBeNull()
    expect(bar()).toHaveAttribute('aria-valuenow', '0')
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1/3 완료
    expect(bar()).toHaveAttribute('aria-valuenow', '33') // round(1/3*100)
  })
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/screens/Workout.test.tsx -t "전체 진행바가 상단 고정"`
Expected: FAIL — `Unable to find role="progressbar"`.

- [ ] **Step 3: 구현 — 고정 헤더에 얇은 바 추가**

`src/screens/Workout.tsx`의 고정 헤더 래퍼(현재 `:772` `<div style={{ position: 'sticky', top: 0, zIndex: 30, ... }}>`)의 **첫 자식**으로 추가(topbar `<div className="topbar">` 바로 위):

```tsx
      <div style={{ position: 'sticky', top: 0, zIndex: 30, background: 'var(--bg)' }}>
        <div role="progressbar" aria-label="전체 진행률"
          aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0}
          style={{ height: 4, background: 'var(--surface-50)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: totalSets > 0 ? `${(doneSets / totalSets) * 100}%` : '0%', background: 'var(--green)', transition: 'width .3s ease' }} />
        </div>
        <div className="topbar" style={{ margin: '0 0 4px' }}>
```

- [ ] **Step 4: 구현 — 스크롤 영역의 두꺼운 진행바 제거**

같은 파일 `:789-800`의 블록에서 `<div className="progressbar">…</div>`(현재 `:797-799`)만 삭제하고 라벨+숫자줄은 유지:

```tsx
      <div style={{ marginTop: 14, marginBottom: 16 }}>
        <div className="between" style={{ alignItems: 'baseline', marginBottom: 7 }}>
          <span className="small-muted" style={{ fontWeight: 600 }}>전체 진행</span>
          <span>
            <span className="num-font" style={{ fontWeight: 800, fontSize: 15 }}>{doneSets}</span>
            <span className="faint" style={{ fontSize: 12, fontWeight: 600 }}> / {totalSets} 세트</span>
          </span>
        </div>
      </div>
```

- [ ] **Step 5: 통과 확인 + 회귀**

Run: `npx vitest run src/screens/Workout.test.tsx`
Expected: PASS (신규 포함 전부). 기존 "휴식 타이머가 상단(sticky)에 뜬다" 등 녹색 유지.

- [ ] **Step 6: 커밋**

```bash
git add src/screens/Workout.tsx src/screens/Workout.test.tsx
git commit -m "feat(workout): 전체 진행바를 상단 얇게 고정(스크롤해도 보임)"
```

---

## Task 2: 루틴 편집 카드에서 바로 종목 변경 (Feature C)

**Files:**
- Modify: `src/screens/RoutineEdit.tsx` (카드 이름을 탭 가능한 버튼으로, 세부 설정의 종목변경 버튼 제거)
- Test: `src/screens/RoutineEdit.test.tsx` (swap 헬퍼·다중카드 테스트를 새 흐름으로 갱신 + 신규 2건)

**Interfaces:**
- Consumes: 기존 `pickerFor`(`'add'|number|null`), `setPickerFor`, `pickExercise`, `pickerExclude`, ExercisePicker 렌더(`:489-492`).
- Produces: 카드 헤더의 "종목 변경 ▾" 어포던스(세부 설정 펼치지 않아도 보임), 1카드당 1개.

- [ ] **Step 1: 기존 swap 헬퍼를 새 흐름으로 갱신**

`src/screens/RoutineEdit.test.tsx`의 `swapByName`(현 `:49-54`)을 워크아웃 테스트와 동일한 "이름 탭" 흐름으로 교체:

```tsx
/** cardIdx 카드의 이름을 눌러(종목 변경) 픽커를 열고 이름으로 교체한다 */
async function swapByName(name: string, cardIdx = 0) {
  fireEvent.click(screen.getAllByText(/종목 변경/)[cardIdx])
  fireEvent.click(await screen.findByText(name, { selector: '.picker-name' }))
}
```

- [ ] **Step 2: 다중 카드 테스트에서 불필요한 세부설정 펼치기 제거**

같은 파일 "종목 변경 후보에서 다른 카드에 담긴 운동은 빠진다"(현 `:99-107`)에서 `openDetail(0)` 줄을 삭제:

```tsx
  it('종목 변경 후보에서 다른 카드에 담긴 운동은 빠진다(자기 자신은 보인다)', async () => {
    renderNew()
    await addByName('벤치프레스')
    await addByName('인클라인 벤치프레스')
    fireEvent.click(screen.getAllByText(/종목 변경/)[0]) // 첫 카드 이름 탭 → 변경 픽커
    expect(inPicker('벤치프레스')).toBeInTheDocument() // 자기 자신
    expect(inPicker('인클라인 벤치프레스')).not.toBeInTheDocument() // 다른 카드에 담김
  })
```

- [ ] **Step 3: 신규 실패 테스트 2건 추가** — `describe` 블록 끝에

```tsx
  it('세부 설정을 펼치지 않아도 카드에서 바로 종목 변경이 보인다', async () => {
    renderNew()
    await addByName('벤치프레스')
    expect(screen.getByText(/종목 변경/)).toBeInTheDocument()
  })

  it('세부 설정에는 종목 변경이 없다(휴식·세트별만, 중복 없음)', async () => {
    renderNew()
    await addByName('벤치프레스')
    openDetail(0)
    expect(screen.getByText('세트별로 다르게')).toBeInTheDocument()
    expect(screen.getAllByText(/종목 변경/)).toHaveLength(1) // 카드 상단 1개뿐
  })
```

- [ ] **Step 4: 실패 확인**

Run: `npx vitest run src/screens/RoutineEdit.test.tsx`
Expected: FAIL — "세부 설정을 펼치지 않아도…"는 종목 변경 미발견, swap 헬퍼 쓰는 기존 테스트도 실패(아직 카드에 종목 변경 없음).

- [ ] **Step 5: 구현 — 카드 이름을 탭 가능한 종목 변경 버튼으로**

`src/screens/RoutineEdit.tsx`의 카드 헤더(현 `:351-360`)를 교체. 이름 블록을 버튼화(워크아웃 `:855-859` 패턴 이식), `.title-lg`/`.small-muted` 클래스는 유지(테스트 셀렉터 호환):

```tsx
              <div className="between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
                {ex ? (
                  <button type="button" className="exname" style={{ minWidth: 0, textAlign: 'left' }}
                    onClick={() => setPickerFor(pickerFor === idx ? null : idx)} aria-label={`${ex.name} 종목 변경`}>
                    <span className="title-lg" style={{ display: 'block' }}>{ex.name}</span>
                    <span className="small-muted" style={{ display: 'block' }}>{EQUIPMENT_LABELS[ex.equipment]} · {ex.muscle}</span>
                    <span style={{ display: 'block', marginTop: 2, color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>종목 변경 {pickerFor === idx ? '▴' : '▾'}</span>
                  </button>
                ) : (
                  <div style={{ minWidth: 0 }}>
                    <div className="title-lg">(삭제된 운동)</div>
                  </div>
                )}
                <div className="row" style={{ gap: 5, flex: '0 0 auto' }}>
                  <button style={reorderBtn(idx === 0)} onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="위로">↑</button>
                  <button style={reorderBtn(last)} onClick={() => move(idx, 1)} disabled={last} aria-label="아래로">↓</button>
                </div>
              </div>
```

- [ ] **Step 6: 구현 — 세부 설정에서 종목 변경 버튼 제거**

같은 파일 세부 설정 블록(현 `:458-466`)에서 `{ex && (<button … 종목 변경 …>)}`을 삭제. 휴식(초) Stepper와 "세트별로 다르게" 토글은 그대로 둔다. ExercisePicker 렌더(현 `:489-492`, `pickerFor === idx`)는 변경 없음 — 이제 이름 탭으로 열린다.

- [ ] **Step 7: 통과 확인**

Run: `npx vitest run src/screens/RoutineEdit.test.tsx`
Expected: PASS — 갱신·신규 포함 전부. ("맨몸으로 바꾸면 무게가 0…", "종목 변경으로 교체…" 등 swap 헬퍼 기반 테스트 녹색.)

- [ ] **Step 8: 커밋**

```bash
git add src/screens/RoutineEdit.tsx src/screens/RoutineEdit.test.tsx
git commit -m "feat(routine-edit): 카드 이름 탭으로 바로 종목 변경(세부 설정 속 버튼 제거)"
```

---

## Task 3: 운동 중 세트 되돌리기(체크 탭)·세트 삭제 (Feature E)

**Files:**
- Modify: `src/components/CompletedSetRow.tsx` (옵셔널 `onUndo`/`onDelete` 추가 — 체크 버튼·⋯ 삭제 메뉴)
- Modify: `src/screens/Workout.tsx` (`uncompleteSet` 추가, CompletedSetRow에 onUndo/onDelete 전달)
- Test: `src/screens/Workout.test.tsx`

**Interfaces:**
- Consumes: 기존 `removeSet(ei,si)`(Workout.tsx:547), `draftAt`, `e.sets`/`e.drafts`.
- Produces: `Workout.uncompleteSet(ei: number, si: number): void` — 완료 세트를 미완료로 되돌리고 draft를 기록값으로 시드. CompletedSetRow props `onUndo?: () => void`, `onDelete?: () => void`(undefined면 삭제 메뉴 없음).

- [ ] **Step 1: 실패 테스트 2건 작성** — `src/screens/Workout.test.tsx` 끝에

```tsx
  it('완료한 세트의 체크를 누르면 되돌려져 그 값으로 다시 입력할 수 있다', async () => {
    renderWorkout()
    await addExercise() // 벤치 3세트
    fireEvent.change(screen.getAllByLabelText('무게')[0], { target: { value: '50' } })
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1세트(50) 완료 → 2세트로 이동
    expect(screen.getByText('2세트 · 다음')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('완료 취소')) // 1세트 체크 탭 → 되돌리기
    expect(screen.getByText('1세트 · 다음')).toBeInTheDocument()
    expect((screen.getByLabelText('무게') as HTMLInputElement).value).toBe('50') // 기록값 시드
  })

  it('완료한 세트를 ⋯ 메뉴에서 삭제할 수 있다', async () => {
    renderWorkout()
    await addExercise() // 3세트
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1세트 완료 → 완료행 생김
    fireEvent.click(screen.getByLabelText('1세트 더보기'))
    fireEvent.click(screen.getByText('세트 삭제'))
    expect(screen.queryByLabelText('완료 취소')).not.toBeInTheDocument() // 완료행 사라짐
    expect(screen.getByText('0/2')).toBeInTheDocument() // 3→2세트, 완료 0
  })
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/screens/Workout.test.tsx -t "완료한 세트"`
Expected: FAIL — `완료 취소` 라벨/`1세트 더보기` 미발견.

- [ ] **Step 3: 구현 — CompletedSetRow에 옵셔널 onUndo/onDelete**

`src/components/CompletedSetRow.tsx`를 아래로 교체(기존 onEdit 동작 유지 + 체크 버튼화 + 삭제 메뉴). 새 props는 옵셔널이라 Session/HistoryDetailSheet는 무변경:

```tsx
import { useState, type CSSProperties } from 'react'
import type { SetRecord } from '../types'
import NumberField from './NumberField'

interface Props {
  index: number
  set: SetRecord
  weighted: boolean
  /** 무게·횟수를 그 자리에서 수정(드롭·건너뜀은 표시만). */
  onEdit: (weight: number, reps: number) => void
  /** 체크(✓) 탭 → 완료 취소(되돌리기). 없으면 체크는 표시만. */
  onUndo?: () => void
  /** ⋯ 메뉴 → 세트 삭제. 없으면 메뉴 없음(마지막 1세트 보호 등). */
  onDelete?: () => void
}

const menuWrap: CSSProperties = {
  position: 'absolute', right: 0, top: '100%', zIndex: 30, marginTop: 4,
  background: '#fff', border: '1px solid var(--border)', borderRadius: 10,
  boxShadow: '0 6px 20px rgba(0,0,0,.12)', padding: 6, minWidth: 120,
}
const menuItem: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '9px 11px', borderRadius: 8,
  background: 'transparent', border: 'none', fontSize: 13, fontWeight: 600,
  color: '#dc2626', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
}
const dotsBtn: CSSProperties = {
  marginLeft: 'auto', border: 'none', background: 'transparent', cursor: 'pointer',
  color: 'var(--muted)', fontWeight: 800, padding: '2px 8px', lineHeight: 1, minHeight: 0, boxShadow: 'none',
}
const undoStyle: CSSProperties = { border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }

/** 완료된 세트 한 줄. 일반은 인라인 수정, 드롭은 체인 표시, 건너뜀은 라벨. 체크 탭=되돌리기, ⋯=삭제. */
export default function CompletedSetRow({ index, set, weighted, onEdit, onUndo, onDelete }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)

  const dot = (cls: string, content: string) =>
    onUndo
      ? <button className={cls} aria-label="완료 취소" onClick={onUndo} style={undoStyle}>{content}</button>
      : <span className={cls}>{content}</span>

  const menu = onDelete ? (
    <span style={{ position: 'relative' }}>
      <button aria-label={`${index + 1}세트 더보기`} onClick={() => setMenuOpen((o) => !o)} style={dotsBtn}>⋯</button>
      {menuOpen && (
        <div style={menuWrap}>
          <button style={menuItem} onClick={() => { setMenuOpen(false); onDelete() }}>세트 삭제</button>
        </div>
      )}
    </span>
  ) : null

  if (set.status === 'skipped') {
    return (
      <div className="setrow-done skip">
        {dot('setdot skip', String(index + 1))}
        <span className="setrow-label skip">건너뜀</span>
        {menu}
      </div>
    )
  }
  if (set.drops && set.drops.length > 0) {
    return (
      <div className="setrow-done">
        {dot('setdot done', '✓')}
        <span className="setrow-label" style={{ minWidth: 0 }}>
          <span className="badge" style={{ marginRight: 6, background: 'var(--accent-tint)', color: 'var(--accent)' }}>드롭</span>
          {set.drops.map((d) => `${d.weight}kg×${d.reps}`).join(' → ')}
        </span>
        {menu}
      </div>
    )
  }
  return (
    <div className="setrow-done">
      {dot('setdot done', '✓')}
      <div className="setrow-vals">
        {weighted && (
          <>
            <span className="setval"><NumberField decimal value={set.weight} onChange={(n) => onEdit(n, set.reps)} ariaLabel={`${index + 1}세트 무게`} /><span className="u">kg</span></span>
            <span className="setval-x">×</span>
          </>
        )}
        <span className="setval"><NumberField value={set.reps} onChange={(n) => onEdit(weighted ? set.weight : 0, n)} ariaLabel={`${index + 1}세트 횟수`} /><span className="u">회</span></span>
      </div>
      {menu}
    </div>
  )
}
```

- [ ] **Step 4: 구현 — Workout에 uncompleteSet 추가**

`src/screens/Workout.tsx`의 `editCompletedSet`(현 `:516-528`) 바로 뒤에 추가:

```tsx
  // 완료 세트의 체크를 누르면 미완료로 되돌린다(휴식은 건드리지 않음). 기록값으로 draft 시드.
  function uncompleteSet(ei: number, si: number) {
    setWork((w) => {
      const next = w.slice()
      const e = next[ei]
      const rec = e.sets[si]
      if (!rec) return w
      const sets = e.sets.slice()
      sets[si] = null
      const drafts = (e.drafts ?? sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps }))).slice()
      drafts[si] = { weight: rec.weight, reps: rec.reps, ...(rec.drops ? { drops: rec.drops } : {}) }
      next[ei] = { ...e, sets, drafts }
      return next
    })
  }
```

- [ ] **Step 5: 구현 — CompletedSetRow 호출에 onUndo/onDelete 전달**

같은 파일 완료 세트 렌더(현 `:885-888`)를 교체:

```tsx
                  if (set != null) {
                    return <CompletedSetRow key={si} index={si} set={set} weighted={weighted}
                      onEdit={(w, r) => editCompletedSet(ei, si, w, r)}
                      onUndo={() => uncompleteSet(ei, si)}
                      onDelete={e.sets.length > 1 ? () => removeSet(ei, si) : undefined} />
                  }
```

- [ ] **Step 6: 통과 확인 + 회귀**

Run: `npx vitest run src/screens/Workout.test.tsx src/screens/Session.test.tsx src/components`
Expected: PASS — 신규 2건 통과. 기존 "완료한 세트의 무게를 그 자리에서 수정(되돌리기 대신)"·드롭세트 테스트 녹색(되돌리기 텍스트 부재 유지, '세트 메뉴'는 활성 세트만).

- [ ] **Step 7: 커밋**

```bash
git add src/components/CompletedSetRow.tsx src/screens/Workout.tsx src/screens/Workout.test.tsx
git commit -m "feat(workout): 완료 세트 체크 탭으로 되돌리기 + ⋯로 세트 삭제"
```

---

## Task 4: 추천 모달 운동별 선택 적용 (Feature B)

**Files:**
- Modify: `src/components/StartSuggestModal.tsx` (행별 체크박스·기본 전부 해제·버튼 2종)
- Test: `src/screens/Workout.test.tsx`

**Interfaces:**
- Consumes: 기존 `StartSuggestionRow[]`, `onAccept(weightById)`, `onKeep()`. `applyPending`(Workout.tsx:378)은 맵에 없는 운동은 건너뛰어 원래 무게 유지.
- Produces: 모달 버튼 "선택 적용하고 시작"(≥1 체크 시 활성, 선택분만 담은 맵으로 onAccept) / "추천 없이 시작"(onKeep). 행 체크박스 `role="checkbox"` `aria-label="<운동명> 적용"`.

- [ ] **Step 1: 실패 테스트 2건 작성** — `src/screens/Workout.test.tsx` 끝에. 헬퍼(천장 세션 루틴 시작)는 인라인으로:

```tsx
  async function startCeilingRoutine() {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
    const ceil = [
      { status: 'done' as const, weight: 60, reps: 12 },
      { status: 'done' as const, weight: 60, reps: 12 },
      { status: 'done' as const, weight: 60, reps: 12 },
    ]
    for (const d of [day(5), day(2)]) {
      await addSession({ routineId: 0, date: d, note: '', entries: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, sets: ceil }] })
    }
    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.rr-name' }))
    await screen.findByText('오늘은 무게를 조정해볼까요?')
  }

  it('추천 모달은 기본 전부 해제 — 체크 없이는 적용 버튼이 비활성', async () => {
    await startCeilingRoutine()
    expect(screen.getByText('선택 적용하고 시작')).toBeDisabled()
  })

  it('체크 안 하고 추천 없이 시작하면 원래 무게(60)로 시작한다', async () => {
    await startCeilingRoutine()
    fireEvent.click(screen.getByText('추천 없이 시작'))
    await screen.findByText('벤치프레스', { selector: '.title-lg' })
    expect((screen.getByLabelText('무게') as HTMLInputElement).value).toBe('60')
  })

  it('운동을 체크해 적용하면 제안 무게로 시작한다', async () => {
    await startCeilingRoutine()
    const suggested = (screen.getByLabelText('벤치프레스 제안 무게') as HTMLInputElement).value
    expect(Number(suggested)).toBeGreaterThan(60)
    fireEvent.click(screen.getByLabelText('벤치프레스 적용')) // 체크
    fireEvent.click(screen.getByText('선택 적용하고 시작'))
    await screen.findByText('벤치프레스', { selector: '.title-lg' })
    expect((screen.getByLabelText('무게') as HTMLInputElement).value).toBe(suggested)
  })
```

- [ ] **Step 2: 실패 확인**

Run: `npx vitest run src/screens/Workout.test.tsx -t "추천 모달은 기본 전부 해제"`
Expected: FAIL — "선택 적용하고 시작" 버튼 미발견(현재는 "이대로 시작").

- [ ] **Step 3: 구현 — StartSuggestModal 선택 적용**

`src/components/StartSuggestModal.tsx`를 교체. 체크 상태 추가, 행 헤더에 체크박스, 푸터 버튼 2종:

```tsx
import { useState } from 'react'
import type { StartSuggestionRow } from '../logic/startSuggestions'
import NumberField from './NumberField'

interface Props {
  rows: StartSuggestionRow[]
  // 수락: 선택한 운동만 담은 운동ID→무게 맵. 거절: 빈 적용(onKeep)
  onAccept: (weightById: Record<number, number>) => void
  onKeep: () => void
}

export default function StartSuggestModal({ rows, onAccept, onKeep }: Props) {
  const [values, setValues] = useState<Record<number, number>>(
    () => Object.fromEntries(rows.map((r) => [r.exerciseId, r.suggestedWeight])),
  )
  // 기본 전부 해제 — 사용자가 적용할 운동만 고른다.
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const toggle = (id: number) =>
    setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  function applySelected() {
    const picked: Record<number, number> = {}
    for (const id of selected) picked[id] = values[id]
    onAccept(picked)
  }

  return (
    <div className="sheet-backdrop">
      <style>{`.stepper.suggest-box input{font-size:18px}`}</style>
      <div className="sheet" style={{ overflowY: 'auto' }}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: 4 }}>오늘은 무게를 조정해볼까요?</div>
        <p className="muted" style={{ margin: '0 0 18px', fontSize: '.81rem', lineHeight: 1.55 }}>
          적용할 운동만 골라 체크하세요. 체크 안 하면 원래 무게로 시작해요.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 20 }}>
        {rows.map((r) => {
          const pill = r.raised
            ? { icon: '▲', label: '증량 추천', color: 'var(--green-600)', bg: 'var(--green-bg)', border: 'var(--green)' }
            : { icon: '▼', label: '감량 · 참고', color: 'var(--amber)', bg: 'var(--warn-bg)', border: 'var(--amber)' }
          const isSel = selected.has(r.exerciseId)
          return (
            <div key={r.exerciseId}
              style={{
                background: '#fff',
                border: `1px solid ${isSel ? pill.border : 'var(--border)'}`,
                borderRadius: 15, padding: '15px 16px',
              }}>
              <div className="row between" style={{ alignItems: 'center', marginBottom: 9 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <button type="button" role="checkbox" aria-checked={isSel} aria-label={`${r.name} 적용`}
                    onClick={() => toggle(r.exerciseId)}
                    style={{
                      width: 22, height: 22, flex: '0 0 auto', borderRadius: 6, padding: 0, cursor: 'pointer',
                      border: `1.5px solid ${isSel ? pill.border : 'var(--border)'}`,
                      background: isSel ? pill.border : '#fff', color: '#fff', fontWeight: 800, fontSize: 13, lineHeight: 1,
                    }}>{isSel ? '✓' : ''}</button>
                  <span style={{ fontWeight: 700, fontSize: '.94rem', color: 'var(--ink)' }}>{r.name}</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {r.lowConfidence && <span className="badge warn">참고</span>}
                  <span style={{ fontWeight: 600, fontSize: '.69rem', color: pill.color, background: pill.bg, borderRadius: 7, padding: '4px 9px', whiteSpace: 'nowrap' }}>
                    {pill.icon} {pill.label}
                  </span>
                </span>
              </div>

              <div className="row" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="num-font" style={{ fontWeight: 700, fontSize: '.94rem', color: 'var(--slate-400)', textDecoration: 'line-through' }}>{r.baseWeight}kg</span>
                <span style={{ fontWeight: 700, color: 'var(--faint)' }}>→</span>
                <span className="stepper suggest-box"
                  style={{ display: 'inline-flex', alignItems: 'baseline', gap: 1, background: pill.bg, border: `1.5px solid ${pill.border}`, borderRadius: 9, padding: '6px 11px' }}>
                  <NumberField decimal ariaLabel={`${r.name} 제안 무게`} value={values[r.exerciseId]}
                    onChange={(n) => setValues((v) => ({ ...v, [r.exerciseId]: n }))} />
                  <span style={{ fontWeight: 600, fontSize: '.69rem', color: 'var(--muted)' }}>kg</span>
                </span>
              </div>
              <div style={{ fontWeight: 500, fontSize: '.72rem', color: 'var(--muted)', marginTop: 8, lineHeight: 1.5 }}>{r.reason}</div>
            </div>
          )
        })}
        </div>

        <button className="primary block" disabled={selected.size === 0} onClick={applySelected}>
          선택 적용하고 시작{selected.size > 0 ? ` (${selected.size})` : ''}
        </button>
        <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }} onClick={onKeep}>
          추천 없이 시작
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: 통과 확인 + 회귀**

Run: `npx vitest run src/screens/Workout.test.tsx`
Expected: PASS — 신규 3건 통과. 기존 "무게 추천 OFF면…모달이 안 뜬다" 녹색(모달 미표시 경로 무변경).

- [ ] **Step 5: 커밋**

```bash
git add src/components/StartSuggestModal.tsx src/screens/Workout.test.tsx
git commit -m "feat(suggest): 추천 모달 운동별 선택 적용(기본 전부 해제)"
```

---

## Task 5: 추천 거절 누적 → 끄기 제안 팝업 (Feature A)

**Files:**
- Modify: `src/types.ts` (`Settings`에 `recDeclineStreak?`, `recNeverAskDisable?`)
- Create: `src/logic/recDecline.ts` (순수 판정)
- Create: `src/logic/recDecline.test.ts` (단위 테스트)
- Modify: `src/screens/Workout.tsx` (수락=리셋, 거절=증가/팝업, 끄기 팝업 UI)
- Test: `src/screens/Workout.test.tsx` (통합)

**Interfaces:**
- Consumes: `Settings`(types.ts), `getSettings`/`saveSettings`(repo.ts), 기존 `applyPending`·`pending`·`goalSettings`·`commitStart`.
- Produces:
  - `REC_DECLINE_LIMIT = 3`
  - `onRecAccept(s: Settings): Settings` — 거절 연속 0으로 리셋(이미 0이면 동일 객체)
  - `onRecDecline(s: Settings): { next: Settings; ask: boolean }` — 영구면제면 무변경/ask=false; 아니면 streak+1, LIMIT 도달 시 ask=true+streak 0
  - Workout: `askDisableRec` 상태 + 끄기 팝업(텍스트 `무게 추천을 끌까요`, 버튼 `네, 꺼주세요`/`아니요, 계속 받을게요`)

- [ ] **Step 1: Settings 필드 추가**

`src/types.ts`의 `Settings` 인터페이스(현 `:130-145`), `bodyLogFields?` 아래에 추가:

```tsx
  /** 무게 추천을 안 쓴(원래 무게로 시작) 연속 횟수. 적용하면 0으로 리셋. */
  recDeclineStreak?: number
  /** 끄기 제안 팝업을 영구히 안 띄움(팝업에서 '계속 받을게요' 선택 시 true). 끄려면 설정에서. */
  recNeverAskDisable?: boolean
```

- [ ] **Step 2: 순수 판정 단위 테스트 작성** — `src/logic/recDecline.test.ts` 생성

```tsx
import { describe, it, expect } from 'vitest'
import { onRecAccept, onRecDecline, REC_DECLINE_LIMIT } from './recDecline'
import { DEFAULT_SETTINGS } from '../types'

const base = { ...DEFAULT_SETTINGS }

describe('recDecline', () => {
  it('거절 한도는 3', () => {
    expect(REC_DECLINE_LIMIT).toBe(3)
  })

  it('거절: 0→1, 팝업 없음', () => {
    expect(onRecDecline({ ...base })).toEqual({ next: { ...base, recDeclineStreak: 1 }, ask: false })
  })

  it('거절: 1→2, 팝업 없음', () => {
    const r = onRecDecline({ ...base, recDeclineStreak: 1 })
    expect(r).toEqual({ next: { ...base, recDeclineStreak: 2 }, ask: false })
  })

  it('거절: 2→한도 도달이면 팝업 + streak 0 리셋', () => {
    const r = onRecDecline({ ...base, recDeclineStreak: 2 })
    expect(r.ask).toBe(true)
    expect(r.next.recDeclineStreak).toBe(0)
  })

  it('영구 면제면 거절해도 무변경·팝업 없음', () => {
    const s = { ...base, recDeclineStreak: 2, recNeverAskDisable: true }
    expect(onRecDecline(s)).toEqual({ next: s, ask: false })
  })

  it('수락: streak를 0으로 리셋', () => {
    expect(onRecAccept({ ...base, recDeclineStreak: 2 }).recDeclineStreak).toBe(0)
  })

  it('수락: 이미 0이면 동일 객체(불필요한 저장 방지)', () => {
    const s = { ...base }
    expect(onRecAccept(s)).toBe(s)
  })
})
```

- [ ] **Step 3: 실패 확인**

Run: `npx vitest run src/logic/recDecline.test.ts`
Expected: FAIL — `Cannot find module './recDecline'`.

- [ ] **Step 4: 순수 판정 구현** — `src/logic/recDecline.ts` 생성

```tsx
import type { Settings } from '../types'

/** 무게 추천을 연속으로 안 쓰면(원래 무게로 시작) 이 횟수에서 끄기 제안. */
export const REC_DECLINE_LIMIT = 3

/** 추천을 적용함(수락) → 거절 연속 카운트 리셋. 이미 0이면 동일 객체 반환. */
export function onRecAccept(s: Settings): Settings {
  return (s.recDeclineStreak ?? 0) === 0 ? s : { ...s, recDeclineStreak: 0 }
}

/**
 * 추천을 안 씀(거절). 영구 면제면 아무것도 안 함.
 * 연속이 한도에 도달하면 끄기 팝업(ask=true)과 함께 카운트를 0으로 리셋한다.
 */
export function onRecDecline(s: Settings): { next: Settings; ask: boolean } {
  if (s.recNeverAskDisable) return { next: s, ask: false }
  const streak = (s.recDeclineStreak ?? 0) + 1
  if (streak >= REC_DECLINE_LIMIT) return { next: { ...s, recDeclineStreak: 0 }, ask: true }
  return { next: { ...s, recDeclineStreak: streak }, ask: false }
}
```

- [ ] **Step 5: 단위 테스트 통과 확인**

Run: `npx vitest run src/logic/recDecline.test.ts`
Expected: PASS (7건).

- [ ] **Step 6: 통합 실패 테스트 작성** — `src/screens/Workout.test.tsx` 끝에. (Task 4의 `startCeilingRoutine` 헬퍼 재사용. 없으면 Task 4 먼저.)

```tsx
  it('추천을 거절하면 팝업 없이 거절 연속만 오른다(3 미만)', async () => {
    await startCeilingRoutine()
    fireEvent.click(screen.getByText('추천 없이 시작'))
    await waitFor(async () => expect((await getSettings()).recDeclineStreak).toBe(1))
    expect(screen.queryByText(/무게 추천을 끌까요/)).not.toBeInTheDocument()
  })

  it('3번째 거절이면 끄기 팝업이 뜨고, 계속 받으면 영구히 안 뜬다', async () => {
    const s0 = await getSettings(); await saveSettings({ ...s0, recDeclineStreak: 2 })
    await startCeilingRoutine()
    fireEvent.click(screen.getByText('추천 없이 시작')) // 3번째 거절
    expect(await screen.findByText(/무게 추천을 끌까요/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('아니요, 계속 받을게요'))
    await waitFor(async () => {
      const cur = await getSettings()
      expect(cur.recNeverAskDisable).toBe(true)
      expect(cur.suggestWeight).not.toBe(false) // 추천은 유지
      expect(cur.recDeclineStreak).toBe(0)
    })
  })

  it('끄기 팝업에서 꺼주세요를 누르면 무게 추천이 꺼진다', async () => {
    const s0 = await getSettings(); await saveSettings({ ...s0, recDeclineStreak: 2 })
    await startCeilingRoutine()
    fireEvent.click(screen.getByText('추천 없이 시작'))
    fireEvent.click(await screen.findByText('네, 꺼주세요'))
    await waitFor(async () => expect((await getSettings()).suggestWeight).toBe(false))
  })

  it('추천을 적용하면 거절 연속이 0으로 리셋되고 팝업이 안 뜬다', async () => {
    const s0 = await getSettings(); await saveSettings({ ...s0, recDeclineStreak: 2 })
    await startCeilingRoutine()
    fireEvent.click(screen.getByLabelText('벤치프레스 적용'))
    fireEvent.click(screen.getByText('선택 적용하고 시작'))
    await waitFor(async () => expect((await getSettings()).recDeclineStreak).toBe(0))
    expect(screen.queryByText(/무게 추천을 끌까요/)).not.toBeInTheDocument()
  })
```

- [ ] **Step 7: 실패 확인**

Run: `npx vitest run src/screens/Workout.test.tsx -t "거절 연속"`
Expected: FAIL — 거절해도 settings 미변경(아직 미배선).

- [ ] **Step 8: 구현 — import + 상태 추가**

`src/screens/Workout.tsx` 상단 import에 추가:

```tsx
import { onRecAccept, onRecDecline } from '../logic/recDecline'
```

상태 선언부(현 `:115-118` 근처, `pickerFor`/`setMenu` 옆)에 추가:

```tsx
  // 추천 끄기 제안 팝업(거절 한도 도달 시). 운동 시작 후 위에 뜬다.
  const [askDisableRec, setAskDisableRec] = useState(false)
```

- [ ] **Step 9: 구현 — 설정 저장 헬퍼 + 수락/거절 배선**

`applyPending`(현 `:378-389`)을 교체(수락=리셋 저장 추가):

```tsx
  // 무게 추천 설정 저장(로컬 state + IndexedDB). goalSettings 없으면 무시.
  function persistSettings(next: Settings) {
    setGoalSettings(next)
    void saveSettings(next)
  }

  // 모달 "선택 적용하고 시작": 선택한 운동 무게 반영 + 거절 연속 리셋(수락)
  function applyPending(weightById: Record<number, number>) {
    if (!pending) return
    const entries = pending.built.entries.map((e) => {
      const nw = weightById[e.exerciseId]
      if (nw == null || nw <= 0 || e.setTargets) return e
      const drafts = (e.drafts ?? e.sets.map(() => ({ weight: e.targetWeight, reps: e.targetReps })))
        .map((d, i) => (e.sets[i] == null ? { weight: nw, reps: d.reps } : d))
      return { ...e, targetWeight: nw, drafts }
    })
    commitStart({ ...pending.built, entries })
    setPending(null)
    if (goalSettings) persistSettings(onRecAccept(goalSettings))
  }

  // 모달 "추천 없이 시작": 원래 무게로 시작 + 거절 연속 증가(한도면 끄기 팝업)
  function keepOriginal() {
    if (!pending) return
    commitStart(pending.built)
    setPending(null)
    if (goalSettings) {
      const { next, ask } = onRecDecline(goalSettings)
      persistSettings(next)
      if (ask) setAskDisableRec(true)
    }
  }
```

모달 렌더(현 `:650-658`)의 `onKeep`을 새 함수로 교체:

```tsx
  if (pending) {
    return (
      <StartSuggestModal
        rows={pending.rows}
        onAccept={applyPending}
        onKeep={keepOriginal}
      />
    )
  }
```

- [ ] **Step 10: 구현 — 끄기 팝업 UI**

메인 진행 화면 return의 `{bodyPrompt && (...)}`(현 `:768-770`) 바로 아래에 추가(같은 오버레이 패턴):

```tsx
      {askDisableRec && goalSettings && (
        <div className="sheet-backdrop">
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 6 }}>무게 추천을 끌까요?</div>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: '.84rem', lineHeight: 1.55 }}>
              최근에 추천을 거의 안 쓰셨어요. 끄면 시작할 때 더 이상 안 물어봐요. 나중에 설정에서 다시 켤 수 있어요.
            </p>
            <button className="primary block" onClick={() => { persistSettings({ ...goalSettings, suggestWeight: false }); setAskDisableRec(false) }}>
              네, 꺼주세요
            </button>
            <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }}
              onClick={() => { persistSettings({ ...goalSettings, recNeverAskDisable: true }); setAskDisableRec(false) }}>
              아니요, 계속 받을게요
            </button>
          </div>
        </div>
      )}
```

- [ ] **Step 11: 통과 확인 + 전체 회귀**

Run: `npx vitest run`
Expected: PASS — 전체 스위트 녹색(신규 A 4건·단위 7건 포함).

- [ ] **Step 12: 타입체크/린트**

Run: `npx tsc -b --noEmit && npx eslint src/logic/recDecline.ts src/screens/Workout.tsx src/components/StartSuggestModal.tsx src/components/CompletedSetRow.tsx src/screens/RoutineEdit.tsx`
Expected: 에러 없음.

- [ ] **Step 13: 커밋**

```bash
git add src/types.ts src/logic/recDecline.ts src/logic/recDecline.test.ts src/screens/Workout.tsx src/screens/Workout.test.tsx
git commit -m "feat(suggest): 추천 3연속 거절 시 끄기 제안 팝업(적용=리셋·계속받기=영구면제)"
```

---

## Self-Review (작성자 점검 완료)

**1. Spec 커버리지:** A=Task5, B=Task4, C=Task2, D=Task1, E=Task3. 질문 2건(세트별·자유운동)은 "현행 유지"로 비목표 — 코드 변경 없음(Global Constraints에 명시). 결정 로그 6항목 모두 반영(영구면제=팝업 거절, 수락=리셋, 기본 전부 해제, 얇은 상단바, 세트별 제외 유지, 체크 탭 되돌리기).

**2. 플레이스홀더:** 없음. 모든 step에 실제 코드/명령/기대결과 포함.

**3. 타입 일관성:** `onRecAccept`/`onRecDecline`/`REC_DECLINE_LIMIT` 시그니처가 Task5 전반에서 일치. `uncompleteSet(ei,si)`·CompletedSetRow `onUndo?`/`onDelete?` 일치. 모달 `onAccept(weightById)` 시그니처 불변(선택분만 담아 호출) → `applyPending` 호환.

**4. 회귀 영향:** 기존 테스트 중 (a) RoutineEdit swap 헬퍼/다중카드 → Task2에서 갱신, (b) 모달 버튼 텍스트·진행바·되돌리기 텍스트를 참조하는 기존 테스트 없음(grep 확인), (c) CompletedSetRow 새 props 옵셔널 → Session/HistoryDetailSheet 무변경.

## 비목표
- 세트별 무게 루틴/자유운동 추천 확장.
- 추천 자동 적용.
- 끄기 팝업 외 코치마크.
