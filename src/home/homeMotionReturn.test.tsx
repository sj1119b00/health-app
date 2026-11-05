import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Exercise } from '../types'
import { AIHomeSection } from './HomeGrid'
import { MotionReturn } from '../lib/motionVisit'
import type { HomeData } from './widgets'

// 재현: 뒤로 돌아온 홈은 카드가 모두 멈춘 채 투명(.hw-wait)으로 마운트됐다가, 관찰자(IO)가 알려 준 뒤에야 보였다 —
// 전환 첫 프레임에 빈 격자가 비치고, IO가 0.4초보다 늦으면 전환이 끝난 뒤 카드 등장이 한 번 더 돌았다.
// 뒤로 온 홈은 기다리지 않고 바로 그린다(RouteFrame이 첫 페인트 전에 끝난 모습으로 정리).

const EX: Exercise[] = [{ id: 1, name: 'Bench', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }] // i18n-ok: 테스트 데이터
const data: HomeData = { sessions: [], exercises: EX, body: [], now: new Date(2026, 10, 4, 9), exName: () => 'Bench', routineName: () => 'A' }

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('a home returned to (back) renders its cards right away instead of waiting hidden for the observer', () => {
  const { container } = render(<MemoryRouter><MotionReturn.Provider value><AIHomeSection data={data} ai={false} /></MotionReturn.Provider></MemoryRouter>)
  const cells = [...container.querySelectorAll('.hw-grid > .hw-cell')]
  expect(cells.length).toBeGreaterThan(0)
  expect(cells.some((c) => c.classList.contains('hw-wait'))).toBe(false)
})

it('a home arrived at forward still waits until each card is first seen', () => {
  const { container } = render(<MemoryRouter><AIHomeSection data={data} ai={false} /></MemoryRouter>)
  const cells = [...container.querySelectorAll('.hw-grid > .hw-cell')]
  expect(cells.every((c) => c.classList.contains('hw-wait'))).toBe(true)
})
