import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AgentHomeBoundary } from './AgentHome'
const m = vi.hoisted(() => ({ collect: vi.fn(), now: '2026-11-03', analyze: vi.fn(), chat: vi.fn(), prepare: vi.fn(), execute: vi.fn(), cancel: vi.fn(), linked: true, consent: true }))
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: m.consent, autoDaily: false, model: 'model', messages: [] }) }))
vi.mock('../lib/chatgptNative', () => ({ getChatGPTConnection: async () => ({ supported: m.linked, connected: m.linked, planEnabled: m.linked, account: 'qa' }) }))
vi.mock('./service', () => ({ AgentService: class { analyze = m.analyze; chat = m.chat; cancel() {} dispose() {} } }))
vi.mock('./actions', () => ({ prepareAgentAction: m.prepare, executeAgentAction: m.execute, cancelAgentAction: m.cancel, invalidateAgentActions: vi.fn() }))
vi.mock('./facts', () => ({ collectAgentContext: async () => { m.collect(); return ({ date: m.now, facts: [{ id: 'f', type: 'trend', label: 'Bench', detail: 'Recorded sets', points: [{ label: '11/1', value: 40 }, { label: '11/2', value: 45 }], sourceSessionIds: [1, 2] }, { id: 'routine-2', type: 'routine', label: 'Secondary routine', detail: 'Four exercises', value: 4, unit: 'exercises', sourceSessionIds: [] }], catalog: [], routines: [], sessions: [], consultation: [] }) } }))
async function refresh() { const button = await screen.findByRole('button', { name: /Refresh analysis|분석 새로고침/ }); await waitFor(() => expect(button).toBeEnabled()); fireEvent.click(button) }
function mount(manager = false) { return render(<MemoryRouter><AgentHomeBoundary role={manager ? 'routines' : 'home'} fallback={<p>Basic home</p>} /></MemoryRouter>) }
beforeEach(() => { m.now = '2026-11-03'; m.linked = true; m.consent = true; vi.clearAllMocks(); m.analyze.mockResolvedValue({ kind: 'view', headline: 'Your progress', cards: [{ id: 'c', type: 'trend', title: 'Bench trend', text: 'Steady progress', factIds: ['f'] }] }) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it.each(['focus', 'visibilitychange'])('recollects and invalidates stale cards on %s without automatic transfer', async event => {
 mount(); await refresh(); await screen.findByText('Bench trend'); const count = m.collect.mock.calls.length; m.now = '2026-11-05'
 fireEvent(event === 'focus' ? window : document, new Event(event))
 await waitFor(() => expect(m.collect.mock.calls.length).toBeGreaterThan(count)); await waitFor(() => expect(screen.queryByText('Bench trend')).not.toBeInTheDocument()); expect(m.analyze).toHaveBeenCalledTimes(1)
})
it('recollects time-dependent facts every minute and invalidates stale cards', async () => {
 const interval = vi.spyOn(window, 'setInterval'); mount(); await refresh(); await screen.findByText('Bench trend'); const count = m.collect.mock.calls.length
 const tick = interval.mock.calls.find(call => call[1] === 60000)?.[0]; expect(tick).toBeTypeOf('function'); m.now = '2026-11-04'; act(() => { if (typeof tick === 'function') tick() })
 await waitFor(() => expect(m.collect.mock.calls.length).toBeGreaterThan(count)); await waitFor(() => expect(screen.queryByText('Bench trend')).not.toBeInTheDocument()); expect(m.analyze).toHaveBeenCalledTimes(1)
})
it('retains a valid AI view when clock recollection returns identical facts', async () => {
 const interval = vi.spyOn(window, 'setInterval'); mount(); await refresh(); await screen.findByText('Bench trend'); const count = m.collect.mock.calls.length
 const tick = interval.mock.calls.find(call => call[1] === 60000)?.[0]; act(() => { if (typeof tick === 'function') tick() })
 await waitFor(() => expect(m.collect.mock.calls.length).toBeGreaterThan(count)); await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)) }); expect(screen.getByText('Bench trend')).toBeInTheDocument(); expect(m.analyze).toHaveBeenCalledTimes(1)
})
it('keeps secondary facts behind expand and renders scalar facts compactly without hiding choices', async () => {
 m.analyze.mockResolvedValue({ kind: 'view', headline: 'Pick a routine', cards: [{ id: 'c', type: 'today', title: 'Your routines', text: 'Choose your next workout', factIds: ['routine-2', 'f'], choices: ['Start now'] }] })
 mount(); await refresh(); await screen.findByText('Your routines'); expect(screen.queryByRole('img', { name: 'Bench' })).not.toBeInTheDocument(); expect(screen.getByText('4 exercises')).toHaveClass('agent-value-inline'); expect(screen.getByRole('button', { name: 'Start now' })).toBeVisible(); fireEvent.click(screen.getByRole('button', { name: /Expand analysis|자세히 보기/ })); expect(screen.getByRole('img', { name: 'Bench' })).toBeInTheDocument()
})
it('previews every trusted set and drop and explicitly identifies cleared granular targets', async () => {
 const exercise = { exerciseId: 9, targetWeight: 50, targetReps: 8, targetSets: 2, restSeconds: 90 }
 m.chat.mockResolvedValue({ kind: 'action', operation: 'update', routineId: 1 })
 m.prepare.mockResolvedValue({ id: 'granular', action: { kind: 'action', operation: 'update' }, before: { id: 1, name: 'Upper', exercises: [{ ...exercise, setTargets: [{ weight: 50, reps: 8 }, { weight: 37, reps: 11, drops: [{ weight: 23, reps: 13 }] }] }] }, after: { id: 1, name: 'Upper', exercises: [exercise] } })
 mount(true); fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Update' } }); await waitFor(() => expect(screen.getByRole('button', { name: /Send|보내기/ })).toBeEnabled()); fireEvent.click(screen.getByRole('button', { name: /Send|보내기/ }))
 const dialog = await screen.findByRole('dialog')
 expect(dialog).toHaveTextContent('37 kg × 11')
 expect(dialog).toHaveTextContent('23 kg × 13')
 expect(dialog).toHaveTextContent(/cleared|제거/)
})
it('manager never offers confirmation when capability preparation is denied', async () => {
 m.chat.mockResolvedValue({ kind: 'action', operation: 'delete', routineId: 1 }); m.prepare.mockRejectedValue(new Error('DENIED'))
 mount(true); fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Archive Upper' } }); const send = screen.getByRole('button', { name: /Send|보내기/ }); await waitFor(() => expect(send).toBeEnabled()); fireEvent.click(send)
 expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(m.execute).not.toHaveBeenCalled()
})
it('manager cancels a late prepared capability after leaving the screen', async () => {
 let resolve!: (value: unknown) => void
 m.chat.mockResolvedValue({ kind: 'action', operation: 'delete', routineId: 1 }); m.prepare.mockImplementation(() => new Promise(r => { resolve = r }))
 const view = mount(true); fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Archive Upper' } }); const send = screen.getByRole('button', { name: /Send|보내기/ }); await waitFor(() => expect(send).toBeEnabled()); fireEvent.click(send)
 await waitFor(() => expect(m.prepare).toHaveBeenCalled()); view.unmount()
 await act(async () => resolve({ id: 'late', action: { kind: 'action', operation: 'delete' }, before: { id: 1, name: 'Upper', exercises: [] } }))
 expect(m.cancel).toHaveBeenCalledWith('late'); expect(m.execute).not.toHaveBeenCalled()
})
it('keeps basic home for unlinked or unconsented users', async () => { m.linked = false; mount(); expect(await screen.findByText('Basic home')).toBeInTheDocument(); expect(m.analyze).not.toHaveBeenCalled() })
it('does not require a completed interview and renders grounded charts after refresh', async () => { mount(); await refresh(); expect(await screen.findByText('Bench trend')).toBeInTheDocument(); expect(screen.getByRole('img', { name: 'Bench' })).toHaveTextContent('40'); expect(screen.getByRole('link', { name: /Connection|연결/ })).toHaveAttribute('href', '/ai-coach') })
it('answers adaptive home choices through the read-only analysis intent', async () => { m.analyze.mockResolvedValueOnce({ kind: 'question', text: 'How often?', choices: ['Twice'] }).mockResolvedValueOnce({ kind: 'question', text: 'Understood', choices: ['More technique'] }); mount(); await refresh(); fireEvent.click(await screen.findByRole('button', { name: 'Twice' })); expect(await screen.findByText('Understood')).toBeInTheDocument(); expect(m.chat).not.toHaveBeenCalled(); expect(m.analyze.mock.calls[1][1]).toContainEqual({ role: 'user', text: 'Twice' }) })
it('never executes a proposed mutation until explicit confirmation, and cancel invalidates it', async () => { m.chat.mockResolvedValue({ kind: 'action', operation: 'delete', routineId: 1 }); m.prepare.mockResolvedValue({ id: 'p', title: 'Archive Upper', action: { kind: 'action', operation: 'delete' }, before: { id: 1, name: 'Upper', exercises: [] }, expiresAt: Date.now() + 60000 }); mount(true); fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Archive Upper' } }); await waitFor(() => expect(screen.getByRole('button', { name: /Send|보내기/ })).toBeEnabled()); fireEvent.click(screen.getByRole('button', { name: /Send|보내기/ })); expect(await screen.findByRole('dialog')).toHaveTextContent('Upper'); expect(m.execute).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: /Cancel|취소/ })); expect(m.cancel).toHaveBeenCalledWith('p'); await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()) })
it('shows a truthful provider error and a basic fallback', async () => { m.analyze.mockRejectedValue(new Error('OFFLINE')); mount(); await refresh(); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(screen.queryByText('Your progress')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: /Basic home|기본 홈/ })); expect(screen.getByText('Basic home')).toBeInTheDocument() })

it('does not mount AI without consent', async () => { m.consent = false; mount(); expect(await screen.findByText('Basic home')).toBeInTheDocument(); expect(m.analyze).not.toHaveBeenCalled() })
it('keeps original routine, history and settings routes available', async () => { mount(); await refresh(); expect(screen.getByRole('link', { name: /^(Routines|루틴)$/ })).toHaveAttribute('href', '/routines'); expect(screen.getByRole('link', { name: /History|기록/ })).toHaveAttribute('href', '/history'); expect(screen.getByRole('link', { name: /^(Settings|설정)$/ })).toHaveAttribute('href', '/settings') })
it('refresh recollects the current dated context before analysis', async () => {
 mount(); await screen.findByRole('button', { name: /Refresh analysis|분석 새로고침/ }); await waitFor(() => expect(m.collect).toHaveBeenCalled()); const count = m.collect.mock.calls.length; m.now = '2026-11-04'; await refresh(); await screen.findByText('Bench trend'); expect(m.collect.mock.calls.length).toBeGreaterThan(count); expect(m.analyze.mock.calls[0][0].date).toBe('2026-11-04')
})
it('executes only when the trusted confirm control is clicked', async () => { m.chat.mockResolvedValue({ kind: 'action', operation: 'create', name: 'Upper' }); m.prepare.mockResolvedValue({ id: 'confirm-p', title: 'Create Upper', action: { kind: 'action', operation: 'create' }, after: { name: 'Upper', exercises: [] }, expiresAt: Date.now() + 60000 }); m.execute.mockResolvedValue(5); mount(true); fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Create Upper' } }); const send = screen.getByRole('button', { name: /Send|보내기/ }); await waitFor(() => expect(send).toBeEnabled()); fireEvent.click(send); expect(await screen.findByRole('dialog')).toHaveTextContent('Upper'); expect(m.execute).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: /Confirm and apply|변경 확인/ })); await waitFor(() => expect(m.execute).toHaveBeenCalledWith('confirm-p')); await waitFor(() => expect(m.collect.mock.calls.length).toBeGreaterThan(1)); expect(m.analyze).not.toHaveBeenCalled() })
it('names an unusable model response truthfully instead of calling it blocked', async () => { m.analyze.mockRejectedValue(new Error('INVALID_RESPONSE')); mount(); await refresh(); const alert = await screen.findByRole('alert'); expect(alert).toHaveTextContent(/could not be used|사용할 수 없어요/); expect(alert).not.toHaveTextContent(/blocked|허용되지/) })
it('offers expand only when a card has secondary facts and never clamps the finding sentence', async () => { m.analyze.mockResolvedValue({ kind: 'view', headline: 'Today', cards: [{ id: 'c', type: 'trend', title: 'Bench trend', text: 'Stop if your shoulder hurts.', factIds: ['f'] }] }); mount(); await refresh(); await screen.findByText('Bench trend'); expect(screen.queryByRole('button', { name: /Expand analysis|자세히 보기/ })).not.toBeInTheDocument(); expect(screen.getByText('Stop if your shoulder hurts.')).toBeVisible() })
it('manager stays on routine requests and does not show home analytics or evidence', async () => { mount(true); await screen.findByRole('textbox'); await waitFor(() => expect(screen.getByText('Secondary routine')).toBeInTheDocument()); expect(screen.queryByRole('img', { name: 'Bench' })).not.toBeInTheDocument(); expect(screen.queryByText(/View evidence|근거 보기/)).not.toBeInTheDocument(); expect(screen.queryByRole('link', { name: /AI routine management|AI 루틴 관리/ })).not.toBeInTheDocument(); expect(screen.getByRole('link', { name: /Edit manually|직접 편집/ })).toHaveAttribute('href', '/routines') })
it('preview compares each set side by side, marks changes and keeps confirm reachable', async () => {
 const exercise = { exerciseId: 9, targetWeight: 50, targetReps: 8, targetSets: 2, restSeconds: 90 }
 m.chat.mockResolvedValue({ kind: 'action', operation: 'update', routineId: 1 })
 m.prepare.mockResolvedValue({ id: 'cmp', action: { kind: 'action', operation: 'update' }, before: { id: 1, name: 'Upper', exercises: [exercise] }, after: { id: 1, name: 'Upper', exercises: [{ ...exercise, setTargets: [{ weight: 50, reps: 8 }, { weight: 40, reps: 10, drops: [{ weight: 30, reps: 12 }] }] }] } })
 mount(true); fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Update' } }); const send = screen.getByRole('button', { name: /Send|보내기/ }); await waitFor(() => expect(send).toBeEnabled()); fireEvent.click(send)
 const dialog = await screen.findByRole('dialog')
 const changed = dialog.querySelectorAll('[data-changed="true"]')
 expect([...changed].map(n => n.textContent).join(' ')).toMatch(/40 kg × 10/)
 expect([...changed].map(n => n.textContent).join(' ')).not.toMatch(/50 kg × 8/)
 expect(dialog).toHaveTextContent('30 kg × 12')
 expect(dialog.querySelector('.agent-preview-actions')).toContainElement(screen.getByRole('button', { name: /Confirm and apply|변경 확인/ }))
})
it('home has no chat composer; only the routine manager keeps one', async () => {
 mount(); await screen.findByRole('button', { name: /Refresh analysis|분석 새로고침/ })
 expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
 expect(screen.queryByRole('button', { name: /Send|보내기/ })).not.toBeInTheDocument()
 cleanup(); mount(true); expect(await screen.findByRole('textbox')).toBeInTheDocument()
})
