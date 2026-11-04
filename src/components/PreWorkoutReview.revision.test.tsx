import { beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, act, fireEvent, waitFor } from '@testing-library/react'
import PreWorkoutReview from './PreWorkoutReview'
import { initialCoach, saveCoach } from '../ai/storage'
import * as native from '../lib/chatgptNative'
vi.mock('../lib/chatgptNative', () => ({ getChatGPTConnection: vi.fn(), requestChatGPT: vi.fn(), listChatGPTModels: vi.fn() }))
const context = { routine: {}, entries: [{ exerciseId: 1, targetWeight: 20, targetReps: 10, restSeconds: 90, sets: [null] }], catalog: [{ id: 1, name: 'Bench', equipment: 'barbell' }], localSuggestions: [], recentSessions: [], suggestWeight: true }
const grant = () => saveCoach({ ...initialCoach(), consent: true, model: 'real' })
beforeEach(() => { cleanup(); localStorage.clear(); grant(); vi.mocked(native.getChatGPTConnection).mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a', registrationId: 'first' }); vi.mocked(native.listChatGPTModels).mockResolvedValue([{ slug: 'real', displayName: 'Real' }]); vi.mocked(native.requestChatGPT).mockResolvedValue(JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 25, reps: 8 }], reason: 'Performance' }] })) })
it('invalidates a displayed preview immediately on revoke even if same-model regrant follows', async () => {
 render(<PreWorkoutReview context={context} onStart={vi.fn()} onLegacy={vi.fn()} />); await screen.findByRole('checkbox')
 act(() => { saveCoach(initialCoach()); grant() })
 expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
 let finish!: (raw: string) => void
 vi.mocked(native.requestChatGPT).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
 fireEvent.click(screen.getByText('다시 시도'))
 await waitFor(() => expect(finish).toBeDefined())
 try { expect(screen.queryByRole('checkbox')).not.toBeInTheDocument() }
 finally { await act(async () => { finish('{"kind":"no_change"}') }) }
})
it('does not start or show a late old result after revoke and same-model regrant', async () => {
 let finish!: (raw: string) => void
 vi.mocked(native.requestChatGPT).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
 const start = vi.fn()
 render(<PreWorkoutReview context={context} onStart={start} onLegacy={vi.fn()} />)
 await waitFor(() => expect(finish).toBeDefined())
 act(() => { saveCoach(initialCoach()); grant() })
 await act(async () => { finish('{"kind":"no_change"}') })
 expect(start).not.toHaveBeenCalled(); expect(await screen.findByRole('alert')).toBeInTheDocument()
})
it('rechecks native identity on focus and discards a stale preview', async () => {
 render(<PreWorkoutReview context={context} onStart={vi.fn()} onLegacy={vi.fn()} />); await screen.findByRole('checkbox')
 vi.mocked(native.getChatGPTConnection).mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a', registrationId: 'second' })
 act(() => window.dispatchEvent(new Event('focus')))
 expect(await screen.findByRole('alert')).toBeInTheDocument()
})
it('shows each set before and after in one flat list with a full-size selectable row', async () => {
 vi.mocked(native.requestChatGPT).mockResolvedValue(JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: 1, targets: [{ weight: 25, reps: 8 }], reason: 'Stop if pain starts during the press.' }] }))
 render(<PreWorkoutReview context={context} onStart={vi.fn()} onLegacy={vi.fn()} />)
 const box = await screen.findByRole('checkbox', { name: 'Bench' })
 expect(box.closest('label')).toHaveClass('pwr-pick')
 const table = screen.getByRole('table')
 expect(table).toHaveTextContent('20 kg × 10'); expect(table).toHaveTextContent('25 kg × 8')
 expect(screen.getByText('Stop if pain starts during the press.')).toHaveClass('pwr-reason')
 expect(document.querySelector('.pwr .card')).toBeNull()
 const apply = screen.getByRole('button', { name: /선택 적용|Apply selected/ }); expect(apply).toBeDisabled(); fireEvent.click(box); expect(apply).toBeEnabled()
})
