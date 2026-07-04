import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Grit from './Grit'
import { db } from '../db'
import { addSession } from '../repo'

describe('Grit 화면', () => {
  beforeEach(async () => { await db.sessions.clear() })

  it('그릿 숫자와 GRIT 라벨, 규칙 카드를 렌더한다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/GRIT/)).toBeTruthy())
    // 규칙 설명이 있다(감소 규칙 문구 일부)
    expect(screen.getByText(/3일째부터/)).toBeTruthy()
  })
})
