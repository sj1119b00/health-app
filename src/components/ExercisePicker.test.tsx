import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import ExercisePicker from './ExercisePicker'
import type { Exercise } from '../types'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

const catalog: Exercise[] = [
  { id: 1, name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 },
  { id: 2, name: '인클라인 벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 },
  { id: 3, name: '바벨 컬', muscle: '이두', equipment: 'freeweight', incrementKg: 2.5 },
  { id: 4, name: '백스쿼트', muscle: '하체', equipment: 'freeweight', incrementKg: 5 },
]

function setup(opts?: { exclude?: number[]; onPick?: (e: Exercise) => void }) {
  const onPick = opts?.onPick ?? vi.fn()
  render(
    <ExercisePicker
      catalog={catalog}
      excludeIds={new Set(opts?.exclude ?? [])}
      onPick={onPick}
      onClose={() => {}}
    />,
  )
  return { onPick }
}

const name = (text: string) => screen.queryByText(text, { selector: '.picker-name' })

describe('ExercisePicker', () => {
  it('처음엔 모든 운동을 보여준다', () => {
    setup()
    expect(name('벤치프레스')).toBeInTheDocument()
    expect(name('바벨 컬')).toBeInTheDocument()
    expect(name('백스쿼트')).toBeInTheDocument()
  })

  it('검색어로 부분 문자열 매치한다', () => {
    setup()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '벤치' } })
    expect(name('벤치프레스')).toBeInTheDocument()
    expect(name('인클라인 벤치프레스')).toBeInTheDocument()
    expect(name('바벨 컬')).not.toBeInTheDocument()
  })

  it('초성 낱자(ㅂ)로 그 초성이 든 운동을 찾고, 탭하면 바로 담긴다', () => {
    const { onPick } = setup()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: 'ㅂ' } })
    expect(name('벤치프레스')).toBeInTheDocument()
    expect(name('인클라인 벤치프레스')).toBeInTheDocument() // 중간 글자도
    expect(name('바벨 컬')).toBeInTheDocument()
    expect(name('백스쿼트')).toBeInTheDocument()
    fireEvent.click(name('바벨 컬')!)
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 3, name: '바벨 컬' }))
  })

  it('초성 여러 개(ㅂㅊ)로 좁힌다', () => {
    setup()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: 'ㅂㅊ' } })
    expect(name('벤치프레스')).toBeInTheDocument()
    expect(name('인클라인 벤치프레스')).toBeInTheDocument()
    expect(name('바벨 컬')).not.toBeInTheDocument()
    expect(name('백스쿼트')).not.toBeInTheDocument()
  })

  it('부위 칩으로 거른다', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: '이두' }))
    expect(name('바벨 컬')).toBeInTheDocument()
    expect(name('벤치프레스')).not.toBeInTheDocument()
  })

  it('검색어와 부위 칩은 AND로 결합된다', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: '가슴' }))
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '인클라인' } })
    expect(name('인클라인 벤치프레스')).toBeInTheDocument()
    expect(name('벤치프레스')).not.toBeInTheDocument() // 정확 매치 아님
    expect(name('바벨 컬')).not.toBeInTheDocument() // 다른 부위
  })

  it('같은 칩을 다시 누르면 전체로 돌아간다', () => {
    setup()
    const chip = screen.getByRole('button', { name: '이두' })
    fireEvent.click(chip)
    expect(name('벤치프레스')).not.toBeInTheDocument()
    fireEvent.click(chip)
    expect(name('벤치프레스')).toBeInTheDocument()
  })

  it('이미 담긴 운동은 후보에서 빠진다', () => {
    setup({ exclude: [1] })
    expect(name('벤치프레스')).not.toBeInTheDocument()
    expect(name('인클라인 벤치프레스')).toBeInTheDocument()
  })

  it('운동을 탭하면 onPick에 그 운동을 넘긴다', () => {
    const { onPick } = setup()
    fireEvent.click(name('바벨 컬')!)
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 3, name: '바벨 컬' }))
  })

  it('결과가 없으면 안내 문구를 보여준다', () => {
    setup()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '없는운동zzz' } })
    expect(screen.getByText(/찾는 운동이 없어요/)).toBeInTheDocument()
  })

  it('onCreate가 없으면 직접 추가 버튼이 없다', () => {
    setup()
    expect(screen.queryByText(/직접 추가/)).not.toBeInTheDocument()
  })

  it('onCreate가 있으면 검색어를 이름으로 직접 추가 폼을 연다', () => {
    const onCreate = vi.fn()
    render(
      <ExercisePicker catalog={catalog} excludeIds={new Set()}
        onPick={vi.fn()} onClose={() => {}} onCreate={onCreate} />,
    )
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: '마이런지' } })
    fireEvent.click(screen.getByText('+ "마이런지" 직접 추가'))
    // 폼이 열리고 이름이 검색어로 미리 채워진다
    const nameInput = screen.getByLabelText('운동 이름') as HTMLInputElement
    expect(nameInput.value).toBe('마이런지')
    fireEvent.click(screen.getByText('추가하고 담기'))
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ name: '마이런지', equipment: 'freeweight' }),
    )
  })

  it('직접 추가 폼은 고른 부위 칩을 기본 부위로 가져온다', () => {
    const onCreate = vi.fn()
    render(
      <ExercisePicker catalog={catalog} excludeIds={new Set()}
        onPick={vi.fn()} onClose={() => {}} onCreate={onCreate} />,
    )
    fireEvent.click(screen.getByRole('button', { name: '이두' }))
    fireEvent.click(screen.getByText('+ 목록에 없는 운동 직접 추가'))
    fireEvent.change(screen.getByLabelText('운동 이름'), { target: { value: '컨센트레이션 컬' } })
    fireEvent.click(screen.getByText('추가하고 담기'))
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ name: '컨센트레이션 컬', muscle: '이두' }),
    )
  })

  it('en 모드: 영어 검색어로 영어 이름을 찾는다', () => {
    localStorage.setItem('health:lang', 'en')
    setup()
    fireEvent.change(screen.getByLabelText('Search exercises'), { target: { value: 'bench' } })
    expect(name('Bench Press')).toBeInTheDocument()
    expect(name('Incline Bench Press')).toBeInTheDocument()
    expect(name('Barbell Curl')).not.toBeInTheDocument()
  })

  it('ko 모드: 영어 검색 추가 후에도 초성(ㅂㅊ) 검색은 그대로 동작한다', () => {
    setup()
    fireEvent.change(screen.getByLabelText('운동 검색'), { target: { value: 'ㅂㅊ' } })
    expect(name('벤치프레스')).toBeInTheDocument()
    expect(name('인클라인 벤치프레스')).toBeInTheDocument()
    expect(name('바벨 컬')).not.toBeInTheDocument()
    expect(name('백스쿼트')).not.toBeInTheDocument()
  })
})
