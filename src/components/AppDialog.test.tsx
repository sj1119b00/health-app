import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import AppDialog from './AppDialog'
import { appConfirm, appAlert, clearDialogs } from '../lib/dialog'

beforeEach(() => { cleanup(); clearDialogs() })

describe('AppDialog (GritSet 확인창·알림창)', () => {
  it('요청이 없으면 아무것도 렌더하지 않는다', () => {
    const { container } = render(<AppDialog />)
    expect(container).toBeEmptyDOMElement()
  })

  it('확인창: 확인을 누르면 true로 끝난다', async () => {
    render(<AppDialog />)
    const p = appConfirm('이 루틴을 삭제할까요?', { confirmText: '삭제', danger: true })
    fireEvent.click(await screen.findByText('삭제'))
    await expect(p).resolves.toBe(true)
  })

  it('확인창: 취소를 누르면 false로 끝난다', async () => {
    render(<AppDialog />)
    const p = appConfirm('이 루틴을 삭제할까요?')
    fireEvent.click(await screen.findByText('취소'))
    await expect(p).resolves.toBe(false)
  })

  it('확인창: 배경을 탭하면 false로 끝난다', async () => {
    const { container } = render(<AppDialog />)
    const p = appConfirm('나갈까요?')
    await screen.findByText('나갈까요?')
    fireEvent.click(container.querySelector('.sheet-backdrop')!)
    await expect(p).resolves.toBe(false)
  })

  it('확인창: ESC는 false로 끝난다', async () => {
    render(<AppDialog />)
    const p = appConfirm('나갈까요?')
    await screen.findByText('나갈까요?')
    fireEvent.keyDown(window, { key: 'Escape' })
    await expect(p).resolves.toBe(false)
  })

  it('부가 설명(message)을 줄바꿈 유지로 보여준다', async () => {
    render(<AppDialog />)
    void appConfirm('이 기록을 삭제할까요?', { message: '되돌릴 수 없어요.' })
    expect(await screen.findByText('되돌릴 수 없어요.')).toBeInTheDocument()
  })

  it('위험 동작은 확인 버튼이 빨간색이다', async () => {
    render(<AppDialog />)
    void appConfirm('삭제할까요?', { confirmText: '삭제', danger: true })
    const btn = await screen.findByText('삭제')
    expect(btn).toHaveStyle({ background: '#DC2626' })
  })

  it('알림창: 버튼이 확인 하나뿐이고 닫으면 끝난다', async () => {
    render(<AppDialog />)
    const p = appAlert('기록을 복사했어요.')
    expect(await screen.findByText('기록을 복사했어요.')).toBeInTheDocument()
    expect(screen.queryByText('취소')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    await expect(p).resolves.toBeUndefined()
  })

  it('연속 요청은 큐로 하나씩 순서대로 뜬다', async () => {
    render(<AppDialog />)
    const p1 = appConfirm('첫 번째 질문')
    const p2 = appAlert('두 번째 알림')
    // 첫 요청이 떠 있는 동안 두 번째는 보이지 않는다
    expect(await screen.findByText('첫 번째 질문')).toBeInTheDocument()
    expect(screen.queryByText('두 번째 알림')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    await expect(p1).resolves.toBe(true)
    // 첫 요청을 닫으면 다음 요청이 이어서 뜬다
    expect(await screen.findByText('두 번째 알림')).toBeInTheDocument()
    fireEvent.click(screen.getByText('확인'))
    await expect(p2).resolves.toBeUndefined()
  })
})
