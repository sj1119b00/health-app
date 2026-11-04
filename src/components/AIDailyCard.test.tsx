import { it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { StrictMode } from 'react'
import { act } from '@testing-library/react'
import AIDailyCard from './AIDailyCard'
import { saveCoach, initialCoach, loadCoach } from '../ai/storage'
import type { Provider } from '../ai/controller'
const plan = { kind: 'plan' as const, reason: 'New data advice', schedule: 'Rest today', routines: [{ name: 'A', exercises: [{ exerciseId: 1, targetWeight: null, targetReps: 8, targetSets: 3, restSeconds: 90, loadNote: 'Unknown' }] }] }
const provider: Provider = { getChatGPTConnection: vi.fn(async () => ({ supported: true, connected: true, planEnabled: true })), connectChatGPT: vi.fn(), disconnectChatGPT: vi.fn(), listChatGPTModels: vi.fn(), requestChatGPT: vi.fn(async () => JSON.stringify(plan)) }
beforeEach(() => { localStorage.clear(); vi.clearAllMocks() }); afterEach(cleanup)
it('automatic daily survives initial context fingerprint hydration in StrictMode', async () => {
 const { db } = await import('../db')
 await db.exercises.put({ id: 1, name: 'Squat', muscle: '하체', equipment: 'freeweight', incrementKg: 5 })
 saveCoach({ ...initialCoach(), consulted: true, answers: 4, consent: true, showDaily: true, autoDaily: true, model: 'gpt-6.1-sol', draft: plan })
 const p: Provider = { ...provider,
  getChatGPTConnection: vi.fn(async () => {
   await new Promise(resolve => setTimeout(resolve, 1))
   return { supported: true, connected: true, planEnabled: true, account: 'same' }
  }),
  requestChatGPT: vi.fn(async () => {
   await new Promise(resolve => setTimeout(resolve, 50))
   return JSON.stringify(plan)
  }) }
 render(<StrictMode><MemoryRouter><AIDailyCard provider={p} /></MemoryRouter></StrictMode>)
 await waitFor(() => expect(loadCoach().lastDailyAttempt).toBeDefined())
 await act(async () => { await new Promise(resolve => setTimeout(resolve, 150)) })
 expect(loadCoach().daily?.plan).toEqual(plan)
 expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
it('manual refresh retries a retained automatic attempt with delayed native calls', async () => {
 const { db } = await import('../db')
 await db.exercises.put({ id: 1, name: 'Squat', muscle: '하체', equipment: 'freeweight', incrementKg: 5 })
 saveCoach({ ...initialCoach(), consulted: true, answers: 4, consent: true, showDaily: true, autoDaily: true, model: 'gpt-6.1-sol', draft: plan })
 const { CoachController } = await import('../ai/controller')
 const seed = new CoachController({ ...provider, requestChatGPT: vi.fn(async () => { throw new Error('LIMIT') }) })
 await expect(seed.daily(true)).rejects.toThrow('LIMIT')
 const p: Provider = { ...provider,
  getChatGPTConnection: vi.fn(async () => {
   await new Promise(resolve => setTimeout(resolve, 5))
   return { supported: true, connected: true, planEnabled: true }
  }),
  requestChatGPT: vi.fn(async () => {
   await new Promise(resolve => setTimeout(resolve, 30))
   return JSON.stringify(plan)
  }) }
 render(<StrictMode><MemoryRouter><AIDailyCard provider={p} /></MemoryRouter></StrictMode>)
 const refresh = await screen.findByRole('button', { name: '오늘 추천 갱신' })
 expect(p.requestChatGPT).not.toHaveBeenCalled()
 fireEvent.click(refresh)
 await screen.findByText('Rest today')
 expect(loadCoach().daily?.plan).toEqual(plan)
 expect(p.requestChatGPT).toHaveBeenCalledTimes(1)
})
it('unlinked default home performs no bridge calls or inference', () => {
 render(<MemoryRouter><AIDailyCard provider={provider} /></MemoryRouter>)
 expect(screen.queryByText('오늘 추천')).not.toBeInTheDocument(); expect(provider.getChatGPTConnection).not.toHaveBeenCalled(); expect(provider.requestChatGPT).not.toHaveBeenCalled()
})
it('daily advice shows whole actionable plan and opens it for explicit approval', async () => {
 const { db } = await import('../db'); await db.exercises.put({ id: 1, name: 'Squat', muscle: '하체', equipment: 'freeweight', incrementKg: 5 })
 saveCoach({ ...initialCoach(), consulted: true, answers: 4, consent: true, showDaily: true, daily: { key: 'today', plan } })
 render(<MemoryRouter><AIDailyCard provider={provider} /></MemoryRouter>)
 await screen.findByText('Squat')
 expect(screen.getByText(/3 × 8/)).toBeInTheDocument()
 expect(screen.getByText('Unknown')).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button', { name: '오늘 제안을 초안으로 검토' }))
 expect(loadCoach().draft).toEqual(plan)
 expect(await db.routines.count()).toBe(0)
})
it('linked prior consultation card defaults to manual with separate auto opt-in', async () => {
 const { db } = await import('../db'); await db.exercises.put({ id: 1, name: 'Squat', muscle: '하체', equipment: 'freeweight', incrementKg: 5 })
 saveCoach({ ...initialCoach(), consulted: true, answers: 4, showDaily: true, consent: true, model: 'm', draft: plan })
 render(<MemoryRouter><AIDailyCard provider={provider} /></MemoryRouter>)
 await screen.findByText('오늘 추천'); expect(provider.requestChatGPT).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole('button', { name: '오늘 추천 갱신' }))
 await screen.findByText('Rest today'); expect(provider.requestChatGPT).toHaveBeenCalledTimes(1)
 expect(loadCoach().autoDaily).toBe(false)
 await waitFor(() => expect(screen.getByRole('link', { name: '상담과 초안 보기' })).toHaveAttribute('href', '/ai-coach'))
})
