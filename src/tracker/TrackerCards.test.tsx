import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db } from '../db'
import { AIHomeSection } from '../home/HomeGrid'
import type { HomeData } from '../home/widgets'
import { addEntry, createTracker, listEntries, setTrackerHomeHidden } from './store'
import type { TrackerSpec } from './types'

/* i18n-ok 파일 전체: 기록장 테스트 데이터 */
vi.mock('../agent/service', () => ({ AgentService: class { composeHome = vi.fn(); dispose() {} } }))
configure({ asyncUtilTimeout: 4000 })
const PROTEIN: TrackerSpec = {
  name: '단백질 기록', icon: 'protein', kind: 'nutrition', entryMode: 'multi',
  fields: [{ key: 'f1', name: '단백질', type: 'number', unit: 'g', required: true, summary: 'sum' }, { key: 'f2', name: '먹은 것', type: 'text', required: false }],
  goal: { key: 'f1', per: 'day', lo: 120, source: 'user' },
}
const WATER: TrackerSpec = { name: '물', icon: 'water', kind: 'water', entryMode: 'multi', fields: [{ key: 'f1', name: '마신 양', type: 'number', unit: 'ml', required: true }] }
const data: HomeData = { sessions: [], exercises: [], body: [], now: new Date(), exName: () => '', routineName: () => '' }
const mount = () => render(<MemoryRouter><Routes><Route path="/" element={<AIHomeSection data={data} ai={false} />} /><Route path="/tracker/:uid" element={<p>tracker-screen</p>} /></Routes></MemoryRouter>)

beforeEach(async () => { cleanup(); localStorage.clear(); await db.delete(); await db.open() })
afterEach(cleanup)

describe('홈 기록장 카드', () => {
  it('one card per active tracker', async () => {
    const p = await createTracker(PROTEIN)
    await createTracker(WATER)
    await addEntry(p.uid, { f1: 30 }); await addEntry(p.uid, { f1: 54 })
    mount()
    expect(await screen.findByRole('button', { name: '단백질 기록, 84 / 120g, 눌러서 적기' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^물, —/ })).toBeInTheDocument()
    expect(document.querySelectorAll('.rdt-cards .rdt-cardx')).toHaveLength(2)
    expect(screen.getByText('오늘 · 2번 적음')).toBeInTheDocument()
  })

  it('no trackers, no card row', async () => {
    mount()
    await waitFor(() => expect(document.querySelectorAll('.hw-grid [data-key]').length).toBe(25))
    expect(document.querySelector('.rdt-cards')).toBeNull()
  })

  it('tap opens the quick entry sheet', async () => {
    const p = await createTracker(PROTEIN)
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /^단백질 기록, 0 \/ 120g/ }))
    const sheet = await screen.findByRole('dialog', { name: '단백질 기록 · 지금 적기' })
    expect(within(sheet).queryByLabelText('먹은 것')).toBeNull() // 글 칸은 접어 둔다
    fireEvent.click(within(sheet).getByRole('button', { name: '+ 먹은 것' }))
    fireEvent.change(within(sheet).getByLabelText('먹은 것'), { target: { value: '닭가슴살' } })
    fireEvent.change(within(sheet).getByLabelText(/^단백질/), { target: { value: '25' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '기록하기' }))
    await waitFor(async () => expect((await listEntries(p.uid)).map((e) => e.values)).toEqual([{ f1: 25, f2: '닭가슴살' }]))
    expect(await screen.findByRole('button', { name: '단백질 기록, 25 / 120g, 눌러서 적기' })).toBeInTheDocument()
  })

  it('hidden tracker card appears in the hidden list and restores', async () => {
    const p = await createTracker(PROTEIN)
    await setTrackerHomeHidden(p.uid, true)
    mount()
    fireEvent.click(await screen.findByRole('button', { name: '숨긴 카드 1개' }))
    const sheet = await screen.findByRole('dialog', { name: '숨긴 카드 1개' })
    expect(within(sheet).getByText('단백질 기록')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^단백질 기록,/ })).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: '다시 보이기' }))
    expect(await screen.findByRole('button', { name: /^단백질 기록,/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: /숨긴 카드/ })).toBeNull())
  })
})
