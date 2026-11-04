import { beforeEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../db'
import { ensureSettings, ensureDefaultExercises, saveRoutine, listExercises } from '../repo'
import { initialCoach, saveCoach } from '../ai/storage'
import { loadActiveWorkout } from '../lib/activeWorkout'
import * as native from '../lib/chatgptNative'
import Workout from './Workout'
vi.mock('../lib/chatgptNative', () => ({ getChatGPTConnection: vi.fn(), listChatGPTModels: vi.fn(), requestChatGPT: vi.fn(), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn() }))
let rid: number, eid: number
beforeEach(async () => {
 cleanup(); localStorage.clear(); await db.delete(); await db.open(); await ensureSettings(); await ensureDefaultExercises()
 eid = (await listExercises())[0].id!; rid = await saveRoutine({ name: 'Trainer Test', order: 0, exercises: [{ exerciseId: eid, targetWeight: 20, targetReps: 10, targetSets: 2, restSeconds: 90 }] })
 saveCoach({ ...initialCoach(), consent: true, model: 'real' })
 vi.mocked(native.getChatGPTConnection).mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'a' }); vi.mocked(native.listChatGPTModels).mockResolvedValue([{ slug: 'real', displayName: 'Real' }]); vi.mocked(native.requestChatGPT).mockResolvedValue('{"kind":"no_change"}')
})
function renderSelected() { return render(<MemoryRouter initialEntries={['/workout?routine=' + rid]}><Workout /></MemoryRouter>) }
it('no_change silently starts original without confirmation, toast or trainer status (mock native bridge)', async () => {
 renderSelected(); await waitFor(() => expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20)); expect(screen.queryByText('현재 구성으로 진행하면 됩니다')).not.toBeInTheDocument(); expect(screen.queryByText('Your current workout is good to go.')).not.toBeInTheDocument(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(native.requestChatGPT).toHaveBeenCalled()
})
it('shows complete before/after and unchecked opt-in; applies only today, not routine', async () => {
 vi.mocked(native.requestChatGPT).mockImplementation(async () => JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: eid, targets: [{ weight: 22.5, reps: 8 }], reason: 'Recent performance' }] }))
 renderSelected(); expect(await screen.findByText('AI 트레이너 검토')).toBeInTheDocument(); expect(await screen.findAllByText(/^20 kg × 10$/)).toHaveLength(2); expect(screen.getByText(/22.5 kg × 8/)).toBeInTheDocument(); expect(screen.getByRole('checkbox')).not.toBeChecked(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByText('선택 적용하고 시작')); await waitFor(() => expect(loadActiveWorkout()?.work[0].drafts).toEqual([{ weight: 22.5, reps: 8 }])); expect((await db.routines.get(rid))?.exercises[0].targetWeight).toBe(20)
})
it('does not apply a preview after consent is revoked', async () => {
 vi.mocked(native.requestChatGPT).mockResolvedValue(JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: eid, targets: [{ weight: 25, reps: 8 }], reason: 'Adjustment' }] }))
 renderSelected(); await screen.findByRole('checkbox'); expect(screen.getByText('선택 적용하고 시작')).toBeDisabled(); fireEvent.click(screen.getByRole('checkbox')); saveCoach(initialCoach()); fireEvent.click(screen.getByText('선택 적용하고 시작')); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(loadActiveWorkout()).toBeNull()
})
it('bypasses an outstanding review and ignores its late changes', async () => {
 let resolve!: (value: string) => void
 vi.mocked(native.requestChatGPT).mockImplementation(() => new Promise(r => { resolve = r }))
 renderSelected(); await waitFor(() => expect(resolve).toBeDefined()); fireEvent.click(screen.getByText('원래 구성으로 시작')); await waitFor(() => expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20)); resolve(JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: eid, targets: [{ weight: 25, reps: 8 }], reason: 'Adjustment' }] })); await waitFor(() => expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()); expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20)
})
it('failure explicitly offers retry/original and bypass ignores late responses', async () => {
 vi.mocked(native.requestChatGPT).mockRejectedValue(new Error('offline')); renderSelected(); expect(await screen.findByText('AI 검토에 실패했습니다. 원래 구성으로 시작하거나 다시 시도하세요.')).toBeInTheDocument(); fireEvent.click(screen.getByText('원래 구성으로 시작')); await waitFor(() => expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20))
})
