import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { FREE_ROUTINE_ID, setVolume, type Session, type SessionEntry } from '../types'
import { listAllSessions, listRoutines, listExercises, deleteSession, updateSession } from '../repo'
import { monthCells, dateKey, sessionDateKey } from '../logic/calendar'
import { formatElapsed } from '../lib/duration'
import CompletedSetRow from '../components/CompletedSetRow'
import ExerciseMemo from '../components/ExerciseMemo'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'

const HISTORY_TOUR: CoachStep[] = [
  {
    title: '운동 기록 📅',
    body: '운동을 마칠 때마다 자동으로 여기에 쌓여요.',
  },
  {
    target: 'calendar',
    title: '달력',
    body: '운동한 날에는 그날 한 루틴 이름이 표시돼요. 날짜를 누르면 그날의 기록이 아래에 나와요.',
  },
  {
    target: 'month-nav',
    title: '다른 달 보기',
    body: '화살표로 지난달 기록도 볼 수 있어요.',
  },
  {
    target: 'day-detail',
    title: '상세 기록',
    body: '그날 한 운동의 무게·횟수를 세트별로 볼 수 있어요. 초록색이 완료한 세트예요.',
  },
]

const DOW = ['일', '월', '화', '수', '목', '금', '토']

export default function History() {
  const sessions = useLiveQuery(listAllSessions, [], [])
  const routines = useLiveQuery(listRoutines, [], [])
  const exercises = useLiveQuery(listExercises, [], [])

  const [params] = useSearchParams()
  // 홈에서 "그 날짜로" 들어오면(?date=YYYY-MM-DD) 그 날을 바로 선택해서 연다.
  const [selected, setSelected] = useState<string | null>(params.get('date'))
  const [ym, setYm] = useState<{ y: number; m: number } | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)

  const byDay = useMemo(() => {
    const m = new Map<string, Session[]>()
    for (const s of sessions) {
      const k = sessionDateKey(s.date)
      const arr = m.get(k)
      if (arr) arr.push(s)
      else m.set(k, [s])
    }
    for (const arr of m.values()) arr.sort((a, b) => a.date.localeCompare(b.date))
    return m
  }, [sessions])

  // 기본 선택: 가장 최근 기록한 날(없으면 오늘)
  const latestKey = useMemo(() => {
    if (sessions.length === 0) return null
    const latest = sessions.reduce((a, b) => (a.date > b.date ? a : b))
    return sessionDateKey(latest.date)
  }, [sessions])
  const effSelected = selected ?? latestKey ?? dateKey(new Date())
  const effYm = ym ?? { y: +effSelected.slice(0, 4), m: +effSelected.slice(5, 7) - 1 }

  const cells = monthCells(effYm.y, effYm.m)
  const todayKey = dateKey(new Date())
  const daySessions = byDay.get(effSelected) ?? []

  const routineName = (id: number) =>
    id === FREE_ROUTINE_ID ? '자유 운동' : routines.find((r) => r.id === id)?.name ?? '(삭제된 루틴)'
  const exName = (id: number) => exercises.find((e) => e.id === id)?.name ?? '(운동)'
  const isWeighted = (id: number) => exercises.find((e) => e.id === id)?.equipment !== 'bodyweight'

  function moveMonth(d: -1 | 1) {
    const next = new Date(effYm.y, effYm.m + d, 1)
    setYm({ y: next.getFullYear(), m: next.getMonth() })
  }

  const selDow = DOW[new Date(+effSelected.slice(0, 4), +effSelected.slice(5, 7) - 1, +effSelected.slice(8, 10)).getDay()]

  const sessionTime = (iso: string) => {
    const d = new Date(iso)
    const h = d.getHours()
    const ampm = h < 12 ? '오전' : '오후'
    const h12 = h % 12 === 0 ? 12 : h % 12
    return `${ampm} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  // 그날 세션의 총 세트·총 볼륨(건너뛴 세트 제외, 드롭세트는 합산)
  const sessionStats = (s: Session) => {
    let sets = 0
    let volume = 0
    for (const e of s.entries) {
      for (const x of e.sets) {
        if (x.status === 'skipped') continue
        sets += 1
        volume += setVolume(x)
      }
    }
    return { sets, volume }
  }

  async function removeSession(s: Session) {
    if (s.id == null) return
    if (!confirm('이 기록을 삭제할까요? 되돌릴 수 없어요.')) return
    // 자동 선택(가장 최근 날) 상태에서 삭제하면 화면이 다른 날/달로 튀므로, 보고 있던 날짜·달을 고정
    if (selected == null) setSelected(effSelected)
    if (ym == null) setYm(effYm)
    await deleteSession(s.id)
  }

  return (
    <div>
      <h1>기록</h1>

      <div className="cal-head" data-tour="month-nav">
        <button className="ghost" aria-label="이전 달" onClick={() => moveMonth(-1)}>{'◀︎'}</button>
        <span className="cal-title">{effYm.y}년 {effYm.m + 1}월</span>
        <button className="ghost" aria-label="다음 달" onClick={() => moveMonth(1)}>{'▶︎'}</button>
      </div>
      <div className="cal-dow-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginBottom: 5 }}>
        {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}
      </div>
      <div className="cal-grid" data-tour="calendar" style={{ marginBottom: 18 }}>
        {cells.map((c, i) => {
          if (!c) return <div key={`pad${i}`} />
          const ds = byDay.get(c.dateKey) ?? []
          const cls = `cal-cell${c.dateKey === effSelected ? ' on' : ''}${c.dateKey === todayKey ? ' today' : ''}`
          return (
            <button key={c.dateKey} className={cls} onClick={() => setSelected(c.dateKey)}>
              <span className="d">{c.day}</span>
              {ds.slice(0, 1).map((s, j) => <span key={j} className="cal-tag">{routineName(s.routineId)}</span>)}
              {ds.length > 1 && <span className="cal-tag">+{ds.length - 1}</span>}
            </button>
          )
        })}
      </div>

      <h2>{+effSelected.slice(5, 7)}월 {+effSelected.slice(8, 10)}일 · {selDow}요일</h2>
      {daySessions.length === 0 && (
        <div
          className="card"
          style={{ background: 'var(--bg)', border: '1px dashed var(--border)', boxShadow: 'none', padding: 26, textAlign: 'center', color: 'var(--slate-400)', fontWeight: 500, fontSize: 13 }}
        >
          이날은 운동 기록이 없어요.
        </div>
      )}
      {daySessions.map((s) => editingId === s.id ? (
        <SessionEditor key={s.id} session={s} exName={exName} isWeighted={isWeighted}
          onChange={(changes) => { if (s.id != null) void updateSession(s.id, changes) }}
          onDone={() => setEditingId(null)} />
      ) : (
        <div className="card" key={s.id} data-tour="day-detail">
          <div className="between" style={{ marginBottom: 11 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="title-lg" style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{routineName(s.routineId)}</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-tint)', borderRadius: 7, padding: '3px 8px', flexShrink: 0 }}>{s.entries.length}개 운동</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <span className="small-muted">{sessionTime(s.date)}</span>
              <button
                type="button"
                className="ghost"
                aria-label="이 기록 수정"
                onClick={() => setEditingId(s.id ?? null)}
                style={{ color: 'var(--slate-400)', fontSize: 14, lineHeight: 1, padding: '2px 6px' }}
              >✎</button>
              <button
                type="button"
                className="ghost"
                aria-label="이 기록 삭제"
                onClick={() => void removeSession(s)}
                style={{ color: 'var(--slate-400)', fontSize: 15, lineHeight: 1, padding: '2px 6px' }}
              >🗑</button>
            </span>
          </div>
          {(() => {
            const st = sessionStats(s)
            return (
              <div className="small-muted" style={{ marginBottom: 11, fontSize: 12, fontWeight: 600 }}>
                {st.sets}세트{st.volume > 0 ? ` · 총 ${st.volume.toLocaleString()}kg` : ''}
                {s.durationSec != null && <> · <span style={{ color: 'var(--accent)', fontWeight: 700 }}>⏱ {formatElapsed(s.durationSec)}</span></>}
              </div>
            )
          })()}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {s.entries.map((e, i) => (
              <div key={i}>
                <div className="between" style={{ marginBottom: 5 }}>
                  <div style={{ color: 'var(--slate-600)', fontWeight: 600, fontSize: 12, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {exName(e.exerciseId)} · 목표 {e.targetWeight > 0 ? `${e.targetWeight}kg·` : ''}{e.targetReps}회×{e.targetSets}
                  </div>
                  <Link to={`/trend/${e.exerciseId}`} style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', flexShrink: 0, marginLeft: 8 }}>추이 ›</Link>
                </div>
                <div className="rec-sets" style={{ marginTop: 0 }}>
                  {e.sets.map((x, j) => (
                    <span key={j} className={`rec-set${x.status === 'skipped' ? ' skip' : ''}`}>
                      {x.status === 'skipped'
                        ? '건너뜀'
                        : x.drops && x.drops.length > 0
                          ? x.drops.map((d) => `${d.weight}·${d.reps}`).join('→')
                          : `${x.weight > 0 ? `${x.weight}·` : ''}${x.reps}`}
                    </span>
                  ))}
                </div>
                {e.note && (
                  <div style={{ marginTop: 6, fontSize: 11.5, fontWeight: 700, color: '#b45309' }}>📝 {e.note}</div>
                )}
              </div>
            ))}
          </div>
          {s.note && (
            <p style={{ margin: '12px 0 0', padding: '9px 11px', background: 'var(--surface-50)', borderRadius: 10, fontSize: 13, fontWeight: 500, color: 'var(--slate-600)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              📝 {s.note}
            </p>
          )}
        </div>
      ))}

      {/* 기록이 없으면 마지막 단계(상세 기록)를 보여줄 수 없으니 첫 기록 후에 안내 */}
      {sessions.length > 0 && <CoachMarks tourId="history" steps={HISTORY_TOUR} />}
    </div>
  )
}

// 종료 후 기록 수정: 운동 화면과 같은 컴포넌트(CompletedSetRow·ExerciseMemo)로 세트·메모를 고친다.
// 운동 화면과 동일하게 입력 즉시 자동저장(저장 버튼 없음 → 고치고 나가도 유실 X). 일반 세트는 인라인 수정,
// 드롭·건너뜀 세트는 표시만.
function SessionEditor(props: {
  session: Session
  exName: (id: number) => string
  isWeighted: (id: number) => boolean
  onChange: (changes: { entries: SessionEntry[]; note: string }) => void
  onDone: () => void
}) {
  const { session, exName, isWeighted, onChange, onDone } = props
  const [entries, setEntries] = useState<SessionEntry[]>(() => JSON.parse(JSON.stringify(session.entries)) as SessionEntry[])
  const [note, setNote] = useState(session.note ?? '')

  // 변경 즉시 자동저장(운동화면과 동일 모델). 첫 렌더(미변경)는 건너뛴다.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    onChange({ entries, note: note.trim() })
    // onChange는 id로 updateSession하는 안정 함수. entries·note 변경 때만 저장.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, note])

  const editSet = (ei: number, si: number, weight: number, reps: number) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j !== si ? s : { ...s, weight, reps })) })))
  const setEntryNote = (ei: number, v: string) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, note: v })))

  return (
    <div className="card" style={{ border: '2px solid var(--accent)' }}>
      <div className="between" style={{ marginBottom: 12 }}>
        <span className="title-lg" style={{ fontSize: 15 }}>기록 수정 <span className="small-muted" style={{ fontWeight: 600 }}>· 자동 저장돼요</span></span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {entries.map((e, ei) => {
          const weighted = isWeighted(e.exerciseId)
          return (
            <div key={ei}>
              <div className="title-lg" style={{ fontSize: 14, marginBottom: 8 }}>{exName(e.exerciseId)}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 8 }}>
                {e.sets.map((s, si) => (
                  <CompletedSetRow key={si} index={si} set={s} weighted={weighted}
                    onEdit={(w, r) => editSet(ei, si, w, r)} />
                ))}
              </div>
              <ExerciseMemo value={e.note ?? ''} onChange={(v) => setEntryNote(ei, v)} />
            </div>
          )
        })}
        <div>
          <div className="small-muted" style={{ fontWeight: 600, marginBottom: 6 }}>오늘 전체 메모</div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="오늘 운동 전체 메모 (선택)" aria-label="기록 메모"
            style={{ width: '100%', minHeight: 56, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }} />
        </div>
      </div>
      <button className="dark block" style={{ marginTop: 14 }} onClick={onDone}>완료</button>
    </div>
  )
}
