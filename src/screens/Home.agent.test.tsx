import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Home from './Home'
const state = vi.hoisted(() => ({ lang: false, guide: false, boundary: vi.fn() }))
vi.mock('../i18n', () => ({ hasChosenLang: () => state.lang, t: (key: string) => key, tn: (key: string) => key }))
vi.mock('../lib/tour', () => ({ isTourSeen: () => state.guide }))
vi.mock('../agent/AgentHome', () => ({ AgentHomeBoundary: (props: { fallback: unknown }) => { state.boundary(props); return <p>Agent boundary</p> } }))
afterEach(() => { cleanup(); vi.clearAllMocks() })
function mount() { render(<MemoryRouter><Routes><Route path="/" element={<Home />} /><Route path="/language" element={<p>Choose language</p>} /><Route path="/guide" element={<p>Read guide</p>} /></Routes></MemoryRouter>) }
it('gates language before mounting the AI boundary', () => { state.lang = false; state.guide = false; mount(); expect(screen.getByText('Choose language')).toBeInTheDocument(); expect(state.boundary).not.toHaveBeenCalled() })
it('gates guide before mounting the AI boundary', () => { state.lang = true; state.guide = false; mount(); expect(screen.getByText('Read guide')).toBeInTheDocument(); expect(state.boundary).not.toHaveBeenCalled() })
it('mounts the boundary with preserved original home fallback after onboarding', () => { state.lang = true; state.guide = true; mount(); expect(screen.getByText('Agent boundary')).toBeInTheDocument(); expect(state.boundary.mock.calls[0][0].fallback).toBeTruthy() })
