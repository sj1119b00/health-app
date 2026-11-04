import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AgentHome from './AgentHome'
const m = vi.hoisted(() => ({ analyze: vi.fn(), chat: vi.fn(), prepare: vi.fn(), execute: vi.fn() }))
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: true, autoDaily: false }) }))
vi.mock('./service', () => ({ AgentService: class { analyze = m.analyze; chat = m.chat; cancel() {} dispose() {} } }))
vi.mock('./actions', () => ({ prepareAgentAction: m.prepare, executeAgentAction: m.execute, cancelAgentAction: vi.fn(), invalidateAgentActions: vi.fn() }))
vi.mock('./facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-04', facts: [], routines: [], catalog: [], sessions: [], consultation: [] }) }))
afterEach(cleanup)
beforeEach(() => { vi.clearAllMocks() })
it('HOME cannot prepare or execute a routine action even if the provider returns one', async () => {
 m.chat.mockResolvedValue({ kind: 'action', operation: 'delete', routineId: 1 })
 m.analyze.mockResolvedValue({ kind: 'action', operation: 'delete', routineId: 1 })
 render(<MemoryRouter><AgentHome onBasic={() => {}} /></MemoryRouter>)
 // 홈에는 입력창이 없다 — 새로고침으로 분석을 요청해도 행동 결과는 실행되지 않아야 한다
 const refresh = await screen.findByRole('button', { name: /Refresh analysis|분석 새로고침/ })
 await waitFor(() => expect(refresh).toBeEnabled())
 fireEvent.click(refresh)
 await waitFor(() => expect(m.analyze).toHaveBeenCalledTimes(1))
 expect(m.chat).not.toHaveBeenCalled()
 expect(m.prepare).not.toHaveBeenCalled()
 expect(m.execute).not.toHaveBeenCalled()
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
 expect(screen.getByRole('link', { name: /AI routine management|AI 루틴 관리/ })).toHaveAttribute('href', '/ai-routines')
 expect(m.analyze.mock.calls[0][1].some((h: { role: string }) => h.role === 'user')).toBe(false) // 홈은 사용자 문장을 보내지 않는다
})
