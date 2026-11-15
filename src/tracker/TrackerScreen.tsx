import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { t } from '../i18n'
import { appConfirm } from '../lib/dialog'
import { dowLabel } from '../lib/dateFmt'
import { SegTabs, Sheet } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'
import { showToast } from '../components/rd/toastBus'
import { confirmDeleteTracker } from './deleteFlow'
import { EntryForm } from './EntryForm'
import { entryLine, fmtNum, goalValue, hhmm, primaryField, todayKey, visibleFields, withUnit } from './format'
import { addEntry, archiveTracker, deleteEntry, getTracker, listEntries, restoreEntry, setTrackerHomeHidden, specOf, unarchiveTracker, updateEntry, updateTracker } from './store'
import { dayKeys, fieldStats, goalDays, streak } from './summary'
import { TrackerIcon } from './TrackerIcon'
import type { Tracker, TrackerEntry } from './types'
import './tracker.css'

/**
 * 기록장 화면(스펙 17.5) — 공용 틀 하나로 모든 기록장을 그린다.
 * 위: 오늘 요약(목표 고리) / 가운데: 빠른 입력 / 아래: 오늘 기록·최근 7일 막대·4주 추이. 숫자는 전부 앱 계산.
 * 메뉴: 목표 정하기(사용자가 직접 정한 값만)·홈 카드 숨기기·보관하기(appConfirm, 기록은 남음)·삭제하기(기록도 지움, 보관한 기록장에서도).
 */
export default function TrackerScreen() {
  const { uid = '' } = useParams()
  const navigate = useNavigate()
  const tr = useLiveQuery(async () => (await getTracker(uid)) ?? null, [uid])
  const loaded = useLiveQuery(() => listEntries(uid), [uid])
  const [formKey, setFormKey] = useState(0)
  const menu = useClosable(), goalSheet = useClosable(), editSheet = useClosable()
  const [editing, setEditing] = useState<TrackerEntry | null>(null)
  const [undo, setUndo] = useState<TrackerEntry | null>(null)
  useEffect(() => { if (!undo) return; const id = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(id) }, [undo])

  const back = () => navigate(-1)
  // 기록까지 읽은 뒤에 그린다 — 빠른 입력의 기본값(최근 값·오늘 기록)이 처음부터 맞게
  if (tr === undefined || loaded === undefined) return <div className="rdt" />
  if (tr === null) return (
    <div className="rdt">
      <Head onBack={back} />
      <p className="rdt-empty">{t('rdt.notFound')}</p>
    </div>
  )

  const entries = loaded
  const now = new Date(), today = todayKey()
  const todays = entries.filter((e) => e.date === today)
  const dailyToday = tr.entryMode === 'daily' ? todays[todays.length - 1] : undefined
  const last = entries[entries.length - 1]?.values

  async function archive() {
    menu.hide()
    if (!(await appConfirm(t('rdt.archive.title', { name: tr!.name }), { message: t('rdt.archive.msg'), confirmText: t('rdt.menu.archive'), danger: true }))) return
    await archiveTracker(tr!.uid)
    showToast(t('rdt.archived'))
    navigate('/history?tab=mine', { replace: true })
  }
  async function removeTracker() {
    menu.hide()
    if (await confirmDeleteTracker(tr!)) navigate('/history?tab=mine', { replace: true })
  }
  async function restore() {
    try { await unarchiveTracker(tr!.uid); showToast(t('rdt.restored')) } catch { showToast(t('rdt.full')) }
  }
  async function toggleHome() {
    menu.hide()
    await setTrackerHomeHidden(tr!.uid, !tr!.homeHidden)
    showToast(t(tr!.homeHidden ? 'rdt.shown' : 'rdt.hidden'))
  }
  async function remove(e: TrackerEntry) {
    editSheet.hide()
    await deleteEntry(e.uid)
    setUndo(e)
  }

  return (
    <div className="rdt">
      <Head onBack={back} tr={tr} onMenu={menu.show} />
      {tr.archived && (
        <div className="rdt-banner" role="status">
          <span>{t('rdt.archivedBanner')}</span>
          <button type="button" className="rdh-btn-soft m-press nw" onClick={() => void restore()}>{t('rdt.restore')}</button>
        </div>
      )}
      <TodayCard tr={tr} entries={entries} now={now} />
      {!tr.archived && (
        <section className="rdt-card">
          <div className="rdt-card-h"><b>{t('rdt.quick')}</b><span className="nw">{tr.entryMode === 'daily' ? t('rdt.quickDaily') : t('rdt.quickAt', { time: hhmm(now.toISOString()) })}</span></div>
          <EntryForm key={`${formKey}:${dailyToday?.uid ?? ''}`} tracker={tr} initial={dailyToday?.values} last={last}
            submitLabel={dailyToday ? t('rdt.edit.save') : t('rdt.save')}
            onSubmit={async (values) => {
              if (dailyToday) await updateEntry(dailyToday.uid, values)
              else await addEntry(tr.uid, values)
              showToast(t('rdt.saved'))
              setFormKey((k) => k + 1)
            }} />
        </section>
      )}
      <section className="rdt-card">
        <div className="rdt-card-h"><b>{t('rdt.todayList')}</b>{todays.length > 0 && !tr.archived && <span className="nw">{t('rdt.tapEdit')}</span>}</div>
        {!todays.length && <span className="rdt-muted">{t('rdt.noneToday')}</span>}
        {todays.map((e) => { const l = entryLine(tr, e); return (
          <button key={e.uid} type="button" className="rdt-row m-press" disabled={!!tr.archived} onClick={() => { setEditing(e); editSheet.show() }}>
            <span className="rdt-row-t nw">{hhmm(e.at)}</span>
            <span className="ell">{l.rest || ' '}</span>
            {l.main && <b className="rdt-row-v nw">{l.main}</b>}
          </button>
        ) })}
      </section>
      <WeekBars tr={tr} entries={entries} now={now} />
      <Trend tr={tr} entries={entries} now={now} />

      {menu.open && (
        <Sheet closing={menu.closing} onClose={() => menu.hide()} label={t('rdt.menu')}>
          {!tr.archived && <>
            <button type="button" className="rdt-mitem m-press" onClick={() => { menu.hide(); goalSheet.show() }}>
              <b>{t('rdt.menu.goal')}</b>
              {tr.goal && <span className="ell">{t('rdt.menu.goalNow', { v: goalValue(tr.goal, tr.fields.find((f) => f.key === tr.goal!.key)), src: t(tr.goal.source === 'calc' ? 'rdt.src.calc' : 'rdt.src.user') })}</span>}
            </button>
            <button type="button" className="rdt-mitem m-press" onClick={() => void toggleHome()}>
              <b>{t(tr.homeHidden ? 'rdt.menu.show' : 'rdt.menu.hide')}</b>
              {!tr.homeHidden && <span className="ell">{t('rdt.menu.hideSub')}</span>}
            </button>
            <button type="button" className="rdt-mitem m-press" onClick={() => void archive()}>
              <b>{t('rdt.menu.archive')}</b>
              <span className="ell">{t('rdt.menu.archiveSub')}</span>
            </button>
          </>}
          <button type="button" className="rdt-mitem danger m-press" onClick={() => void removeTracker()}>
            <b>{t('rdt.menu.delete')}</b>
            <span className="ell">{t('rdt.menu.deleteSub')}</span>
          </button>
        </Sheet>
      )}
      {goalSheet.open && <GoalSheet tr={tr} closing={goalSheet.closing} onClose={() => goalSheet.hide()} />}
      {editSheet.open && editing && (
        <Sheet closing={editSheet.closing} onClose={() => editSheet.hide()} label={t('rdt.edit.title', { time: hhmm(editing.at) })}>
          <h2 className="rdh-sheet-title">{t('rdt.edit.title', { time: hhmm(editing.at) })}</h2>
          <EntryForm key={editing.uid} tracker={tr} initial={editing.values} submitLabel={t('rdt.edit.save')}
            onSubmit={async (values) => { await updateEntry(editing.uid, values); editSheet.hide(); showToast(t('rdt.saved')) }}
            onDelete={() => void remove(editing)} />
        </Sheet>
      )}
      {undo && (
        <div className="rdt-toast" role="status">
          <span>{t('rdt.deleted')}</span>
          <button type="button" onClick={() => { void restoreEntry(undo); setUndo(null) }}>{t('rdt.undo')}</button>
        </div>
      )}
    </div>
  )
}

function Head({ onBack, tr, onMenu }: { onBack: () => void; tr?: Tracker; onMenu?: () => void }) {
  return (
    <header className="rdt-head">
      <button type="button" className="rdt-iconbtn m-press" aria-label={t('common.back')} onClick={onBack}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
      <span className="rdt-title">{tr && <><span className="rdt-ic sm" aria-hidden="true"><TrackerIcon icon={tr.icon} size={17} /></span><h1 className="ell">{tr.name}</h1></>}</span>
      {onMenu ? <button type="button" className="rdt-iconbtn m-press" aria-label={t('rdt.menu')} onClick={onMenu}><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></button> : <span />}
    </header>
  )
}

/** 오늘 요약: 목표가 있으면 고리(하루 목표 = 오늘, 한 주 목표 = 최근 7일 합), 없으면 오늘 값 */
function TodayCard({ tr, entries, now }: { tr: Tracker; entries: TrackerEntry[]; now: Date }) {
  const pf = primaryField(tr)
  const g = tr.goal && pf?.key === tr.goal.key ? tr.goal : undefined
  const st = pf ? fieldStats(tr, entries, pf.key, now) : undefined
  const cur = g?.per === 'week' ? st?.sum7 : st?.today
  const todays = entries.filter((e) => e.date === todayKey()).length
  const n = streak(entries, now)
  const value = pf && cur !== undefined ? (pf.type === 'check' ? fmtNum(cur) : withUnit(cur, pf)) : pf ? '—' : String(todays)
  const pct = g ? Math.min(100, Math.round(((cur ?? 0) / g.lo) * 100)) : 0
  const left = g && (cur ?? 0) < g.lo ? withUnit(Math.round((g.lo - (cur ?? 0)) * 10) / 10, pf) : null
  return (
    <section className={`rdt-card rdt-today${g ? '' : ' plain'}`}>
      {g && (
        <svg className="rdt-ring" viewBox="0 0 42 42" width="120" height="120" role="img" aria-label={t('rdt.ringAria', { v: value, g: goalValue(g, pf) })}>
          <circle cx="21" cy="21" r="15.9" fill="none" stroke="#eef2f7" strokeWidth="4.2" />
          <circle className="rdt-ring-arc" cx="21" cy="21" r="15.9" fill="none" stroke="var(--accent)" strokeWidth="4.2" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} transform="rotate(-90 21 21)" />
          <text x="21" y="22.4" textAnchor="middle" fontSize="7.4" fontWeight="900" fill="#0f172a">{value}</text>
          <text x="21" y="28" textAnchor="middle" fontSize="3.3" fontWeight="700" fill="#5b6878">{t('rdt.goalShort', { v: goalValue(g, pf) })}</text>
        </svg>
      )}
      <div className="rdt-today-b">
        <span className="rdt-muted nw">{t(g?.per === 'week' ? 'rdt.last7' : 'rdt.today')}{pf && !g ? ` · ${pf.name}` : ''}</span>
        {!g && <b className="rdt-big nw">{value}</b>}
        {g && <b className="rdt-today-m">{left ? t('rdt.left', { v: left }) : t('rdt.goalMet')}</b>}
        {!g && pf?.type === 'number' && <span className="rdt-muted">{t('rdt.noGoalYet')}</span>}
        <div className="rdt-pills">
          {tr.entryMode === 'multi' && todays > 0 && <span className="rdt-pill nw">{t('rdt.countToday', { n: todays })}</span>}
          {n > 0 && <span className="rdt-pill amber nw">{t('rdt.streak', { n })}</span>}
        </div>
      </div>
    </section>
  )
}

function WeekBars({ tr, entries, now }: { tr: Tracker; entries: TrackerEntry[]; now: Date }) {
  const pf = primaryField(tr)
  if (!pf) return null
  const g = tr.goal && tr.goal.key === pf.key && tr.goal.per === 'day' ? tr.goal : undefined
  const days = dayKeys(now, 7)
  const vals = fieldStats(tr, entries, pf.key, now).daily7
  const max = Math.max(1, ...vals.map((v) => v ?? 0), g?.hi ?? g?.lo ?? 0)
  const H = 112
  const y = (v: number) => Math.round((v / max) * H)
  const label = (d: string, i: number) => (i === 6 ? t('rdt.today') : dowLabel(new Date(`${d}T12:00:00`).getDay()))
  return (
    <section className="rdt-card">
      <div className="rdt-card-h"><b>{t('rdt.last7')}</b>{g && <span className="nw">{t('rdt.goalDays', { n: goalDays(tr, entries, now, 7) })}</span>}</div>
      <div className="rdt-bars" style={{ height: H }} role="img" aria-label={days.map((d, i) => `${label(d, i)} ${vals[i] === null ? '—' : withUnit(vals[i]!, pf)}`).join(', ')}>
        {g && <span className="rdt-band" style={{ bottom: y(g.lo), height: g.hi !== undefined ? Math.max(2, y(g.hi) - y(g.lo)) : 2 }} />}
        {vals.map((v, i) => (
          <span key={days[i]} className={`rdt-bar${i === 6 ? ' now' : g && (v ?? 0) < g.lo ? ' soft' : ''}`} style={{ height: v ? Math.max(4, y(v)) : 0, ['--d' as string]: `${i * 50}ms` }} />
        ))}
      </div>
      <div className="rdt-days">{days.map((d, i) => <span key={d} className={i === 6 ? 'now' : ''}>{label(d, i)}</span>)}</div>
    </section>
  )
}

/** 4주 추이: 주마다 기록한 날의 하루 평균(두 주 이상 있을 때만) */
function Trend({ tr, entries, now }: { tr: Tracker; entries: TrackerEntry[]; now: Date }) {
  const pf = primaryField(tr)
  if (!pf || pf.type === 'check') return null
  const d28 = fieldStats(tr, entries, pf.key, now).daily28
  const weeks = [0, 1, 2, 3].map((w) => { const xs = d28.slice(w * 7, w * 7 + 7).filter((v): v is number => v !== null); return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null })
  const pts = weeks.map((v, i) => (v === null ? null : { i, v })).filter((p): p is { i: number; v: number } => !!p)
  if (pts.length < 2) return null
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)), span = hi - lo || 1
  const xy = (p: { i: number; v: number }) => `${12 + p.i * 98},${58 - ((p.v - lo) / span) * 44}`
  const a = withUnit(pts[0].v, pf), b = withUnit(pts[pts.length - 1].v, pf)
  return (
    <section className="rdt-card">
      <div className="rdt-card-h"><b>{t('rdt.trend')}</b><span className="nw">{t('rdt.trendSub', { a, b })}</span></div>
      <svg viewBox="0 0 320 66" width="100%" height="66" role="img" aria-label={t('rdt.trendAria', { a, b })}>
        <line x1="0" y1="62" x2="320" y2="62" stroke="#eef2f7" />
        <polyline className="rdt-line" points={pts.map(xy).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" pathLength={100} />
        {(() => { const [x, yy] = xy(pts[pts.length - 1]).split(','); return <circle cx={x} cy={yy} r="4.5" fill="var(--accent)" /> })()}
      </svg>
    </section>
  )
}

/** 목표 정하기: 숫자 칸 하나·하루 또는 한 주. 값은 사용자가 직접 적은 것만(앱이 지어내지 않음) */
function GoalSheet({ tr, closing, onClose }: { tr: Tracker; closing?: boolean; onClose: () => void }) {
  const nums = visibleFields(tr).filter((f) => f.type === 'number')
  const [key, setKey] = useState(tr.goal?.key ?? nums[0]?.key ?? '')
  const [per, setPer] = useState<'day' | 'week'>(tr.goal?.per ?? 'day')
  const [val, setVal] = useState(tr.goal ? String(tr.goal.lo) : '')
  const [err, setErr] = useState('')
  const field = nums.find((f) => f.key === key)
  async function save() {
    const v = Number(val.replace(',', '.'))
    if (!Number.isFinite(v) || v <= 0) { setErr(t('rdt.goal.bad')); return }
    await updateTracker(tr.uid, { ...specOf(tr), goal: { key, per, lo: v, source: 'user' } })
    onClose()
  }
  async function clear() {
    const { goal: _g, ...rest } = specOf(tr)
    await updateTracker(tr.uid, rest)
    onClose()
  }
  return (
    <Sheet closing={closing} onClose={onClose} label={t('rdt.goal.title')}>
      <h2 className="rdh-sheet-title">{t('rdt.goal.title')}</h2>
      {!nums.length ? <p className="rdh-sheet-desc">{t('rdt.goal.none')}</p> : (
        <div className="rdt-form">
          <p className="rdh-sheet-desc">{t('rdt.goal.desc')}</p>
          {nums.length > 1 && <div className="rdt-chips">{nums.map((f) => <button key={f.key} type="button" className={`rdt-chip m-press nw${f.key === key ? ' on' : ''}`} aria-pressed={f.key === key} onClick={() => setKey(f.key)}>{f.name}</button>)}</div>}
          <SegTabs label={t('rdt.goal.title')} height={38} value={per === 'day' ? 0 : 1} onChange={(i) => setPer(i === 0 ? 'day' : 'week')} items={[t('rdt.goal.day'), t('rdt.goal.week')]} />
          <div className="rdt-field">
            <label htmlFor="rdt-goal" className="rdt-fl nw">{t('rdt.goal.value', { unit: field?.unit ?? '' })}</label>
            <input id="rdt-goal" className="rdt-in" inputMode="decimal" autoComplete="off" value={val} onChange={(e) => { setErr(''); setVal(e.target.value.replace(/[^0-9.,]/g, '')) }} />
          </div>
          {err && <span className="rdt-err" role="alert">{err}</span>}
          <div className={tr.goal ? 'rdt-acts two' : 'rdt-acts'}>
            {tr.goal && <button type="button" className="rdt-btn m-press" onClick={() => void clear()}>{t('rdt.goal.clear')}</button>}
            <button type="button" className="rdt-btn blue m-press" onClick={() => void save()}>{t('rdt.goal.save')}</button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
