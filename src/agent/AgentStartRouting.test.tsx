import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, within, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import AgentHome from './AgentHome'
vi.mock('../ai/storage', () => ({ loadCoach: () => ({ consent: true, autoDaily: false }) }))
vi.mock('../lib/activeWorkout', () => ({ loadActiveWorkout: () => null }))
vi.mock('./actions', () => ({ prepareAgentAction: vi.fn(), executeAgentAction: vi.fn(), cancelAgentAction: vi.fn(), invalidateAgentActions: vi.fn() }))
vi.mock('./facts', () => ({ collectAgentContext: async () => ({ date: '2026-11-04', facts: [{ id: 'r3', type: 'routine', routineId: 3, label: 'Routine', detail: 'Saved routine', sourceSessionIds: [] }], routines: [], sessions: [], catalog: [], consultation: [] }) }))
vi.mock('./service', () => ({ AgentService: class { cancel() {} dispose() {} async analyze() { return { kind: 'view', headline: 'Ready', cards: [{ id: 'r', type: 'today', title: 'Chosen routine', text: 'Use your saved routine', factIds: ['r3'], routineId: 3 }] } } } }))
function Location() { const l = useLocation(); return <output data-testid="route">{l.pathname + l.search}</output> }
beforeEach(() => { cleanup(); localStorage.clear() })
it('routes a home-selected routine through the preworkout review path, not legacy Session', async () => {
 render(<MemoryRouter><AgentHome onBasic={() => {}} /><Location /></MemoryRouter>)
 const refresh = await screen.findByRole('button', { name: /Refresh analysis|분석 새로고침/ }); await waitFor(() => expect(refresh).toBeEnabled()); fireEvent.click(refresh)
 const card = (await screen.findByText('Chosen routine')).closest('article')!
 fireEvent.click(within(card).getByRole('button', { name: /Start workout|운동 시작/ }))
 expect(screen.getByTestId('route')).toHaveTextContent('/workout?routine=3')
})
