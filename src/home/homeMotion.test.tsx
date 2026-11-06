import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Exercise, Session } from '../types'
import { AIHomeSection } from './HomeGrid'
import { observeVisibleMotion } from '../lib/motion'
import type { HomeData } from './widgets'

// 재현: 홈 카드가 스크롤로 보일 때 등장·카운트업이 두 번(마운트 때 화면 밖에서 한 번 + 보일 때 다시) 돌고,
// 화면 밖으로 나갔다 들어오면 또 돈다. 카드는 방문마다 처음 보일 때 정확히 한 번만 등장해야 한다.

const EX: Exercise[] = [{ id: 1, name: 'Bench', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }] // i18n-ok: 테스트 데이터
const NOW = new Date(2026, 10, 4, 9)
const sessions: Session[] = Array.from({ length: 8 }, (_, w) => ({
  id: w + 1, routineId: 1, date: new Date(2026, 10, 2 - w * 7, 19).toISOString(), note: '',
  entries: [{ exerciseId: 1, targetWeight: 60, targetReps: 8, targetSets: 1, sets: [{ status: 'done', weight: 60 + (8 - w) * 2.5, reps: 8 }] }],
}))
const data: HomeData = { sessions, exercises: EX, body: [], now: NOW, exName: () => 'Bench', routineName: () => 'A' }

type Rec = { cb: IntersectionObserverCallback; els: Set<Element> }
let observers: Rec[] = []
let starts = 0
const animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {} }))
/** el이 화면에 들어오거나(true) 나갈 때(false) — 그 안의 요소를 지켜보는 모든 관찰자에게 알린다 */
function see(el: Element, yes: boolean) {
  act(() => {
    for (const r of [...observers]) {
      const hits = [...r.els].filter((x) => el.contains(x))
      if (hits.length) r.cb(hits.map((target) => ({ target, isIntersecting: yes }) as IntersectionObserverEntry), {} as IntersectionObserver)
    }
  })
}

beforeEach(() => {
  localStorage.clear(); observers = []; starts = 0; animate.mockClear()
  vi.stubGlobal('IntersectionObserver', class {
    r: Rec
    constructor(cb: IntersectionObserverCallback) { this.r = { cb, els: new Set() }; observers.push(this.r) }
    observe(el: Element) { this.r.els.add(el) }
    unobserve(el: Element) { this.r.els.delete(el) }
    disconnect() { this.r.els.clear() }
  })
  // 프레임은 돌리지 않고 카운트업이 "시작된 횟수"만 센다(카운트업 1회 = 첫 requestAnimationFrame 1번)
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => { starts++; return starts }))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  Object.assign(HTMLElement.prototype, { animate })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete (HTMLElement.prototype as { animate?: unknown }).animate })

it('a home card enters exactly once per visit: paused off-screen, plays when first seen, never replays on scroll back', async () => {
  const { container } = render(<MemoryRouter><AIHomeSection data={data} ai={false} /></MemoryRouter>)
  // RouteFrame이 모든 화면에 거는 "보이면 재생" 관찰자도 함께 켠다(실제 앱과 같은 조건)
  const stop = observeVisibleMotion(container)
  await act(async () => { await Promise.resolve() })

  const cells = [...container.querySelectorAll<HTMLElement>('.hw-grid > .hw-cell')]
  const cell = cells.find((c) => c.querySelector('.hw-n'))!
  expect(cell).toBeTruthy()
  // 스크롤 연동 등장(.m-cell-*)은 카드 등장과 겹쳐 두 번 움직이므로 쓰지 않는다
  expect(container.querySelector('.m-cell-l, .m-cell-r')).toBeNull()
  // 보이기 전: 모션은 멈춰 있고(화면 밖) 숫자도 아직 굴리지 않는다
  expect(cells.every((c) => c.classList.contains('hw-wait'))).toBe(true)
  expect(starts).toBe(0)

  see(cell, true)
  expect(cell.classList.contains('hw-wait')).toBe(false)
  const card = cell.querySelector('.hw-card')!
  const cls = card.className, firstStarts = starts
  expect(firstStarts).toBeGreaterThan(0)
  // 카드 자체 CSS 등장만 — 공용 관찰자가 WAAPI 등장을 겹쳐 틀지 않는다
  expect(animate).not.toHaveBeenCalled()

  // 스크롤로 나갔다 다시 들어와도, 한 번 더 들어와도 다시 돌지 않는다
  see(cell, false); see(cell, true); see(cell, true)
  expect(starts).toBe(firstStarts)
  expect(animate).not.toHaveBeenCalled()
  expect(card.className).toBe(cls)
  expect(cell.classList.contains('hw-wait')).toBe(false)
  stop()
})

it('cards that appear together stagger; later cards revealed by scrolling start without the first-screen delay', () => {
  const { container } = render(<MemoryRouter><AIHomeSection data={data} ai={false} /></MemoryRouter>)
  const cells = [...container.querySelectorAll<HTMLElement>('.hw-grid > .hw-cell')]
  const delay = (c: HTMLElement) => (c.querySelector('.hw-card') as HTMLElement).style.getPropertyValue('--b')
  act(() => { const r = observers.find((o) => o.els.has(cells[0]))!; r.cb(cells.slice(0, 3).map((target) => ({ target, isIntersecting: true }) as unknown as IntersectionObserverEntry), {} as IntersectionObserver) })
  expect(cells.slice(0, 3).map(delay)).toEqual(['220ms', '310ms', '400ms'])
  see(cells[10], true)
  expect(delay(cells[10])).toBe('0ms')
})

// 화면 전환 때 RouteFrame이 이전 화면을 복제해 띄운다(.rd-ghost). 복제된 요소는 CSS 모션이 처음부터 다시 돌아
// 이미 보이던 홈 카드가 투명해졌다 다시 들어왔다(헤드리스 Chrome 측정: 원본 opacity 1 → 복제본 0, 선 dashoffset 600).
// 복제본의 홈·상세 모션은 끝난 모습으로 고정해야 한다(redesign.css의 공용 규칙이 홈·상세를 포함한 모든 화면을 덮는다).
it('route-transition ghost clones of home/detail keep finished motion instead of replaying it', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync('src/styles/redesign.css', 'utf8')
  const m = css.match(/\.rd-ghost \* \{([^}]*)\}/)
  expect(m?.[1]).toMatch(/animation-delay:\s*-\d+s\s*!important/)
})
