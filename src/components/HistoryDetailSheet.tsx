import { type CSSProperties } from 'react'
import type { Session, SessionEntry, Exercise, Routine, SetRecord } from '../types'
import { sessionDateKey } from '../logic/calendar'
import { sessionTitle, sessionSummary, monthDayLabel, dowKr, topWeightOf } from '../logic/historyView'
import { formatElapsed } from '../lib/duration'
import SessionEditor from './SessionEditor'

// 날짜별 탭의 "상세 보기" 바텀시트. 디자인 `기록 화면 달력형.dc.html`의 detail sheet 블록을 옮김.
// 보기 모드: 세트별 무게·횟수(★최고/건너뜀/드롭)·메모. 시트 안에서 수정(SessionEditor)·삭제 가능.

type Chip = { kind: 'best' | 'normal' | 'skip'; setNo: string; w: string; r: string }

function chipsFor(sets: SetRecord[]): Chip[] {
  const tw = topWeightOf(sets)
  let bestMarked = false
  return sets.map((x, i) => {
    if (x.status === 'skipped') return { kind: 'skip', setNo: `SET ${i + 1}`, w: '', r: '건너뜀' }
    const isBest = !bestMarked && x.weight > 0 && x.weight === tw
    if (isBest) bestMarked = true
    const isDrop = !!(x.drops && x.drops.length > 1)
    if (isDrop) {
      // 드롭세트: 단계별 무게·횟수 체인을 모두 보여준다 (100·2→80·2)
      const chain = x.drops!.map((d) => `${d.weight > 0 ? d.weight : '맨몸'}·${d.reps}`).join('→')
      return { kind: isBest ? 'best' : 'normal', setNo: isBest ? '★ 최고' : '드롭', w: chain, r: '' }
    }
    const w = x.weight > 0 ? `${x.weight}kg` : '맨몸'
    return { kind: isBest ? 'best' : 'normal', setNo: isBest ? '★ 최고' : `SET ${i + 1}`, w, r: `${x.reps}회` }
  })
}

function ChipBox({ chip }: { chip: Chip }) {
  const best = chip.kind === 'best'
  const skip = chip.kind === 'skip'
  return (
    <div style={{
      borderRadius: 10, padding: '6px 7px',
      background: skip ? '#fff' : best ? 'var(--accent)' : '#F8FAFC',
      border: `1px ${skip ? 'dashed' : 'solid'} ${skip ? '#E2E8F0' : best ? 'var(--accent)' : '#EEF1F6'}`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      minWidth: 50, minHeight: 48,
    }}>
      <span style={{ fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: 7.5, letterSpacing: '.04em', color: skip ? '#CBD5E1' : best ? 'rgba(255,255,255,.85)' : '#A6AEBC' }}>{chip.setNo}</span>
      {chip.w && <span style={{ fontWeight: 800, fontSize: 12.5, color: best ? '#fff' : 'var(--ink)', marginTop: 3, lineHeight: 1 }}>{chip.w}</span>}
      <span style={{ fontWeight: 600, fontSize: 9.5, color: skip ? '#CBD5E1' : best ? 'rgba(255,255,255,.92)' : '#64748B', marginTop: 2 }}>{chip.r}</span>
    </div>
  )
}

function StatBox({ value, label, accent, wide }: { value: string; label: string; accent?: boolean; wide?: boolean }) {
  return (
    <div style={{ flex: wide ? 1.3 : 1, background: accent ? 'var(--accent-tint)' : '#F8FAFC', borderRadius: 13, padding: '11px 5px', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 16, color: accent ? 'var(--accent)' : 'var(--ink)', lineHeight: 1 }}>{value}</div>
      <div style={{ fontWeight: 600, fontSize: 9.5, color: '#94A3B8', marginTop: 4 }}>{label}</div>
    </div>
  )
}

export default function HistoryDetailSheet(props: {
  session: Session
  exercises: Exercise[]
  routines: Routine[]
  editing: boolean
  onEnterEdit: () => void
  onExitEdit: () => void
  onSaveEdit: (changes: { entries: SessionEntry[]; note: string }) => void
  onDelete: () => void
  onClose: () => void
}) {
  const { session, exercises, routines, editing, onEnterEdit, onExitEdit, onSaveEdit, onDelete, onClose } = props
  const dk = sessionDateKey(session.date)
  const title = sessionTitle(session, routines, exercises)
  const summary = sessionSummary(session)
  const time = session.durationSec != null ? formatElapsed(session.durationSec) : '-'
  const exName = (id: number) => exercises.find((e) => e.id === id)?.name ?? '운동'
  const isWeighted = (id: number) => exercises.find((e) => e.id === id)?.equipment !== 'bodyweight'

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
            <div style={{ fontWeight: 700, fontSize: 11, color: 'var(--accent)' }}>{monthDayLabel(dk)} · {dowKr(dk)}요일</div>
            <div style={{ fontWeight: 800, fontSize: 24, color: 'var(--ink)', letterSpacing: '-.02em', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flex: '0 0 auto' }}>
            {!editing && (
              <>
                <button type="button" aria-label="이 기록 수정" onClick={onEnterEdit} style={circleBtn}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                </button>
                <button type="button" aria-label="이 기록 삭제" onClick={onDelete} style={{ ...circleBtn, fontSize: 15 }}>🗑</button>
              </>
            )}
            <button type="button" aria-label="닫기" onClick={onClose} style={circleBtn}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>

        <div className="noscrollbar" style={{ overflow: 'auto', padding: '13px 18px calc(24px + env(safe-area-inset-bottom))', flex: 1 }}>
          {editing ? (
            <SessionEditor session={session} exName={exName} isWeighted={isWeighted} onChange={onSaveEdit} onDone={onExitEdit} />
          ) : (
            <>
              <div style={{ display: 'flex', gap: 7, marginBottom: 13 }}>
                <StatBox value={time} label="시간" />
                <StatBox value={String(summary.sets)} label="세트" />
                <StatBox value={`${Math.round(summary.volume).toLocaleString()}kg`} label="총무게" accent wide />
              </div>

              {session.note && (
                <div style={{ display: 'flex', gap: 8, marginBottom: 13, padding: '11px 13px', background: '#FFFCF2', border: '1px solid #FBF0D2', borderRadius: 14 }}>
                  <span style={{ fontSize: 13, flex: '0 0 auto' }}>✏️</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 9.5, color: '#B68A1E', marginBottom: 2 }}>오늘의 메모</div>
                    <span style={{ fontWeight: 500, fontSize: 12, color: '#5C4A1E', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{session.note}</span>
                  </div>
                </div>
              )}

              {session.entries.map((e, i) => {
                const done = e.sets.filter((x) => x.status !== 'skipped').length
                return (
                  <div key={i} style={{ padding: '13px 0', borderBottom: '1px solid #F2F5F9' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                      <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--ink)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{exName(e.exerciseId)}</span>
                      <span style={{ fontWeight: 600, fontSize: 10.5, color: '#94A3B8', whiteSpace: 'nowrap', flex: '0 0 auto' }}>{done}/{e.sets.length} 세트</span>
                    </div>
                    <div style={{ fontWeight: 500, fontSize: 10.5, color: '#94A3B8', marginTop: 2 }}>
                      목표 {e.targetWeight > 0 ? `${e.targetWeight}kg · ` : ''}{e.targetReps}회 × {e.targetSets}
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 10 }}>
                      {chipsFor(e.sets).map((c, j) => <ChipBox key={j} chip={c} />)}
                    </div>
                    {e.note && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 10, background: 'var(--accent-tint)', borderRadius: 11, padding: '9px 11px' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: '0 0 auto', marginTop: 1 }}><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                        <span style={{ fontWeight: 500, fontSize: 12, color: '#475569', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{e.note}</span>
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
