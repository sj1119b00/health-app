import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, listExercises, saveRoutine, addSession, getSettings, saveSettings, listAllSessions } from '../repo'
import { gritToday } from '../logic/grit'
import Workout from './Workout'
import AppDialog from '../components/AppDialog'
import { clearDialogs } from '../lib/dialog'
import { stopRestAlerts } from '../lib/restAlerts'

vi.mock('../lib/restAlerts', () => ({ stopRestAlerts: vi.fn() }))

beforeEach(async () => {
  cleanup()
  clearDialogs() // 이전 테스트에서 남은 다이얼로그 큐 비우기
  localStorage.clear()
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderWorkout() {
  return render(
    <MemoryRouter initialEntries={['/workout']}>
      <Routes><Route path="/workout" element={<Workout />} /></Routes>
      <AppDialog />
    </MemoryRouter>,
  )
}

const inPicker = (name: string) => screen.queryByText(name, { selector: '.picker-name' })
const asCard = (name: string) => screen.queryByText(name, { selector: 'h2.rdw-exname' })

/** 빈 화면 '루틴 없이 시작' 카드 또는 진행중 '＋ 운동 추가'로 검색 픽커를 연다 */
async function openAddPicker() {
  // 진행 중이면 상단 '＋' 운동 추가 탭을, 빈 화면이면 '루틴 없이 시작' 카드를 누른다.
  const addTab = screen.queryByLabelText('운동 추가')
  if (addTab) { fireEvent.click(addTab); return }
  // 빈 화면(로딩 후 등장)을 기다렸다가 '루틴 없이 시작'을 누른다.
  fireEvent.click(await screen.findByText('루틴 없이 시작', { selector: '.title-lg' }))
}
/** 검색 픽커에서 이름으로 골라 담는다 */
async function addByName(name: string) {
  await openAddPicker()
  fireEvent.click(await screen.findByText(name, { selector: '.picker-name' }))
}
async function addExercise() { await addByName('벤치프레스') }

/** cardIdx 카드의 "교체 ⇄"를 눌러 픽커를 열고 이름으로 교체한다 */
async function swapByName(name: string, cardIdx = 0) {
  fireEvent.click(screen.getAllByText(/교체/)[cardIdx])
  fireEvent.click(await screen.findByText(name, { selector: '.picker-name' }))
}

describe('Workout 운동 추가/종목 변경 (루틴 편집과 같은 흐름)', () => {
  it('운동 추가를 누르면 검색 픽커가 열린다', async () => {
    renderWorkout()
    await openAddPicker()
    expect(screen.getByText('운동 고르기')).toBeInTheDocument()
    expect(screen.getByLabelText('운동 검색')).toBeInTheDocument()
    expect(asCard('벤치프레스')).not.toBeInTheDocument()
  })

  it('검색에서 고르면 운동이 담기고 픽커는 닫힌다', async () => {
    renderWorkout()
    await addExercise()
    expect(asCard('벤치프레스')).toBeInTheDocument()
    expect(screen.queryByText('운동 고르기')).not.toBeInTheDocument()
  })

  it('이미 담긴 운동은 후보에서 빠진다', async () => {
    renderWorkout()
    await addByName('벤치프레스')
    await openAddPicker()
    expect(inPicker('벤치프레스')).not.toBeInTheDocument()
    expect(inPicker('인클라인 벤치프레스')).toBeInTheDocument()
  })

  it('종목 변경으로 다른 운동으로 교체할 수 있다', async () => {
    renderWorkout()
    await addExercise()
    await swapByName('데드리프트')
    expect(asCard('데드리프트')).toBeInTheDocument()
    expect(asCard('벤치프레스')).not.toBeInTheDocument()
  })

  it('세트를 완료하면 완료 행에 미니 폭죽이 잠깐 떴다 사라진다', async () => {
    renderWorkout()
    await addExercise()
    expect(screen.queryByTestId('set-burst')).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    expect(screen.getByTestId('set-burst')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('set-burst')).not.toBeInTheDocument(), { timeout: 2000 })
  })

  it('교체를 연달아 할 수 있다 — A→B→C (한 번 바꾸면 못 바꾸던 회귀 방지)', async () => {
    renderWorkout()
    await addExercise()
    await swapByName('데드리프트')
    expect(asCard('데드리프트')).toBeInTheDocument()
    await swapByName('백스쿼트')
    expect(asCard('백스쿼트')).toBeInTheDocument()
    await swapByName('벤치프레스') // 원래 운동으로 되돌리기도 된다
    expect(asCard('벤치프레스')).toBeInTheDocument()
  })

  it('교체한 뒤 나갔다 다시 들어와도 또 바꿀 수 있다', async () => {
    const { unmount } = renderWorkout()
    await addExercise()
    await swapByName('데드리프트')
    unmount(); cleanup()
    renderWorkout()
    expect(await screen.findByText('데드리프트', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
    await swapByName('백스쿼트')
    expect(asCard('백스쿼트')).toBeInTheDocument()
  })

  it('세트를 완료해도 교체가 남고, 픽커가 열린 채 완료해도 닫히지 않는다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getByText(/교체/)) // 변경 픽커 열기
    expect(screen.getByText('운동 바꾸기')).toBeInTheDocument()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    expect(screen.getByText('운동 바꾸기')).toBeInTheDocument() // 열려 있던 픽커는 그대로
    fireEvent.click(await screen.findByText('데드리프트', { selector: '.picker-name' }))
    expect(asCard('데드리프트')).toBeInTheDocument()
    expect(screen.getByText(/교체/)).toBeInTheDocument() // 완료 세트가 있어도 또 바꿀 수 있다
  })

  it('완료 세트가 있어도 ⋯ 메뉴에 다른 운동으로 교체가 남는다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByLabelText('운동 메뉴'))
    expect(screen.getByText('다른 운동으로 교체')).toBeInTheDocument()
  })

  /** 완료행(↩ 있는 행)을 ⋯ → 수정하기로 무게·횟수를 고친다 */
  function editDoneSet(weight: string, reps?: string) {
    const doneRow = screen.getAllByLabelText('완료 취소')[0].closest('div')!
    fireEvent.click(within(doneRow).getByLabelText('세트 메뉴'))
    fireEvent.click(screen.getByText('수정하기 (무게·횟수)'))
    fireEvent.change(screen.getByLabelText('수정 무게'), { target: { value: weight } })
    if (reps) fireEvent.change(screen.getByLabelText('수정 횟수'), { target: { value: reps } })
    fireEvent.click(screen.getByText('수정 완료'))
  }

  it('완료 세트를 두고 A→B→C로 바꿔도 무게·횟수·세트 수·완료 상태가 그대로 저장된다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0]) // 1세트 완료
    editDoneSet('90', '7')

    await swapByName('데드리프트')
    await swapByName('백스쿼트')
    expect(asCard('백스쿼트')).toBeInTheDocument()
    expect(screen.getAllByLabelText('완료 취소')).toHaveLength(1) // 완료 1 + 미완료 2 그대로

    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })

    const squat = (await listExercises()).find((e) => e.name === '백스쿼트')!
    const entry = (await db.sessions.toArray())[0].entries[0]
    expect(entry.exerciseId).toBe(squat.id) // 바꾼 종목으로 기록된다
    expect(entry.sets).toHaveLength(3)
    expect(entry.sets[0].weight).toBe(90) // 교체가 적어둔 값을 지우지 않는다
    expect(entry.sets[0].reps).toBe(7)
  })

  it('완료 세트를 두고 원래 운동으로 되돌려도 값과 완료 상태가 그대로다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    editDoneSet('85', '6')
    await swapByName('데드리프트')
    await swapByName('벤치프레스') // 원래 운동으로 복귀
    expect(asCard('벤치프레스')).toBeInTheDocument()
    expect(screen.getAllByLabelText('완료 취소')).toHaveLength(1)
    // 되돌리기(완료 취소)도 교체 뒤 그대로 동작한다
    fireEvent.click(screen.getAllByLabelText('완료 취소')[0])
    expect(screen.queryAllByLabelText('완료 취소')).toHaveLength(0)
    expect(screen.getAllByLabelText('이 세트 완료')).toHaveLength(1) // 다시 입력 가능한 상태
  })

  it('맨몸 운동을 거쳐 다시 웨이트로 돌아와도 적어둔 무게가 남는다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    editDoneSet('80')
    await swapByName('풀업')       // 맨몸
    await swapByName('데드리프트') // 다시 웨이트
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    expect((await db.sessions.toArray())[0].entries[0].sets[0].weight).toBe(80)
  })

  it('완료 세트를 두고 교체한 뒤 나갔다 들어와도 그대로고 또 바꿀 수 있다', async () => {
    const { unmount } = renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    await swapByName('데드리프트')
    unmount(); cleanup()
    renderWorkout()
    expect(await screen.findByText('데드리프트', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
    expect(screen.getAllByLabelText('완료 취소')).toHaveLength(1) // 완료 상태 유지
    await swapByName('백스쿼트')
    expect(asCard('백스쿼트')).toBeInTheDocument()
  })

  it('운동 시작 화면은 다음 차례 루틴이 미리 선택돼 있고, 다른 루틴으로 바꿔서 진행할 수 있다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    const squat = exs.find((e) => e.name === '백스쿼트')!
    await saveRoutine({ name: '가슴 루틴', order: 0, exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }] })
    await saveRoutine({ name: '하체 루틴', order: 1, exercises: [{ exerciseId: squat.id!, targetWeight: 80, targetReps: 8, targetSets: 3, restSeconds: 90 }] })
    renderWorkout()
    // 기록이 없으면 첫 루틴이 오늘 차례 — 선택돼 있고 운동 목록이 펼쳐져 있다. 아직 시작은 안 한다.
    expect(await screen.findByRole('radio', { name: /가슴 루틴/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('오늘 차례')).toBeInTheDocument()
    expect(screen.getByText('벤치프레스')).toBeInTheDocument()
    expect(screen.queryByText('벤치프레스', { selector: 'h2.rdw-exname' })).not.toBeInTheDocument()
    // 다른 루틴으로 바꾸면 그 루틴의 운동이 보이고, 진행을 눌러야 시작한다.
    fireEvent.click(screen.getByRole('radio', { name: /하체 루틴/ }))
    expect(screen.getByRole('radio', { name: /하체 루틴/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByText('벤치프레스')).not.toBeInTheDocument()
    expect(screen.queryByText('백스쿼트', { selector: 'h2.rdw-exname' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    expect(await screen.findByText('백스쿼트', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
  })

  it('운동 시작 직후 내 루틴 목록이 보이고, 진행을 누르면 그 루틴으로 시작한다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.rr-name' }))
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    expect(await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
    expect(screen.queryByText('이 운동으로 진행')).not.toBeInTheDocument() // 시작 후 목록은 사라짐
    expect(screen.queryByText('📋 루틴 가져오기')).not.toBeInTheDocument() // 루틴으로 운동 중이면 가져오기 숨김
  })

  it('루틴 없이 끝내면 그 날짜 이름의 루틴으로 저장되고 세션이 연결된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료')) // 미완료 세트 확인 시트

    await waitFor(async () => {
      expect(await db.routines.count()).toBe(1)
    })
    const d = new Date()
    const routine = (await db.routines.toArray())[0]
    expect(routine.name).toBe(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴`)
    expect(routine.exercises).toHaveLength(1)
    const session = (await db.sessions.toArray())[0]
    expect(session.routineId).toBe(routine.id)
    // 저장 후 바로 홈으로 가지 않고 완료 화면(그릿 상승 연출 겸)을 보여준다:
    // "+N GRIT" 칩 + 저장 전 점수에서 실제 지금 그릿 점수까지 카운트업
    const fin = await screen.findByRole('dialog', { name: /운동 완료/ })
    const gain = Number(/^\+(\d+) GRIT$/.exec(within(fin).getByText(/^\+\d+ GRIT$/).textContent!)![1])
    expect(gain).toBeGreaterThan(0)
    const score = gritToday(await listAllSessions(), new Date())
    await waitFor(() => expect(within(fin).getByText(score.toLocaleString())).toBeInTheDocument(), { timeout: 8000 })
    expect(within(fin).getByText('홈으로')).toBeInTheDocument()
  }, 15000) // 카운트업(0.7초 대기 + 1.2초)까지 기다리므로 넉넉히

  it('오늘 이미 적립됐고 더 안 오르면 연출 없이 바로 완료 화면(그릿 블록도 숨김)', async () => {
    // 하루 1회 적립: 오늘 이미 운동한 날의 두 번째 운동은 gain 0 → 오버레이 생략
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료')) // 미완료 세트 확인 시트
    expect(await screen.findByText('잘했어요!')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: /운동 완료/ })).toBeInTheDocument()
    expect(screen.queryByText(/GRIT/)).toBeNull()
  })

  it('같은 날 두 번째 자유 운동은 이름에 (2)가 붙는다', async () => {
    const d = new Date()
    await saveRoutine({
      name: `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴`, order: 0, exercises: [],
    })
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료')) // 미완료 세트 확인 시트

    await waitFor(async () => {
      expect(await db.routines.count()).toBe(2)
    })
    const names = (await db.routines.toArray()).map((r) => r.name)
    expect(names).toContain(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 루틴 (2)`)
  })

  it('루틴을 골라 시작해 끝내면 새 루틴이 생기지 않는다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.rr-name' }))
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료')) // 미완료 세트 확인 시트

    await waitFor(async () => {
      expect(await db.sessions.count()).toBe(1)
    })
    expect(await db.routines.count()).toBe(1) // 가슴 루틴 그대로, 새 루틴 없음
  })

  it('검색 픽커에서 직접 추가한 운동이 바로 담긴다', async () => {
    renderWorkout()
    await openAddPicker()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '마이 케이블 플라이' } })
    fireEvent.click(screen.getByText('+ "마이 케이블 플라이" 직접 추가'))
    expect((screen.getByLabelText('운동 이름') as HTMLInputElement).value).toBe('마이 케이블 플라이')
    fireEvent.click(screen.getByText('추가하고 담기'))
    expect(await screen.findByText('마이 케이블 플라이', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
  })

  it('세트를 기록하고 나가기를 눌러도 진행상태가 남고, 다시 들어오면 이어진다', async () => {
    const { unmount } = renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByLabelText('나가기, 운동은 이어서 저장돼요')) // 좌상단 ‹로 나가도 진행상태 유지
    expect(localStorage.getItem('health:freeWorkout')).not.toBeNull()
    unmount(); cleanup()
    renderWorkout()
    expect(await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
  })

  it('세트별 목표 루틴을 시작하면 각 세트가 설정값으로 미리 채워진다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '세트별 루틴', order: 0,
      exercises: [{
        exerciseId: bench.id!, targetWeight: 40, targetReps: 15, targetSets: 3, restSeconds: 90,
        setTargets: [{ weight: 40, reps: 15 }, { weight: 60, reps: 10 }, { weight: 70, reps: 8 }],
      }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('세트별 루틴', { selector: '.rr-name' }))
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    // 아코디언: 활성 세트 박스가 1세트(40·15) → 완료하면 2세트(60·10) → 3세트(70·8)로 채워진다.
    const w = () => (screen.getByLabelText('무게') as HTMLInputElement).value
    const r = () => (screen.getByLabelText('횟수') as HTMLInputElement).value
    expect([w(), r()]).toEqual(['40', '15'])
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    expect([w(), r()]).toEqual(['60', '10'])
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    expect([w(), r()]).toEqual(['70', '8'])
  })

  it('자유운동: 체크 전 입력한 값으로 세트가 추가된다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 (기록 없음 → 기본 20/10)
    // 첫 세트 입력란에 60kg·12회를 적되 ✓는 누르지 않는다
    fireEvent.change(screen.getAllByLabelText('무게')[0], { target: { value: '60' } })
    fireEvent.change(screen.getAllByLabelText('횟수')[0], { target: { value: '12' } })
    fireEvent.click(screen.getByText('세트 추가'))
    const weights = (screen.getAllByLabelText('무게') as HTMLInputElement[]).map((x) => x.value)
    const reps = (screen.getAllByLabelText('횟수') as HTMLInputElement[]).map((x) => x.value)
    // 새로 추가된(마지막) 세트가 방금 적은 60·12로 채워진다 (20/10이 아님)
    expect(weights[weights.length - 1]).toBe('60')
    expect(reps[reps.length - 1]).toBe('12')
  })

  it('루틴 운동도 세트 추가는 마지막에 수정한 값으로 채워진다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 20, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.rr-name' }))
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    // 첫 세트에 70kg·5회를 적되 ✓는 누르지 않는다
    fireEvent.change(screen.getAllByLabelText('무게')[0], { target: { value: '70' } })
    fireEvent.change(screen.getAllByLabelText('횟수')[0], { target: { value: '5' } })
    fireEvent.click(screen.getByText('세트 추가'))
    const weights = (screen.getAllByLabelText('무게') as HTMLInputElement[]).map((x) => x.value)
    const reps = (screen.getAllByLabelText('횟수') as HTMLInputElement[]).map((x) => x.value)
    // 새 세트는 방금 수정한 70/5로 채워진다
    expect(weights[weights.length - 1]).toBe('70')
    expect(reps[reps.length - 1]).toBe('5')
  })

  it('선택한 세트가 "이번 세트"로 펼쳐지고 완료 버튼이 보인다', async () => {
    renderWorkout()
    await addExercise()
    expect(screen.getByText('이번 세트')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '이 세트 완료' })).toHaveTextContent('완료')
  })

  it('완료한 세트를 ⋯ 수정하기로 그 자리에서 무게를 고칠 수 있다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1세트 완료
    // 완료 세트는 하단으로 정렬되므로(8e81c30), 완료행(↩ 있는 행)의 ⋯ 를 연다. ⋯ → 수정하기 → 무게 90
    const doneRow = screen.getByLabelText('완료 취소').closest('div')!
    fireEvent.click(within(doneRow).getByLabelText('세트 메뉴'))
    fireEvent.click(screen.getByText('수정하기 (무게·횟수)'))
    fireEvent.change(screen.getByLabelText('수정 무게'), { target: { value: '90' } })
    fireEvent.click(screen.getByText('수정 완료'))
    // 나머지 두 세트 완료 후 종료
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByText('끝내기'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    expect((await db.sessions.toArray())[0].entries[0].sets[0].weight).toBe(90)
  })

  it('체크 안 한 세트는 저장에서 빠진다(완료한 것만 기록)', async () => {
    renderWorkout()
    await addExercise() // 기본 3세트
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0]) // 1세트만 완료
    fireEvent.click(screen.getByText('끝내기')) // 미완료 2개 → 확인 시트
    fireEvent.click(await screen.findByText('저장하고 종료'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const session = (await db.sessions.toArray())[0]
    // 완료한 1세트만 저장되고, 미완료 2세트는 skipped가 아니라 아예 빠진다
    expect(session.entries[0].sets).toHaveLength(1)
    expect(session.entries[0].sets[0].status).not.toBe('skipped')
  })

  it('휴식 중에 운동을 끝내면 휴식 알림·팝업을 끄고 진행 중인 운동이 남지 않는다', async () => {
    vi.mocked(stopRestAlerts).mockClear()
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0]) // 휴식 시작
    expect(screen.getByRole('timer', { name: '세트 사이 휴식' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    await waitFor(() => expect(screen.queryByRole('timer')).toBeNull())
    expect(stopRestAlerts).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('health:freeWorkout')).toBeNull()
  })

  // 페르소나 시뮬 11/22: 끝내기를 못 누르고 나갔다가 며칠 뒤 이어서 끝내면 끝낸 날로·수십 시간짜리로 저장됐다.
  it('며칠 뒤 이어서 끝낸 운동은 마지막으로 세트를 완료한 날로 저장된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    await waitFor(() => expect(JSON.parse(localStorage.getItem('health:freeWorkout')!).lastDoneAt).toBeTypeOf('number'))
    cleanup()
    // 3일 전 오후 7시에 시작해 7시 40분에 마지막 세트를 끝낸 운동으로 되돌린다
    const last = new Date(); last.setDate(last.getDate() - 3); last.setHours(19, 40, 0, 0)
    const saved = JSON.parse(localStorage.getItem('health:freeWorkout')!)
    localStorage.setItem('health:freeWorkout', JSON.stringify({ ...saved, startedAt: last.getTime() - 40 * 60_000, lastDoneAt: last.getTime() }))
    renderWorkout()
    fireEvent.click(await screen.findByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const session = (await db.sessions.toArray())[0]
    expect(session.date).toBe(last.toISOString())
    expect(session.durationSec).toBe(40 * 60)
  })

  it('미완료 종료 확인을 취소하면 저장되지 않는다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('취소')) // 확인 시트에서 취소
    // 취소 → 저장 안 되고 화면 유지
    expect(await db.sessions.count()).toBe(0)
    expect(screen.getByText('끝내기')).toBeInTheDocument()
  })

  it('드롭세트로 만들어 기록하면 drops가 저장된다(#12)', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    // 첫 세트의 ⋯ 메뉴 → 드롭세트로 만들기
    fireEvent.click(screen.getAllByLabelText('세트 메뉴')[0])
    fireEvent.click(screen.getByText('드롭세트로 만들기'))
    // 드롭 2묶음 시드 → 100×2, 80×2로 수정
    fireEvent.change(screen.getByLabelText('드롭 1 무게'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('드롭 1 횟수'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('드롭 2 무게'), { target: { value: '80' } })
    fireEvent.change(screen.getByLabelText('드롭 2 횟수'), { target: { value: '2' } })
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0]) // 드롭세트 완료
    fireEvent.click(screen.getByText('끝내기')) // 나머지 미완료 → 확인 시트
    fireEvent.click(await screen.findByText('저장하고 종료'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const first = (await db.sessions.toArray())[0].entries[0].sets[0]
    expect(first.drops).toEqual([{ weight: 100, reps: 2 }, { weight: 80, reps: 2 }])
    expect(first.weight).toBe(100) // 첫(가장 무거운) 드롭과 동기화
  })

  it('완료한 드롭세트를 ⋯ 수정하기로 고치면 첫 드롭도 같이 바뀐다(무게와 드롭이 어긋나지 않음)', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    fireEvent.click(screen.getAllByLabelText('세트 메뉴')[0])
    fireEvent.click(screen.getByText('드롭세트로 만들기'))
    fireEvent.change(screen.getByLabelText('드롭 1 무게'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('드롭 1 횟수'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('드롭 2 무게'), { target: { value: '80' } })
    fireEvent.change(screen.getByLabelText('드롭 2 횟수'), { target: { value: '3' } })
    fireEvent.click(screen.getAllByLabelText('이 세트 완료')[0])
    editDoneSet('105')
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료'))
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    const first = (await db.sessions.toArray())[0].entries[0].sets[0]
    expect(first.weight).toBe(105)
    expect(first.drops).toEqual([{ weight: 105, reps: 3 }, { weight: 80, reps: 3 }])
  })

  it('전체 메모를 적으면 세션 note로 저장된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByLabelText('전체 메모 메뉴')) // 전체 메모는 헤더 ⋯ 메뉴 안에 있다
    fireEvent.change(await screen.findByLabelText('전체 메모'), { target: { value: '어깨 살짝 뻐근' } })
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료')) // 미완료 세트 확인 시트
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    expect((await db.sessions.toArray())[0].note).toBe('어깨 살짝 뻐근')
  })

  it('운동별 메모를 적으면 그 운동 entry.note로 저장된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.click(screen.getByText('＋ 메모'))
    fireEvent.change(await screen.findByLabelText('운동 메모'), { target: { value: '폼 안정적' } })
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    fireEvent.click(screen.getByText('끝내기'))
    fireEvent.click(await screen.findByText('저장하고 종료')) // 미완료 세트 확인 시트
    await waitFor(async () => { expect(await db.sessions.count()).toBe(1) })
    expect((await db.sessions.toArray())[0].entries[0].note).toBe('폼 안정적')
  })

  it('지난번 기록이 있으면 활성 세트 위에 표시된다(#1 표면화)', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await addSession({
      routineId: 0, date: '2026-06-01T00:00:00Z', note: '',
      entries: [{
        exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 1,
        sets: [{ status: 'done', weight: 80, reps: 6 }],
      }],
    })
    renderWorkout()
    await addExercise()
    expect(await screen.findByText(/지난번.*80kg.*6회/)).toBeInTheDocument()
  })

  it('자동저장: 무게를 바꾸면 체크 안 해도 바로 저장된다', async () => {
    renderWorkout()
    await addExercise()
    fireEvent.change(screen.getAllByLabelText('무게')[0], { target: { value: '55' } })
    const saved = JSON.parse(localStorage.getItem('health:freeWorkout')!)
    expect(saved.work[0].drafts[0].weight).toBe(55)
  })

  it('체성분 입력 ON이면 운동 시작 시 시트가 뜨고 저장하면 BodyMetric이 쌓인다', async () => {
    const st = await getSettings()
    await saveSettings({ ...st, bodyLogEnabled: true, bodyLogFields: ['weight'] })
    renderWorkout()
    await addExercise() // 운동 담김 → 시작 → 시트
    fireEvent.change(await screen.findByLabelText('몸무게'), { target: { value: '70' } })
    fireEvent.click(screen.getByText('저장'))
    await waitFor(async () => { expect(await db.bodyMetrics.count()).toBe(1) })
    expect((await db.bodyMetrics.toArray())[0].weightKg).toBe(70)
  })

  it('체성분 입력 OFF(기본)면 시작해도 시트가 안 뜬다', async () => {
    renderWorkout()
    await addExercise()
    expect(screen.queryByText('오늘 체성분 기록')).not.toBeInTheDocument()
  })

  it('세트를 완료할 때마다 휴식이 시작되고, 휴식 바는 스크롤 밖 고정 화면에 떠 있다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    const card = screen.getByRole('timer', { name: '세트 사이 휴식' })
    // 고정 pane 안(가운데 스크롤 밖)이라 스크롤과 무관하게 항상 보인다
    expect(card.closest('div[style*="fixed"]')).not.toBeNull()
    expect(card.closest('div[style*="overflow-y: auto"]')).toBeNull()
    expect(card).toHaveTextContent('방금 벤치프레스 20kg × 10회')
    // 건너뛰고 다음 세트를 끝내면(같은 운동 안에서도) 휴식이 다시 시작된다 — 운동 단위가 아니라 세트마다
    fireEvent.click(screen.getByText('건너뛰기'))
    expect(screen.queryByRole('timer')).toBeNull()
    fireEvent.click(screen.getByLabelText('이 세트 완료'))
    expect(screen.getByRole('timer', { name: '세트 사이 휴식' })).toBeInTheDocument()
  })

  it('무게 추천 OFF면 루틴 시작 시 제안 모달이 안 뜬다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    // 천장(12회) 도달한 최근 2세션 → 평소라면 증량 제안 모달이 뜬다
    const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
    const ceil = [
      { status: 'done' as const, weight: 60, reps: 12 },
      { status: 'done' as const, weight: 60, reps: 12 },
      { status: 'done' as const, weight: 60, reps: 12 },
    ]
    for (const d of [day(5), day(2)]) {
      await addSession({ routineId: 0, date: d, note: '', entries: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, sets: ceil }] })
    }
    const s = await getSettings()
    await saveSettings({ ...s, suggestWeight: false })

    renderWorkout()
    fireEvent.click(await screen.findByText('가슴 루틴', { selector: '.rr-name' }))
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    // 제안 모달 없이 바로 운동 화면
    expect(await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })).toBeInTheDocument()
    expect(screen.queryByText('가슴 루틴 시작 전에')).not.toBeInTheDocument()
  })

  it('자동저장: 입력값은 나갔다 와도(재마운트) 유지된다', async () => {
    const { unmount } = renderWorkout()
    await addExercise()
    fireEvent.change(screen.getAllByLabelText('무게')[0], { target: { value: '55' } })
    fireEvent.change(screen.getAllByLabelText('횟수')[0], { target: { value: '7' } })
    unmount(); cleanup()
    renderWorkout()
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    const weights = (screen.getAllByLabelText('무게') as HTMLInputElement[]).map((x) => x.value)
    const reps = (screen.getAllByLabelText('횟수') as HTMLInputElement[]).map((x) => x.value)
    expect(weights[0]).toBe('55')
    expect(reps[0]).toBe('7')
  })

  it('전체 진행바가 상단 고정 영역에 있고 완료에 따라 찬다', async () => {
    renderWorkout()
    await addExercise() // 벤치프레스 3세트
    const bar = () => screen.getByRole('progressbar', { name: '전체 진행률' })
    // 고정 pane(스크롤 안 되는 상단) 안에 있다
    expect(bar().closest('div[style*="fixed"]')).not.toBeNull()
    expect(bar().closest('div[style*="overflow-y: auto"]')).toBeNull()
    expect(bar()).toHaveAttribute('aria-valuenow', '0')
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1/3 완료
    expect(bar()).toHaveAttribute('aria-valuenow', '33') // round(1/3*100)
  })

  it('완료한 세트의 ↩를 누르면 되돌려져 그 값으로 다시 입력할 수 있다', async () => {
    renderWorkout()
    await addExercise() // 벤치 3세트
    fireEvent.change(screen.getByLabelText('무게'), { target: { value: '50' } })
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1세트(50) 완료
    fireEvent.click(screen.getByLabelText('완료 취소')) // ↩ 되돌리기 → 그 세트 다시 선택
    expect((screen.getByLabelText('무게') as HTMLInputElement).value).toBe('50') // 기록값 시드
  })

  it('완료한 세트를 ⋯ 메뉴에서 삭제할 수 있다', async () => {
    renderWorkout()
    await addExercise() // 3세트
    fireEvent.click(screen.getByLabelText('이 세트 완료')) // 1세트 완료 → 완료행 생김
    // 완료 세트는 하단으로 정렬되므로(8e81c30), 완료행(↩ 있는 행)의 ⋯ 를 연다
    const doneRow = screen.getByLabelText('완료 취소').closest('div')!
    fireEvent.click(within(doneRow).getByLabelText('세트 메뉴'))
    fireEvent.click(screen.getByText('세트 삭제'))
    expect(screen.queryByLabelText('완료 취소')).not.toBeInTheDocument() // 완료행 사라짐
    // 완료 세트가 사라져 전체 진행은 0%로 돌아간다
    expect(screen.getByRole('progressbar', { name: '전체 진행률' })).toHaveAttribute('aria-valuenow', '0')
  })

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
    fireEvent.click(screen.getByText('이 운동으로 진행'))
    await screen.findByText('가슴 루틴 시작 전에') // 시작 전 점검 시트(루틴 이름이 제목)
  }

  it('추천 모달은 기본 전부 해제 — 체크 없이는 적용 버튼 대신 그냥 운동 시작', async () => {
    await startCeilingRoutine()
    expect(screen.getByLabelText('벤치프레스 적용')).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByText(/개 적용하고 시작/)).not.toBeInTheDocument()
  })

  it('체크 안 하고 추천 없이 시작하면 원래 무게(60)로 시작한다', async () => {
    await startCeilingRoutine()
    fireEvent.click(screen.getByText('추천 없이 시작'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    expect((screen.getByLabelText('무게') as HTMLInputElement).value).toBe('60')
  })

  it('운동을 체크해 적용하면 제안 무게·목표 횟수로 시작한다(§4.1)', async () => {
    await startCeilingRoutine()
    const suggested = (screen.getByLabelText('벤치프레스 제안 무게') as HTMLInputElement).value
    expect(Number(suggested)).toBeGreaterThan(60)
    // 무게 옆에 엔진이 정한 목표 횟수도 함께 보인다(증량 후 리셋 = 범위 하한 8)
    expect((screen.getByLabelText('벤치프레스 목표 횟수') as HTMLInputElement).value).toBe('8')
    fireEvent.click(screen.getByLabelText('벤치프레스 적용')) // 체크
    fireEvent.click(screen.getByText('고른 1개 적용하고 시작'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    expect((screen.getByLabelText('무게') as HTMLInputElement).value).toBe(suggested)
    // 목표 횟수도 함께 적용돼 입력칸에 미리 채워진다
    expect((screen.getByLabelText('횟수') as HTMLInputElement).value).toBe('8')
  })

  it('제안 모달에서 목표 횟수를 고쳐 적용하면 고친 횟수로 시작한다', async () => {
    await startCeilingRoutine()
    const reps = screen.getByLabelText('벤치프레스 목표 횟수') as HTMLInputElement
    expect(reps.value).toBe('8') // 엔진이 정한 목표가 미리 채워져 있다
    fireEvent.change(reps, { target: { value: '11' } })
    fireEvent.click(screen.getByLabelText('벤치프레스 적용')) // 체크
    fireEvent.click(screen.getByText('고른 1개 적용하고 시작'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    expect((screen.getByLabelText('횟수') as HTMLInputElement).value).toBe('11')
  })

  it('목표 횟수를 비우고 적용하면 원래 횟수로 시작한다(0회로 시작하지 않음)', async () => {
    await startCeilingRoutine()
    fireEvent.change(screen.getByLabelText('벤치프레스 목표 횟수'), { target: { value: '' } })
    fireEvent.click(screen.getByLabelText('벤치프레스 적용'))
    fireEvent.click(screen.getByText('고른 1개 적용하고 시작'))
    await screen.findByText('벤치프레스', { selector: 'h2.rdw-exname' })
    expect((screen.getByLabelText('횟수') as HTMLInputElement).value).toBe('10') // 루틴 저장값
  })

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
    fireEvent.click(screen.getByText('고른 1개 적용하고 시작'))
    await waitFor(async () => expect((await getSettings()).recDeclineStreak).toBe(0))
    expect(screen.queryByText(/무게 추천을 끌까요/)).not.toBeInTheDocument()
  })
})
