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

  it('규칙(수치) 설명은 노출하지 않는다', async () => {
    await addSession({ routineId: 1, date: new Date().toISOString(), note: '', entries: [], origin: 'workout' })
    render(<MemoryRouter><Grit /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/GRIT/)).toBeTruthy())
    expect(screen.queryByText(/3일째부터/)).toBeNull()
    expect(screen.queryByText('규칙')).toBeNull()
  })
})
