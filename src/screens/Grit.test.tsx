import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Grit from './Grit'
import { db } from '../db'
import { addSession } from '../repo'

describe('Grit 화면', () => {
  beforeEach(async () => { await db.sessions.clear() })

  it('그릿 숫자와 GRIT 라벨을 렌더한다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/GRIT/)).toBeTruthy())
  })

  it('간단 설명은 질적으로만 — 상승·감소 수치와 규칙 디테일은 노출하지 않는다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/그릿 지수란/)).toBeTruthy())
    expect(screen.getByText(/운동을 완료하면 지수가 올라가요/)).toBeTruthy()
    expect(screen.getByText(/점점 더 많이/)).toBeTruthy()        // 지속 보상은 질적으로만
    expect(screen.queryByText(/\+\d/)).toBeNull()               // 상승 수치 비노출
    expect(screen.queryByText(/−2|−4/)).toBeNull()              // 감소 수치 비노출
    expect(screen.queryByText(/3일/)).toBeNull()                // 리셋·유예 일수 비노출
    expect(screen.queryByText('규칙')).toBeNull()               // 옛 규칙 나열 아님
  })

  it('큰 숫자는 회전 요소로 감싸고, 화면이 다시 보이면 다시 회전한다(요소 교체)', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    const first = await screen.findByTestId('grit-spin')
    expect(first.className).toContain('grit-spin')
    act(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const second = screen.getByTestId('grit-spin')
    expect(second).not.toBe(first) // key가 바뀌어 새 요소 → 애니메이션 재생
  })

  it('회전은 정확히 한 바퀴 단위로 끝난다 — 반 바퀴에서 멈추면 숫자가 거울처럼 뒤집힌 채 남는다', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const end = css.match(/@keyframes gritSpin\b[\s\S]*?to\s*\{[^}]*rotateY\((-?[\d.]+)deg\)/)
    expect(end).not.toBeNull()
    expect(Number(end![1]) % 360).toBe(0)
  })
})
