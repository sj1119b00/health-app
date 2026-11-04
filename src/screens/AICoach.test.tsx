import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import AICoach from './AICoach'
import { db } from '../db'
import { loadCoach, saveCoach, initialCoach } from '../ai/storage'
import type { Provider } from '../ai/controller'
const p: Provider = { getChatGPTConnection: vi.fn(async () => ({ supported: true, connected: true, planEnabled: true })), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(async () => {}), listChatGPTModels: vi.fn(async () => [{ slug: 'model', displayName: 'Model' }] ), requestChatGPT: vi.fn() }
beforeEach(async () => { localStorage.clear(); vi.clearAllMocks(); await db.routines.clear(); await db.exercises.clear(); await db.exercises.add({ id: 1, name: 'Squat', muscle: '하체', equipment: 'freeweight', incrementKg: 5 }) })
afterEach(cleanup)
it('MOCKED external inference UI end-to-end: private by default, 4 adaptive answers, draft, explicit apply, reopen', async () => {
 vi.mocked(p.requestChatGPT).mockResolvedValue(JSON.stringify({ kind: 'question', text: 'Tell me about training', choices: ['Unknown', 'Beginner'] }))
 const view = render(<AICoach provider={p} />)
 await screen.findByText('Model')
 expect(p.requestChatGPT).not.toHaveBeenCalled()
 expect(screen.getByRole('button', { name: '상담 시작' })).toBeDisabled()
 fireEvent.click(screen.getByLabelText(/OpenAI로 전송하는 데 동의/))
 fireEvent.click(screen.getByRole('button', { name: '상담 시작' }))
 await screen.findByRole('button', { name: 'Beginner' })
 fireEvent.change(screen.getByLabelText('답변 또는 수정 요청'), { target: { value: '무슨 뜻인가요?' } })
 vi.mocked(p.requestChatGPT).mockResolvedValueOnce(JSON.stringify({ kind: 'clarification', text: 'Training means exercise experience.' }))
 fireEvent.click(screen.getByRole('button', { name: '뜻 물어보기' }))
 await screen.findByText('Training means exercise experience.')
 expect(loadCoach().answers).toBe(0)
 for (let i = 0; i < 3; i++) { fireEvent.click(screen.getByRole('button', { name: 'Beginner' })); await waitFor(() => expect(loadCoach().answers).toBe(i + 1)) }
 vi.mocked(p.requestChatGPT).mockResolvedValueOnce(JSON.stringify({ kind: 'plan', reason: 'Safe gradual plan', schedule: 'Mon / Thu', routines: [{ name: 'A', exercises: [{ exerciseId: 1, targetWeight: 10, targetReps: 8, targetSets: 3, restSeconds: 90, loadNote: 'User load' }] }] }))
 fireEvent.click(screen.getByRole('button', { name: 'Beginner' }))
 await screen.findByText('Mon / Thu')
 expect(await db.routines.count()).toBe(0)
 fireEvent.click(screen.getByRole('button', { name: '새 루틴으로 적용' }))
 await waitFor(async () => expect(await db.routines.count()).toBe(1))
 view.unmount(); render(<AICoach provider={p} />)
 await screen.findByText('Mon / Thu')
 expect(screen.getByRole('button', { name: '적용됨' })).toBeDisabled()
})
it('unknown starting load remains editable, clearable and never silently becomes zero', async () => {
 saveCoach({ ...initialCoach(), answers: 4, draft: { kind: 'plan', reason: 'Safe', schedule: 'Mon', routines: [{ name: 'A', exercises: [{ exerciseId: 1, targetWeight: null, targetSets: 2, targetReps: 8, restSeconds: 90, loadNote: 'Try a comfortable light load, stop for pain' }] }] } })
 render(<AICoach provider={p} />)
 const load = await screen.findByRole('spinbutton', { name: /직접 확인한 시작 중량/ })
 fireEvent.change(load, { target: { value: '1' } })
 expect(screen.getByRole('spinbutton')).toHaveValue(1)
 fireEvent.change(load, { target: { value: '12.5' } })
 expect(loadCoach().draft?.routines[0].exercises[0].targetWeight).toBe(12.5)
 fireEvent.change(load, { target: { value: '' } })
 expect(loadCoach().draft?.routines[0].exercises[0].targetWeight).toBeNull()
 fireEvent.click(screen.getByRole('button', { name: '새 루틴으로 적용' }))
 await screen.findByRole('alert'); expect(await db.routines.count()).toBe(0)
 fireEvent.change(load, { target: { value: '5' } })
 fireEvent.click(screen.getByRole('button', { name: '새 루틴으로 적용' }))
 await waitFor(async () => expect(await db.routines.count()).toBe(1))
})
it('welcome is first-link only and plan badge reflects actual plan entitlement', async () => {
 let connected = false
 const connection = () => ({ supported: true, connected, planEnabled: connected })
 const linked = { ...p, getChatGPTConnection: vi.fn(async () => connection()), connectChatGPT: vi.fn(async () => { connected = true; return connection() }), disconnectChatGPT: vi.fn(async () => { connected = false }) }
 const view = render(<AICoach provider={linked} />)
 await waitFor(() => expect(screen.getByRole('button', { name: 'ChatGPT 연결' })).toBeEnabled())
 fireEvent.click(screen.getByRole('button', { name: 'ChatGPT 연결' }))
 await screen.findByText(/구독 연결이 완료되었습니다/)
 expect(loadCoach().welcomed).toBe(true)
 fireEvent.click(screen.getByRole('button', { name: '연결 해제' }))
 await screen.findByRole('button', { name: 'ChatGPT 연결' })
 view.unmount(); const second = render(<AICoach provider={linked} />)
 await waitFor(() => expect(screen.getByRole('button', { name: 'ChatGPT 연결' })).toBeEnabled())
 fireEvent.click(screen.getByRole('button', { name: 'ChatGPT 연결' }))
 await screen.findByRole('button', { name: '연결 해제' })
 expect(screen.queryByText(/구독 연결이 완료되었습니다/)).not.toBeInTheDocument()
 second.unmount()
 render(<AICoach provider={{ ...p, getChatGPTConnection: vi.fn(async () => ({ supported: true, connected: true, planEnabled: false })) }} />)
 await screen.findByRole('button', { name: '연결 해제' })
 expect(screen.queryByText(/Using ChatGPT plan/)).not.toBeInTheDocument()
})
it('unsupported platform honestly explains unavailability without inference', async () => {
 const unsupported = { ...p, getChatGPTConnection: vi.fn(async () => ({ supported: false, connected: false, planEnabled: false, reason: 'Native connection unavailable' })) }
 render(<AICoach provider={unsupported} />)
 await screen.findByText(/안드로이드·아이폰\)에서만/)
 expect(screen.getByRole('button', { name: 'ChatGPT 연결' })).toBeDisabled()
 expect(p.requestChatGPT).not.toHaveBeenCalled()
})
