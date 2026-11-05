import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Home from './Home'
const state = vi.hoisted(() => ({ lang: false, guide: false, ai: false }))
vi.mock('../i18n', () => ({ hasChosenLang: () => state.lang, t: (key: string) => key, tn: (key: string) => key, getLang: () => 'ko' }))
vi.mock('../lib/tour', () => ({ isTourSeen: () => state.guide }))
vi.mock('../home/useAIReady', () => ({ useAIReady: () => state.ai, useAIStatus: () => (state.ai ? 'ready' : 'off') }))
vi.mock('../home/HomeGrid', () => ({ AIHomeSection: ({ ai }: { ai?: boolean }) => <p>{ai ? 'AI section' : 'Default section'}</p> }))
afterEach(() => { cleanup(); vi.clearAllMocks() })
function mount() { render(<MemoryRouter><Routes><Route path="/" element={<Home />} /><Route path="/language" element={<p>Choose language</p>} /><Route path="/guide" element={<p>Read guide</p>} /></Routes></MemoryRouter>) }
it('gates language before showing any home', () => { state.lang = false; state.guide = false; mount(); expect(screen.getByText('Choose language')).toBeInTheDocument(); expect(screen.queryByText('AI section')).not.toBeInTheDocument() })
it('gates guide before showing any home', () => { state.lang = true; state.guide = false; mount(); expect(screen.getByText('Read guide')).toBeInTheDocument(); expect(screen.queryByText('AI section')).not.toBeInTheDocument() })
it('keeps the fixed top (start button) and lets AI rank the card area when AI is ready', async () => {
  state.lang = true; state.guide = true; state.ai = true; mount()
  expect(await screen.findByText('AI section')).toBeInTheDocument()
  expect(screen.getByText('workout.start.title')).toBeInTheDocument()
  expect(screen.queryByText('Default section')).not.toBeInTheDocument()
})
it('shows the same card area (all widgets, default order) without AI when AI is not ready', async () => {
  state.lang = true; state.guide = true; state.ai = false; mount()
  expect(await screen.findByText('Default section')).toBeInTheDocument()
  expect(screen.queryByText('AI section')).not.toBeInTheDocument()
})
