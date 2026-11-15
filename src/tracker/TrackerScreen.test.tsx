import { beforeEach, describe, expect, it } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { db } from '../db'
import { ensureDefaultExercises, ensureSettings } from '../repo'
import { clearDialogs } from '../lib/dialog'
import AppDialog from '../components/AppDialog'
import { ToastHost } from '../components/rd/Toast'
import History from '../screens/History'
import TrackerScreen from './TrackerScreen'
import { addEntry, archiveTracker, createTracker, listEntries, listTrackers } from './store'
import type { TrackerSpec } from './types'

/* i18n-ok 파일 전체: 기록장 테스트 데이터 */
configure({ asyncUtilTimeout: 4000 })
const PROTEIN: TrackerSpec = {
  name: '단백질 기록', icon: 'protein', kind: 'nutrition', entryMode: 'multi',
  fields: [
    { key: 'f1', name: '단백질', type: 'number', unit: 'g', required: true, summary: 'sum' },
    { key: 'f2', name: '먹은 것', type: 'text', required: false },
    { key: 'f3', name: '끼니', type: 'choice', options: ['아침', '점심', '저녁', '간식'], required: false },
  ],
  goal: { key: 'f1', per: 'day', lo: 115, hi: 160, source: 'calc', calcId: 'calc:protein.daily' },
}
const SLEEP: TrackerSpec = { name: '수면', icon: 'sleep', kind: 'sleep', entryMode: 'daily', fields: [{ key: 'f1', name: '잔 시간', type: 'number', unit: '시간', decimals: 1, required: true, summary: 'last' }] }

beforeEach(async () => {
  cleanup(); localStorage.clear(); clearDialogs()
  localStorage.setItem('health:tour:history', '1')
  await db.delete(); await db.open()
  await ensureSettings(); await ensureDefaultExercises()
})

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p> }
function mount(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tracker/:uid" element={<TrackerScreen />} />
        <Route path="/history" element={<><History /><Where /></>} />
      </Routes>
      <AppDialog />
      <ToastHost />
    </MemoryRouter>,
  )
}

describe('기록장 화면', () => {
  it('logs a protein entry and updates today and the ring', async () => {
    const tr = await createTracker(PROTEIN)
    mount(`/tracker/${tr.uid}`)
    fireEvent.change(await screen.findByLabelText(/^단백질/), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: '점심' }))
    fireEvent.click(screen.getByRole('button', { name: '기록하기' }))
    await waitFor(async () => expect(await listEntries(tr.uid)).toHaveLength(1))
    expect((await listEntries(tr.uid))[0].values).toEqual({ f1: 30, f3: '점심' })
    expect(await screen.findByRole('img', { name: '30g, 목표 115~160g' })).toBeInTheDocument()
    expect(screen.getByText('85g 더 채우면 목표예요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /점심.*30g/ })).toBeInTheDocument()
    expect(screen.getByText('적었어요')).toBeInTheDocument()
  })

  it('a required number left empty is not saved', async () => {
    const tr = await createTracker(PROTEIN)
    mount(`/tracker/${tr.uid}`)
    fireEvent.change(await screen.findByLabelText(/^단백질/), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '기록하기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('단백질 칸을 채워 주세요.')
    expect(await listEntries(tr.uid)).toHaveLength(0)
  })

  it('edit and delete with undo', async () => {
    const tr = await createTracker(PROTEIN)
    await addEntry(tr.uid, { f1: 30, f3: '점심' })
    mount(`/tracker/${tr.uid}`)
    fireEvent.click(await screen.findByRole('button', { name: /점심.*30g/ }))
    const sheet = await screen.findByRole('dialog', { name: /기록 고치기/ })
    fireEvent.change(within(sheet).getByLabelText(/^단백질/), { target: { value: '34' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '저장' }))
    await waitFor(async () => expect((await listEntries(tr.uid))[0].values.f1).toBe(34))

    fireEvent.click(await screen.findByRole('button', { name: /점심.*34g/ }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: /기록 고치기/ })).getByRole('button', { name: '지우기' }))
    await waitFor(async () => expect(await listEntries(tr.uid)).toHaveLength(0))
    expect(await screen.findByText('기록을 지웠어요')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(async () => expect(await listEntries(tr.uid)).toHaveLength(1))
    expect(await screen.findByRole('button', { name: /점심.*34g/ })).toBeInTheDocument()
  })

  it('archive asks with appConfirm and moves to the archive', async () => {
    const tr = await createTracker(PROTEIN)
    await addEntry(tr.uid, { f1: 30 })
    mount(`/tracker/${tr.uid}`)
    fireEvent.click(await screen.findByRole('button', { name: '기록장 메뉴' }))
    fireEvent.click(await screen.findByRole('button', { name: /^보관하기/ }))
    const dlg = await screen.findByRole('alertdialog')
    expect(dlg).toHaveTextContent('"단백질 기록" 기록장을 보관할까요?')
    fireEvent.click(within(dlg).getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect((await listTrackers({ archived: true }))).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: '기록장 메뉴' }))
    fireEvent.click(await screen.findByRole('button', { name: /^보관하기/ }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '보관하기' }))
    await waitFor(async () => expect(await listTrackers({ archived: true })).toHaveLength(1))
    expect(await screen.findByTestId('where')).toHaveTextContent('/history?tab=mine')
    expect(await listEntries(tr.uid)).toHaveLength(1) // 기록은 남는다
  })

  it('delete from the menu removes the tracker and its entries after confirming', async () => {
    const tr = await createTracker(PROTEIN)
    await addEntry(tr.uid, { f1: 30 })
    mount(`/tracker/${tr.uid}`)
    fireEvent.click(await screen.findByRole('button', { name: '기록장 메뉴' }))
    fireEvent.click(await screen.findByRole('button', { name: /^삭제하기/ }))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('적은 기록 1개도 함께 지워져요. 되돌릴 수 없어요.')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: '삭제하기' }))
    expect(await screen.findByTestId('where')).toHaveTextContent('/history?tab=mine')
    expect(await db.trackers.count()).toBe(0)
    expect(await listEntries(tr.uid)).toHaveLength(0)
  })

  it('an archived tracker can be deleted from the archive list', async () => {
    const tr = await createTracker(PROTEIN)
    await archiveTracker(tr.uid)
    mount('/history?tab=mine')
    fireEvent.click(await screen.findByRole('button', { name: /보관함 1개/ }))
    fireEvent.click(await screen.findByRole('button', { name: '삭제하기' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제하기' }))
    await waitFor(async () => expect(await db.trackers.count()).toBe(0))
  })

  it('restore from archive', async () => {
    const tr = await createTracker(PROTEIN)
    await archiveTracker(tr.uid)
    mount('/history?tab=mine')
    expect(await screen.findByText('아직 기록장이 없어요.')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /보관함 1개/ }))
    fireEvent.click(await screen.findByRole('button', { name: '되살리기' }))
    await waitFor(async () => expect(await listTrackers()).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: /기록장 목록/ }))
    expect(await screen.findByRole('button', { name: /단백질 기록/ })).toBeInTheDocument()
  })

  it('history tab lists trackers', async () => {
    const p = await createTracker(PROTEIN), s = await createTracker(SLEEP)
    await addEntry(p.uid, { f1: 30 }); await addEntry(p.uid, { f1: 20 }); await addEntry(s.uid, { f1: 7.2 })
    mount('/history?tab=mine')
    expect(await screen.findByRole('tab', { name: '기록장', selected: true })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /단백질 기록.*오늘 50 \/ 115g · 1일 연속/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /수면.*오늘 7.2시간/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /수면/ }))
    expect(await screen.findByRole('heading', { name: '수면' })).toBeInTheDocument()
  })

  it('a once-a-day tracker edits today\'s entry instead of adding another', async () => {
    const s = await createTracker(SLEEP)
    await addEntry(s.uid, { f1: 6.5 })
    mount(`/tracker/${s.uid}`)
    const input = await screen.findByLabelText(/^잔 시간/)
    expect(input).toHaveValue('6.5') // 기록을 읽은 뒤에 그려서 처음부터 오늘 기록이 들어 있다
    fireEvent.change(input, { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(async () => expect((await listEntries(s.uid)).map((e) => e.values.f1)).toEqual([7]))
  })
})
