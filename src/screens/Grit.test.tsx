import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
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

  it('간단 설명(+6·3일 경고)은 있지만 감소 수치는 노출하지 않는다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/그릿 지수란/)).toBeTruthy())
    expect(screen.getByText(/3일 이상 쉬면/)).toBeTruthy()       // 3일 경고(리셋+감소) 노출
    expect(screen.getAllByText(/\+6/).length).toBeGreaterThan(0) // 상승치 +6 노출
    expect(screen.queryByText(/−2|−4/)).toBeNull()              // 감소 수치 비노출
    expect(screen.queryByText('규칙')).toBeNull()               // 옛 규칙 나열 아님
  })
})
