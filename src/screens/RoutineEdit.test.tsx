import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, saveSettings, saveRoutine, listExercises } from '../repo'
import { DEFAULT_SETTINGS } from '../types'
import RoutineEdit from './RoutineEdit'
import AppDialog from '../components/AppDialog'
import { clearDialogs } from '../lib/dialog'

beforeEach(async () => {
  cleanup()
  clearDialogs()
  localStorage.clear()
  localStorage.setItem('health:tour:routine-edit', '1') // 코치마크 끄고 테스트
  await db.delete()
  await db.open()
  await ensureSettings()
  await ensureDefaultExercises()
})

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/routine/new']}>
      <Routes><Route path="/routine/new" element={<RoutineEdit />} /></Routes>
      <AppDialog />
    </MemoryRouter>,
  )
}

/** 픽커 리스트 안의 운동 이름(담긴 카드 제목과 구분) */
const inPicker = (name: string) => screen.queryByText(name, { selector: '.picker-name' })
/** 담긴 운동 카드의 제목 */
const asCard = (name: string) => screen.queryByText(name, { selector: '.title-lg' })

async function openPicker() {
  const btn = screen.getByText('＋ 운동 추가')
  await waitFor(() => expect(btn).toBeEnabled())
  fireEvent.click(btn)
}

/** 픽커를 열고 이름으로 골라 담는다 */
async function addByName(name: string) {
  await openPicker()
  fireEvent.click(await screen.findByText(name, { selector: '.picker-name' }))
}

/** cardIdx 카드의 "세부 설정"을 펼친다(종목 변경·휴식·세트별 등 고급 설정) */
function openDetail(cardIdx = 0) {
  fireEvent.click(screen.getAllByText(/세부 설정/)[cardIdx])
}

/** cardIdx 카드의 이름을 눌러(종목 변경) 픽커를 열고 이름으로 교체한다 */
async function swapByName(name: string, cardIdx = 0) {
  fireEvent.click(screen.getAllByText(/종목 변경/)[cardIdx])
  fireEvent.click(await screen.findByText(name, { selector: '.picker-name' }))
}

describe('RoutineEdit 검색식 운동 추가/종목 변경', () => {
  it('운동 추가를 누르면 검색 픽커가 열린다', async () => {
    renderNew()
    await openPicker()
    expect(screen.getByText('운동 고르기')).toBeInTheDocument()
    expect(screen.getByLabelText('운동 검색')).toBeInTheDocument()
  })

  it('검색어로 운동을 찾아 담을 수 있다', async () => {
    renderNew()
    await openPicker()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '벤치' } })
    expect(inPicker('벤치프레스')).toBeInTheDocument()
    expect(inPicker('바벨 컬')).not.toBeInTheDocument() // 매치 안 됨
    fireEvent.click(inPicker('벤치프레스')!)
    expect(asCard('벤치프레스')).toBeInTheDocument()
    expect(screen.queryByText('운동 고르기')).not.toBeInTheDocument() // 담으면 닫힘
  })

  it('부위 칩으로 거른다(검색과 AND)', async () => {
    renderNew()
    await openPicker()
    fireEvent.click(screen.getByRole('button', { name: '어깨' }))
    expect(inPicker('사이드 레터럴 레이즈')).toBeInTheDocument()
    expect(inPicker('벤치프레스')).not.toBeInTheDocument() // 가슴은 빠짐
  }, 15000) // 전체 스위트 병렬 부하에서 기본 5초를 간헐 초과

  it('이미 담긴 운동은 후보에서 빠진다', async () => {
    renderNew()
    await addByName('벤치프레스')
    await openPicker()
    expect(inPicker('벤치프레스')).not.toBeInTheDocument()
    expect(inPicker('인클라인 벤치프레스')).toBeInTheDocument()
  })

  it('종목 변경으로 다른 운동으로 교체할 수 있다', async () => {
    renderNew()
    await addByName('벤치프레스')
    await swapByName('데드리프트')
    expect(asCard('데드리프트')).toBeInTheDocument()
    expect(asCard('벤치프레스')).not.toBeInTheDocument()
  })

  it('종목 변경을 연달아 할 수 있다 — A→B→C (한 번 바꾸면 못 바꾸던 회귀 방지)', async () => {
    renderNew()
    await addByName('벤치프레스')
    await swapByName('데드리프트')
    expect(asCard('데드리프트')).toBeInTheDocument()
    await swapByName('백스쿼트')
    expect(asCard('백스쿼트')).toBeInTheDocument()
    await swapByName('벤치프레스') // 원래 운동으로 되돌리기도 된다
    expect(asCard('벤치프레스')).toBeInTheDocument()
  })

  it('저장한 루틴을 다시 열어도 종목 변경이 또 된다', async () => {
    const exs = await listExercises()
    const bench = exs.find((e) => e.name === '벤치프레스')!
    const rid = await saveRoutine({
      name: '가슴 루틴', order: 0,
      exercises: [{ exerciseId: bench.id!, targetWeight: 60, targetReps: 10, targetSets: 3, restSeconds: 90 }],
    })
    render(
      <MemoryRouter initialEntries={[`/routine/${rid}`]}>
        <Routes><Route path="/routine/:id" element={<RoutineEdit />} /></Routes>
        <AppDialog />
      </MemoryRouter>,
    )
    expect(await screen.findByText('벤치프레스', { selector: '.title-lg' })).toBeInTheDocument()
    await swapByName('데드리프트')
    expect(asCard('데드리프트')).toBeInTheDocument()
    await swapByName('백스쿼트')
    expect(asCard('백스쿼트')).toBeInTheDocument()
  })

  it('종목 변경 후보에서 다른 카드에 담긴 운동은 빠진다(자기 자신은 보인다)', async () => {
    renderNew()
    await addByName('벤치프레스')
    await addByName('인클라인 벤치프레스')
    fireEvent.click(screen.getAllByText(/종목 변경/)[0]) // 첫 카드 이름 탭 → 변경 픽커
    expect(inPicker('벤치프레스')).toBeInTheDocument() // 자기 자신
    expect(inPicker('인클라인 벤치프레스')).not.toBeInTheDocument() // 다른 카드에 담김
  })

  it('맨몸으로 바꾸면 무게가 0으로 초기화된다(숨은 무게 방지)', async () => {
    renderNew()
    await addByName('벤치프레스')
    fireEvent.change(screen.getByLabelText('무게(kg)'), { target: { value: '60' } })

    await swapByName('딥스') // 가슴·맨몸
    expect(asCard('딥스')).toBeInTheDocument()
    expect(screen.queryByLabelText('무게(kg)')).not.toBeInTheDocument() // 맨몸은 무게 필드 없음

    await swapByName('벤치프레스')
    expect((screen.getByLabelText('무게(kg)') as HTMLInputElement).value).toBe('') // 0 = 빈칸
  })

  it('검색 결과가 없으면 안내가 보인다', async () => {
    renderNew()
    await openPicker()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '없는운동zzz' } })
    expect(screen.getByText(/찾는 운동이 없어요/)).toBeInTheDocument()
  })

  it('검색 픽커 안에서 직접 추가하면 새 운동이 담긴다', async () => {
    renderNew()
    await openPicker()
    // 검색어를 이름으로 가져가는지: 없는 이름 검색 후 직접 추가
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '마이 케이블 플라이' } })
    fireEvent.click(screen.getByText('+ "마이 케이블 플라이" 직접 추가'))
    expect((screen.getByLabelText('운동 이름') as HTMLInputElement).value).toBe('마이 케이블 플라이')
    fireEvent.click(screen.getByText('추가하고 담기'))
    expect(await screen.findByText('마이 케이블 플라이', { selector: '.title-lg' })).toBeInTheDocument()
  })

  it('자동 무게 추천: 신체정보로 빈 무게 칸을 채운다(#16)', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, sex: 'male', bodyWeightKg: 80 })
    renderNew()
    await addByName('벤치프레스') // 무게 0(빈칸)으로 담김 + 자동 펼침
    expect((screen.getByLabelText('무게(kg)') as HTMLInputElement).value).toBe('') // 0 = 빈칸
    fireEvent.click(screen.getByText('🤖 신체정보로 무게 자동 채우기'))
    // 확인 시트에서 '채우기'로 적용
    fireEvent.click(await screen.findByText('채우기'))
    await waitFor(() => {
      expect(Number((screen.getByLabelText('무게(kg)') as HTMLInputElement).value)).toBeGreaterThan(0)
    })
  })

  it('자동 무게 추천: 체성분이 30일 넘었으면 제자리 시트로 받고, 저장 후 새 몸무게로 이어서 채운다', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, sex: 'male', bodyWeightKg: 80 })
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString() // 40일 전 기록
    await db.bodyMetrics.add({ date: old, weightKg: 80 })
    renderNew()
    await addByName('벤치프레스')
    fireEvent.click(screen.getByText('🤖 신체정보로 무게 자동 채우기'))
    // 확인 시트에서 '새로 기록' 선택
    fireEvent.click(await screen.findByText('새로 기록'))
    // 화면 이탈 없이 체성분 시트가 뜬다(편집 내용 유지)
    expect(await screen.findByText('오늘 체성분 기록')).toBeInTheDocument()
    expect(asCard('벤치프레스')).toBeInTheDocument()
    const sheet = within(document.querySelector('.sheet') as HTMLElement)
    fireEvent.change(sheet.getByLabelText('몸무게'), { target: { value: '82' } })
    fireEvent.click(sheet.getByText('저장'))
    // 저장 후 이어지는 자동 채우기 확인 시트에서 '채우기'
    fireEvent.click(await screen.findByText('채우기'))
    await waitFor(async () => {
      expect(await db.bodyMetrics.count()).toBe(2) // 새 기록 추가
      expect((await db.settings.get(1))?.bodyWeightKg).toBe(82) // 신체정보 미러링
      expect(Number((screen.getByLabelText('무게(kg)') as HTMLInputElement).value)).toBeGreaterThan(0) // 이어서 자동 채움
    })
  })

  it('세트별로 다르게: 세트마다 무게·횟수를 저장한다', async () => {
    renderNew()
    fireEvent.change(screen.getByPlaceholderText('예: 가슴'), { target: { value: '가슴' } })
    await addByName('벤치프레스')
    fireEvent.click(screen.getByText('세트마다 다르게 (드롭세트·세트별 무게)')) // 토글 ON (기본 3세트)
    expect(screen.getAllByLabelText(/세트 무게$/)).toHaveLength(3)
    fireEvent.change(screen.getByLabelText('1세트 무게'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('1세트 횟수'), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText('2세트 무게'), { target: { value: '60' } })
    fireEvent.change(screen.getByLabelText('3세트 무게'), { target: { value: '70' } })
    fireEvent.click(screen.getByText('저장'))
    await waitFor(async () => expect(await db.routines.count()).toBe(1))
    const re = (await db.routines.toArray())[0].exercises[0]
    expect(re.setTargets).toEqual([
      { weight: 40, reps: 15 }, { weight: 60, reps: 10 }, { weight: 70, reps: 10 },
    ])
    expect(re.targetSets).toBe(3)
    expect(re.targetWeight).toBe(40)
  })

  it('세트별 드롭세트: 드롭 단계를 저장한다', async () => {
    renderNew()
    fireEvent.change(screen.getByPlaceholderText('예: 가슴'), { target: { value: '가슴' } })
    await addByName('벤치프레스')
    fireEvent.click(screen.getByText('세트마다 다르게 (드롭세트·세트별 무게)')) // 토글 ON (기본 3세트)
    fireEvent.click(screen.getByLabelText('1세트 드롭세트')) // 1세트를 드롭세트로
    fireEvent.change(screen.getByLabelText('1세트 드롭 1 무게'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('1세트 드롭 1 횟수'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('1세트 드롭 2 무게'), { target: { value: '80' } })
    fireEvent.change(screen.getByLabelText('1세트 드롭 2 횟수'), { target: { value: '3' } })
    fireEvent.click(screen.getByText('저장'))
    await waitFor(async () => expect(await db.routines.count()).toBe(1))
    const re = (await db.routines.toArray())[0].exercises[0]
    expect(re.setTargets![0].drops).toEqual([{ weight: 100, reps: 3 }, { weight: 80, reps: 3 }])
    expect(re.setTargets![0].weight).toBe(100) // 대표값은 첫 드롭과 동기화
  })

  it('세부 설정을 펼치지 않아도 카드에서 바로 종목 변경이 보인다', async () => {
    renderNew()
    await addByName('벤치프레스')
    expect(screen.getByText(/종목 변경/)).toBeInTheDocument()
  })

  it('세트별 토글은 세부 설정 밖에 항상 보이고, 종목 변경은 카드 상단 1개뿐', async () => {
    renderNew()
    await addByName('벤치프레스')
    // 세트별(드롭세트) 토글은 세부 설정을 펼치지 않아도 바로 보인다
    expect(screen.getByText('세트마다 다르게 (드롭세트·세트별 무게)')).toBeInTheDocument()
    openDetail(0)
    expect(screen.getAllByText(/종목 변경/)).toHaveLength(1) // 카드 상단 1개뿐
  })

  it('lb 모드: 무게 표시 라벨은 무게(lb)이고, 입력한 lb 값은 kg 캐논으로 환산 저장된다', async () => {
    localStorage.setItem('health:unit', 'lb')
    renderNew()
    fireEvent.change(screen.getByPlaceholderText('예: 가슴'), { target: { value: '가슴' } })
    await addByName('벤치프레스')
    expect(screen.getByText('무게(lb)')).toBeInTheDocument() // 단위 라벨이 lb로 바뀜
    fireEvent.change(screen.getByLabelText('무게(lb)'), { target: { value: '100' } })
    fireEvent.click(screen.getByText('저장'))
    await waitFor(async () => expect(await db.routines.count()).toBe(1))
    const re = (await db.routines.toArray())[0].exercises[0]
    expect(re.targetWeight).toBeCloseTo(45.359237, 5) // 100lb → kg 캐논 저장(100 × 0.45359237)
  })
})

// 회귀(통합 QA 2026-11-04): 저장·취소하면 홈으로 튕기던 문제 — 루틴 탭(또는 들어온 운동 시작 화면)으로 돌아간다
describe('돌아가는 곳', () => {
  const mountAt = (state?: unknown) => render(
    <MemoryRouter initialEntries={[{ pathname: '/routine/new', state }]}>
      <Routes>
        <Route path="/routine/new" element={<RoutineEdit />} />
        <Route path="/routines" element={<p>at-routines</p>} />
        <Route path="/workout" element={<p>at-workout</p>} />
        <Route path="/" element={<p>at-home</p>} />
      </Routes>
      <AppDialog />
    </MemoryRouter>,
  )
  it('취소 → 루틴 목록', async () => {
    mountAt(); fireEvent.click(screen.getByRole('button', { name: '취소' })) // 머리줄 뒤로(아이콘) 버튼의 이름이 '취소'
    expect(await screen.findByText('at-routines')).toBeInTheDocument()
  })
  it('저장 안 된 변경이 있으면 취소 전에 묻고, 머무르기를 고르면 그대로 남는다', async () => {
    mountAt()
    fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: 'R' } })
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(await screen.findByText('저장하지 않고 나갈까요? 바꾼 내용은 사라져요')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByText('at-routines')).toBeNull()
    expect(screen.getByLabelText('루틴 이름')).toHaveValue('R')
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    fireEvent.click(await screen.findByRole('button', { name: '나가기' }))
    expect(await screen.findByText('at-routines')).toBeInTheDocument()
  })
  it('저장 → 루틴 목록', async () => {
    mountAt()
    fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: 'R' } })
    await addByName('벤치프레스')
    fireEvent.click(screen.getByText('저장'))
    expect(await screen.findByText('at-routines')).toBeInTheDocument()
  })
  it('운동 시작 화면에서 왔으면 저장 후 운동 시작 화면으로', async () => {
    mountAt({ from: '/workout' })
    fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: 'R' } })
    await addByName('벤치프레스')
    fireEvent.click(screen.getByText('저장'))
    expect(await screen.findByText('at-workout')).toBeInTheDocument()
  })
})
