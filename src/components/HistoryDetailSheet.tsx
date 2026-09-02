import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Session, SessionEntry, Exercise, Routine, SetRecord } from '../types'
import { sessionDateKey } from '../logic/calendar'
import { sessionTitle, sessionSummary, monthDayLabel, dowKr, topWeightOf } from '../logic/historyView'
import { formatElapsed } from '../lib/duration'
import CompletedSetRow from './CompletedSetRow'
import ExerciseMemo from './ExerciseMemo'
import { t, tn } from '../i18n'
import { kgToDisplay, unitLabel } from '../lib/weight'
import { exName } from '../data/exerciseNamesEn'

// 날짜별 탭의 "상세 보기" 바텀시트.
// 보기 + 그 자리에서 수정: 세트 칩을 탭하면 그 세트만 인라인 편집(자동저장), 메모도 탭하면 편집.
// 헤더엔 닫기(✕)만, 삭제는 시트 맨 아래 빨간 버튼.

type Chip = { kind: 'best' | 'normal' | 'skip'; setNo: string; w: string; r: string; editable: boolean; si: number }

function chipsFor(sets: SetRecord[]): Chip[] {
  const tw = topWeightOf(sets)
  let bestMarked = false
  return sets.map((x, i) => {
    if (x.status === 'skipped') return { kind: 'skip', setNo: `SET ${i + 1}`, w: '', r: t('set.skipped'), editable: false, si: i }
    const isBest = !bestMarked && x.weight > 0 && x.weight === tw
    if (isBest) bestMarked = true
    const isDrop = !!(x.drops && x.drops.length > 1)
    if (isDrop) {
      const chain = x.drops!.map((d) => `${d.weight > 0 ? kgToDisplay(d.weight) : t('common.bodyweight')}·${d.reps}`).join('→')
      return { kind: isBest ? 'best' : 'normal', setNo: isBest ? t('history.detail.bestBadge') : t('set.dropBadge'), w: chain, r: '', editable: false, si: i }
    }
    const w = x.weight > 0 ? `${kgToDisplay(x.weight)}${unitLabel()}` : t('common.bodyweight')
    return { kind: isBest ? 'best' : 'normal', setNo: isBest ? t('history.detail.bestBadge') : `SET ${i + 1}`, w, r: tn('unit.repsN', x.reps), editable: true, si: i }
  })
}

function ChipBox({ chip, active, onTap }: { chip: Chip; active: boolean; onTap?: () => void }) {
  const best = chip.kind === 'best'
  const skip = chip.kind === 'skip'
  const style: CSSProperties = {
    borderRadius: 10, padding: '6px 7px',
    background: skip ? '#fff' : best ? 'var(--accent)' : '#F8FAFC',
    border: `1px ${skip ? 'dashed' : 'solid'} ${active ? 'var(--accent)' : skip ? '#E2E8F0' : best ? 'var(--accent)' : '#EEF1F6'}`,
    boxShadow: active ? '0 0 0 2px var(--accent-tint-border)' : 'none',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    minWidth: 50, minHeight: 48,
  }
  const inner = (
    <>
      <span style={{ fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 7.5, letterSpacing: '.04em', color: skip ? 'var(--faint)' : best ? 'rgba(255,255,255,.85)' : 'var(--slate-400)' }}>{chip.setNo}</span>
      {chip.w && <span style={{ fontWeight: 800, fontSize: 12.5, color: best ? '#fff' : 'var(--ink)', marginTop: 3, lineHeight: 1 }}>{chip.w}</span>}
      {chip.r && <span style={{ fontWeight: 600, fontSize: 9.5, color: skip ? 'var(--faint)' : best ? 'rgba(255,255,255,.92)' : 'var(--muted)', marginTop: 2 }}>{chip.r}</span>}
    </>
  )
  if (chip.editable && onTap) {
    return <button type="button" onClick={onTap} aria-label={t('history.detail.editSetAria', { n: chip.si + 1 })} style={{ ...style, cursor: 'pointer' }}>{inner}</button>
  }
  return <div style={style}>{inner}</div>
}

function StatBox({ value, label, accent, wide }: { value: string; label: string; accent?: boolean; wide?: boolean }) {
  return (
    <div style={{ flex: wide ? 1.3 : 1, background: accent ? 'var(--accent-tint)' : '#F8FAFC', borderRadius: 13, padding: '11px 5px', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 16, color: accent ? 'var(--accent)' : 'var(--ink)', lineHeight: 1 }}>{value}</div>
      <div style={{ fontWeight: 600, fontSize: 9.5, color: 'var(--slate-400)', marginTop: 4 }}>{label}</div>
    </div>
  )
}

// 오늘의 메모(세션 전체): 탭하면 그 자리에서 편집(자동저장). 디자인의 크림 박스 유지.
function DayMemo({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  if (open) {
    return (
      <textarea autoFocus value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => { if (!value.trim()) setOpen(false) }}
        placeholder={t('history.detail.dayMemoPlaceholder')} aria-label={t('history.detail.dayMemoAria')}
        style={{ width: '100%', minHeight: 52, fontSize: 12.5, padding: '11px 13px', borderRadius: 14, marginBottom: 13,
          border: '1px solid #FBF0D2', background: '#FFFCF2', color: '#5C4A1E', fontFamily: 'inherit', boxSizing: 'border-box', lineHeight: 1.5 }} />
    )
  }
  if (value.trim()) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={t('history.detail.dayMemoEditAria')}
        style={{ display: 'flex', gap: 8, width: '100%', textAlign: 'left', marginBottom: 13, padding: '11px 13px', background: '#FFFCF2', border: '1px solid #FBF0D2', borderRadius: 14, boxShadow: 'none', cursor: 'pointer' }}>
        <span style={{ fontSize: 13, flex: '0 0 auto' }}>✏️</span>
        <span>
          <span style={{ display: 'block', fontWeight: 700, fontSize: 9.5, color: '#B68A1E', marginBottom: 2 }}>{t('history.detail.dayMemoTitle')}</span>
          <span style={{ fontWeight: 500, fontSize: 12, color: '#5C4A1E', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{value}</span>
        </span>
      </button>
    )
  }
  return (
    <button type="button" onClick={() => setOpen(true)} aria-label={t('history.detail.dayMemoAddAria')}
      style={{ display: 'block', textAlign: 'left', background: 'transparent', border: 'none', color: '#B68A1E', fontSize: 12.5, fontWeight: 700, padding: 2, marginBottom: 12, boxShadow: 'none', minHeight: 0, cursor: 'pointer' }}>{t('history.detail.dayMemoAddBtn')}</button>
  )
}

export default function HistoryDetailSheet(props: {
  session: Session
  exercises: Exercise[]
  routines: Routine[]
  onUpdate: (changes: { entries: SessionEntry[]; note: string }) => void
  onDelete: () => void
  onClose: () => void
}) {
  const { session, exercises, routines, onUpdate, onDelete, onClose } = props
  const [entries, setEntries] = useState<SessionEntry[]>(() => JSON.parse(JSON.stringify(session.entries)) as SessionEntry[])
  const [note, setNote] = useState(session.note ?? '')
  const [editKey, setEditKey] = useState<string | null>(null) // `${ei}:${si}`

  // 변경 즉시 자동저장(운동화면과 동일 모델). 첫 렌더(미변경)는 건너뛴다.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    onUpdate({ entries, note: note.trim() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, note])

  const dk = sessionDateKey(session.date)
  const title = sessionTitle({ ...session, entries }, routines, exercises)
  const summary = sessionSummary({ ...session, entries })
  const time = session.durationSec != null ? formatElapsed(session.durationSec) : '-'
  const exerciseNameOf = (id: number) => exercises.find((e) => e.id === id)?.name ?? t('history.exercise.fallback')
  const isWeighted = (id: number) => exercises.find((e) => e.id === id)?.equipment !== 'bodyweight'

  const editSet = (ei: number, si: number, weight: number, reps: number) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j !== si ? s : { ...s, weight, reps })) })))
  const setEntryNote = (ei: number, v: string) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, note: v })))

  const circleBtn: CSSProperties = {
    width: 32, height: 32, borderRadius: '50%', background: '#F1F5F9',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
    border: 'none', padding: 0, boxShadow: 'none', cursor: 'pointer',
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" style={{ padding: 0, gap: 0 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ padding: '11px 0 2px', display: 'flex', justifyContent: 'center', flex: '0 0 auto' }}>
          <div className="sheet-handle" style={{ margin: 0 }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, padding: '10px 18px 0', flex: '0 0 auto' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 11, color: 'var(--accent)' }}>{monthDayLabel(dk)} · {t('history.dowSuffix', { dow: dowKr(dk) })}</div>
            <div style={{ fontWeight: 800, fontSize: 24, color: 'var(--ink)', letterSpacing: '-.02em', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
          </div>
          <button type="button" aria-label={t('common.close')} onClick={onClose} style={circleBtn}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div className="noscrollbar" style={{ overflow: 'auto', padding: '13px 18px calc(20px + env(safe-area-inset-bottom))', flex: 1 }}>
          <div style={{ display: 'flex', gap: 7, marginBottom: 13 }}>
            <StatBox value={time} label={t('history.stat.time')} />
            <StatBox value={String(summary.sets)} label={t('history.stat.sets')} />
            <StatBox value={`${Math.round(kgToDisplay(summary.volume)).toLocaleString()}${unitLabel()}`} label={t('history.stat.volume')} accent wide />
          </div>

          <DayMemo value={note} onChange={setNote} />

          {entries.map((e, ei) => {
            const done = e.sets.filter((x) => x.status !== 'skipped').length
            const weighted = isWeighted(e.exerciseId)
            return (
              <div key={ei} style={{ padding: '13px 0', borderBottom: '1px solid #F2F5F9' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--ink)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{exName(exerciseNameOf(e.exerciseId))}</span>
                  <span style={{ fontWeight: 600, fontSize: 10.5, color: 'var(--slate-400)', whiteSpace: 'nowrap', flex: '0 0 auto' }}>{t('history.detail.setsFraction', { done, total: e.sets.length })}</span>
                </div>
                <div style={{ fontWeight: 500, fontSize: 10.5, color: 'var(--slate-400)', marginTop: 2 }}>
                  {e.targetWeight > 0
                    ? tn('history.detail.targetWithWeight', e.targetReps, { weight: kgToDisplay(e.targetWeight), unit: unitLabel(), sets: e.targetSets })
                    : tn('history.detail.targetNoWeight', e.targetReps, { sets: e.targetSets })}
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 10 }}>
                  {chipsFor(e.sets).map((c) => {
                    const key = `${ei}:${c.si}`
                    return <ChipBox key={c.si} chip={c} active={editKey === key} onTap={c.editable ? () => setEditKey(editKey === key ? null : key) : undefined} />
                  })}
                </div>
                {editKey?.startsWith(`${ei}:`) && (() => {
                  const si = Number(editKey.split(':')[1])
                  const s = e.sets[si]
                  if (!s) return null
                  return (
                    <div style={{ marginTop: 10, border: '1px solid var(--accent-tint-border)', background: 'var(--accent-tint)', borderRadius: 12, padding: '6px 12px 10px' }}>
                      <div style={{ fontWeight: 700, fontSize: 10.5, color: 'var(--accent)', margin: '4px 0 2px' }}>{t('history.detail.editingSetN', { n: si + 1 })}</div>
                      <CompletedSetRow index={si} set={s} weighted={weighted} onEdit={(w, r) => editSet(ei, si, w, r)} />
                      <button type="button" onClick={() => setEditKey(null)} style={{ marginTop: 6, background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 9, padding: '7px 16px', fontWeight: 700, fontSize: 12.5, boxShadow: 'none', cursor: 'pointer' }}>{t('history.detail.editSetDone')}</button>
                    </div>
                  )
                })()}
                <div style={{ marginTop: 10 }}>
                  <ExerciseMemo value={e.note ?? ''} onChange={(v) => setEntryNote(ei, v)} />
                </div>
              </div>
            )
          })}

          <button type="button" aria-label={t('history.detail.deleteAria')} onClick={onDelete}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, width: '100%', marginTop: 16,
              background: '#FEF2F2', border: '1px solid #FECACA', color: 'var(--danger)', borderRadius: 14, padding: 13, fontWeight: 800, fontSize: 14, boxShadow: 'none', cursor: 'pointer' }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" /></svg>
            {t('history.detail.deleteAria')}
          </button>
        </div>
      </div>
    </div>
  )
}
