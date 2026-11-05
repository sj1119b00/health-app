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
it('AI sheet shows the change unchecked with an AI tag; applying changes only today, not the routine', async () => {
 vi.mocked(native.requestChatGPT).mockImplementation(async () => JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: eid, targets: [{ weight: 22.5, reps: 8 }], reason: 'Recent performance' }] }))
 renderSelected(); expect(await screen.findByText('Trainer Test 시작 전에')).toBeInTheDocument()
 const box = await screen.findByRole('checkbox'); expect(box).toHaveAttribute('aria-checked', 'false')
 expect(screen.getByText('20kg')).toHaveClass('ss-was'); expect(screen.getByText('22.5kg')).toHaveClass('ss-new'); expect(screen.getByText(/목표 8회|Target 8/)).toBeInTheDocument(); // 목업 04: 원래 값 → 새 값 expect(screen.getByText('AI')).toBeInTheDocument()
 expect(screen.queryByText('Recent performance')).not.toBeInTheDocument() // 이유는 상세에만
 fireEvent.click(box); fireEvent.click(screen.getByText('고른 1개 적용하고 시작'))
 await waitFor(() => expect(loadActiveWorkout()?.work[0].drafts).toEqual([{ weight: 22.5, reps: 8 }])); expect((await db.routines.get(rid))?.exercises[0].targetWeight).toBe(20)
})
it('does not apply a preview after consent is revoked', async () => {
 vi.mocked(native.requestChatGPT).mockResolvedValue(JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: eid, targets: [{ weight: 25, reps: 8 }], reason: 'Adjustment' }] }))
 renderSelected(); const box = await screen.findByRole('checkbox'); expect(screen.queryByText(/개 적용하고 시작/)).not.toBeInTheDocument(); fireEvent.click(box); saveCoach(initialCoach()); fireEvent.click(screen.getByText('고른 1개 적용하고 시작')); expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(loadActiveWorkout()).toBeNull()
})
it('starts without waiting for AI and ignores late changes', async () => {
 let resolve!: (value: string) => void
 vi.mocked(native.requestChatGPT).mockImplementation(() => new Promise(r => { resolve = r }))
 renderSelected(); await waitFor(() => expect(resolve).toBeDefined()); expect(screen.getByRole('status')).toHaveTextContent('AI 점검 중'); fireEvent.click(screen.getByText('추천 없이 시작')); await waitFor(() => expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20)); resolve(JSON.stringify({ kind: 'changes', changes: [{ type: 'update', exerciseId: eid, targets: [{ weight: 25, reps: 8 }], reason: 'Adjustment' }] })); await waitFor(() => expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()); expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20)
})
it('AI failure shows a one-line notice and starting stays one tap', async () => {
 vi.mocked(native.requestChatGPT).mockRejectedValue(new Error('offline')); renderSelected(); expect(await screen.findByText('AI 점검을 못 했어요. 기록으로 계산한 추천만 보여요.')).toBeInTheDocument(); fireEvent.click(screen.getByText('추천 없이 시작')); await waitFor(() => expect(loadActiveWorkout()?.work[0].targetWeight).toBe(20))
})
it('exercises added in the sheet join today’s workout after the routine (creating a new one when missing)', async () => {
 let resolve!: (value: string) => void
 vi.mocked(native.requestChatGPT).mockImplementation(() => new Promise(r => { resolve = r }))
 renderSelected(); await waitFor(() => expect(resolve).toBeDefined())
 fireEvent.click(screen.getByRole('button', { name: '직접 운동 추가' }))
 fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Zzz custom move' } })
 fireEvent.click(screen.getByRole('button', { name: '+ "Zzz custom move" 직접 추가' })) // 검색 결과 없음 → 새 운동 만들기 폼
 fireEvent.click(screen.getByRole('button', { name: '추가하고 담기' }))
 expect(await screen.findByRole('button', { name: /Zzz custom move 빼기/ })).toBeInTheDocument()
 fireEvent.click(screen.getByText('고른 1개 적용하고 시작'))
 await waitFor(() => expect(loadActiveWorkout()?.work).toHaveLength(2))
 const created = (await listExercises()).find((e) => e.name === 'Zzz custom move')!
 expect(loadActiveWorkout()!.work.map((w) => w.exerciseId)).toEqual([eid, created.id])
 expect((await db.routines.get(rid))?.exercises).toHaveLength(1) // 루틴은 그대로
})
