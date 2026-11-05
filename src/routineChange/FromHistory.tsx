import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, listRoutinesIncludingArchived, listAllSessions, listExercises, getSettings, saveRoutine } from '../repo'
import type { Routine, Session } from '../types'
import { RefreshIcon } from '../components/icons'
import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { dowLabel, monthTitle } from '../lib/dateFmt'
import { fmtWeight } from '../lib/weight'
import { equipLabel } from '../i18n/labels'
import { routineExercisesFromSession, isOrphan, dedupeByComposition } from './historyRoutine'
import { PageTop } from './rdoParts'
import './routine-change.css'
import '../styles/rd-routines.css'

/**
 * 이전 기록에서 루틴 가져오기(목업 06). AI 없이 동작한다.
 * 지금 없는 루틴(보관·삭제·자유 운동)의 기록은 이름 대신 "첫 운동 외 N개" + 운동 요약으로 보이고, 저장할 때 이름을 입력받는다.
 */
export default function FromHistory() {
  const navigate = useNavigate()
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const active = useLiveQuery(listRoutines, [], [] as Routine[])
  const allRoutines = useLiveQuery(listRoutinesIncludingArchived, [], [] as Routine[])
  const exercises = useLiveQuery(listExercises, [], [])
  const [filter, setFilter] = useState<'all' | 'orphan' | number>('all')
  const [pick, setPick] = useState<Session | null>(null)
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState<'new' | 'overwrite'>('new')
  const [target, setTarget] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const exLabel = (id: number) => exName(exercises.find((e) => e.id === id)?.name ?? t('history.exercise.fallback'))
  const activeName = (s: Session) => active.find((r) => r.id === s.routineId)?.name
  const title = (s: Session) => activeName(s) ?? t('fh.firstPlus', { name: exLabel(s.entries[0]?.exerciseId), n: Math.max(0, s.entries.length - 1) })
  const list = useMemo(() => dedupeByComposition(sessions).filter((s) => filter === 'all' || (filter === 'orphan' ? isOrphan(s, active) : s.routineId === filter)), [sessions, active, filter])
  const months = useMemo(() => { const m = new Map<string, Session[]>(); list.forEach((s) => { const k = s.date.slice(0, 7); m.set(k, [...(m.get(k) ?? []), s]) }); return [...m.entries()] }, [list])

  async function save() {
    if (!pick || busy) return
    const rest = (await getSettings()).defaultRestSeconds
    const restFor = (id: number) => allRoutines.find((r) => r.id === pick.routineId)?.exercises.find((e) => e.exerciseId === id)?.restSeconds ?? rest
    const built = routineExercisesFromSession(pick, restFor)
    setBusy(true)
    try {
      if (mode === 'overwrite' && target != null) {
        const r = active.find((x) => x.id === target)!
        await saveRoutine({ ...r, exercises: built }) // 그 루틴의 과거 기록은 그대로
      } else {
        await saveRoutine({ name: name.trim(), order: Math.max(-1, ...active.map((r) => r.order)) + 1, exercises: built })
      }
      navigate('/routines')
    } finally { setBusy(false) }
  }

  // ── 미리보기 ──
  if (pick) {
    const d = new Date(pick.date)
    const orphan = isOrphan(pick, active)
    const preview = routineExercisesFromSession(pick, () => 0)
    const canSave = mode === 'new' ? !!name.trim() : target != null
    return (
      <div className="rc">
        <PageTop title={`${d.getMonth() + 1}/${d.getDate()} · ${title(pick)}`} backLabel={t('common.back')} onBack={() => setPick(null)} />
        {/* 목업 06 미리보기: 루틴 상태 · 운동 수 · 세트 · 시간 */}
        <p className="small-muted" style={{ margin: '-4px 4px 10px' }}>{[orphan ? t('fh.orphan') : null, t('fh.summary', { n: preview.length, sets: preview.reduce((x, e) => x + e.targetSets, 0) }), pick.durationSec ? t('fh.minutes', { n: Math.max(1, Math.round(pick.durationSec / 60)) }) : null].filter(Boolean).join(' · ')}</p>
        <div className="card m-rise" style={{ padding: '4px 16px' }}>{preview.map((e, i) => (
          <div key={e.exerciseId} className="between" style={{ padding: '12px 0', borderTop: i ? '1px solid var(--border)' : 0 }}>
            <b className="ell" style={{ fontSize: 14.5 }}>{exLabel(e.exerciseId)}</b>
            <span className="num-font nw" style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', flexShrink: 0 }}>{e.targetSets} × {e.targetReps} · {e.targetWeight === 0 && exercises.find((x) => x.id === e.exerciseId)?.equipment === 'bodyweight' ? equipLabel('bodyweight') : fmtWeight(e.targetWeight)}</span>
          </div>
        ))}</div>
        <p className="small-muted" style={{ margin: '4px 4px 0' }}>{t('fh.perSetHint')}</p>
        <div className="rc-foot"><button className="primary block nw m-press" onClick={() => { setSaving(true); setMode('new'); setName(orphan ? '' : activeName(pick) ?? ''); setTarget(null) }}>{t('fh.make')}</button></div>
        {saving && (
          <div className="sheet-backdrop" onClick={() => setSaving(false)}>
            <div className="sheet" role="dialog" aria-modal="true" aria-label={t('fh.saveHow')} onClick={(e) => e.stopPropagation()}>
              <div className="sheet-handle" />
              <div className="title-lg" style={{ marginBottom: 12 }}>{t('fh.saveHow')}</div>
              <div className="rc-opts" style={{ marginBottom: 14 }}>
                <button type="button" className={`rc-opt${mode === 'new' ? ' on' : ''}`} aria-pressed={mode === 'new'} onClick={() => setMode('new')}><span className="rad" /><span className="ot"><b>{t('fh.asNew')}</b><span>{t('fh.asNewSub')}</span></span></button>
                <button type="button" className={`rc-opt${mode === 'overwrite' ? ' on' : ''}`} aria-pressed={mode === 'overwrite'} onClick={() => setMode('overwrite')} disabled={!active.length}><span className="rad" /><span className="ot"><b>{t('fh.overwrite')}</b><span>{t('fh.overwriteSub')}</span></span></button>
              </div>
              {mode === 'new' ? (
                <label className="field" style={{ marginBottom: 16 }}>{t('fh.name')}
                  <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label={t('fh.name')} />
                  {orphan && <span style={{ fontWeight: 500, fontSize: 11.5 }}>{t('fh.nameUnknown')}</span>}
                </label>
              ) : (
                <div className="rc-picks" style={{ marginBottom: 16 }}>{active.map((r) => (
                  <button type="button" key={r.id} className={`rc-pick${target === r.id ? ' on' : ''}`} aria-pressed={target === r.id} onClick={() => setTarget(r.id!)}><span className={`ss-ck${target === r.id ? ' on blue' : ''}`}>{target === r.id ? '✓' : ''}</span><b>{r.name}</b></button>
                ))}</div>
              )}
              <button className="primary block" disabled={!canSave || busy} onClick={() => void save()}>{mode === 'overwrite' && target != null ? t('fh.overwriteCta', { name: active.find((x) => x.id === target)?.name ?? '' }) : t('fh.create')}</button>
              <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }} onClick={() => setSaving(false)}>{t('fh.cancel')}</button>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── 목록 ──
  const chips: [typeof filter, string][] = [['all', t('fh.all')], ['orphan', t('fh.orphan')], ...active.map((r) => [r.id!, r.name] as [number, string])]
  let n = 0 // 행이 위에서부터 차례로 떠오르게(0.06초 간격, 8번째부터는 같이)
  return (
    <div className="rc">
      <PageTop title={t('fh.title')} backLabel={t('common.back')} onBack={() => navigate('/routines')} />
      {sessions.length === 0 ? (
        <div className="rc-empty"><div aria-hidden="true" style={{ width: 44, height: 44, margin: '0 auto 12px', borderRadius: 14, background: 'var(--surface-50)', color: 'var(--slate-600)', display: 'grid', placeItems: 'center' }}><RefreshIcon size={20} /></div><h2 className="rc-title" style={{ fontSize: 19 }}>{t('fh.empty')}</h2><p className="rc-sub">{t('fh.emptySub')}</p></div>
      ) : <>
        <p className="m-rise" style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--slate-600)' }}>{t('fh.sub')}</p>
        <div className="fh-chips">{chips.map(([v, label]) => <button type="button" key={String(v)} className={`chip nw${filter === v ? ' on' : ''}`} aria-pressed={filter === v} onClick={() => setFilter(v)}>{label}</button>)}</div>
        {months.map(([key, ss]) => (
          <section key={key}>
            <div className="sec-label fh-month">{monthTitle(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1)}</div>
            {ss.map((s) => { const d = new Date(s.date), orphan = isOrphan(s, active); return (
              <button type="button" key={s.id} className="fh-row m-rise m-press" style={{ ['--d' as string]: `${60 + Math.min(n++, 8) * 60}ms` }} onClick={() => setPick(s)}>
                <span className="d"><b>{d.getDate()}</b><span>{dowLabel(d.getDay())}</span></span>
                <span className="m"><b>{title(s)}{orphan && <span className="fh-tag">{t('fh.orphan')}</span>}</b><span>{s.entries.map((e) => exLabel(e.exerciseId)).join(' · ')}</span></span>
                <span aria-hidden="true" className="rc-chev">›</span>
              </button>
            ) })}
          </section>
        ))}
        <p className="small-muted" style={{ textAlign: 'center', marginTop: 12 }}>{t('fh.dedupeHint')}</p>
      </>}
    </div>
  )
}
