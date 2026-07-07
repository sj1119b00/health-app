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
})
