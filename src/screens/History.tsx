import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { FREE_ROUTINE_ID, type Session } from '../types'
import { listAllSessions, listRoutines, listExercises } from '../repo'
import { monthCells, dateKey, sessionDateKey } from '../logic/calendar'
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

  const [selected, setSelected] = useState<string | null>(null)
  const [ym, setYm] = useState<{ y: number; m: number } | null>(null)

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

  function moveMonth(d: -1 | 1) {
    const next = new Date(effYm.y, effYm.m + d, 1)
    setYm({ y: next.getFullYear(), m: next.getMonth() })
  }

  return (
    <div>
      <div className="topbar">
        <h1>기록</h1>
        <Link to="/"><button className="ghost">홈</button></Link>
      </div>

      <div className="card">
        <div className="cal-head" data-tour="month-nav">
          <button className="ghost" aria-label="이전 달" onClick={() => moveMonth(-1)}>{'◀︎'}</button>
          <span className="cal-title">{effYm.y}년 {effYm.m + 1}월</span>
          <button className="ghost" aria-label="다음 달" onClick={() => moveMonth(1)}>{'▶︎'}</button>
        </div>
        <div className="cal-grid" data-tour="calendar">
          {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}
          {cells.map((c, i) => {
            if (!c) return <div key={`pad${i}`} />
            const ds = byDay.get(c.dateKey) ?? []
            const cls = `cal-cell${c.dateKey === effSelected ? ' on' : ''}${c.dateKey === todayKey ? ' today' : ''}`
            return (
              <button key={c.dateKey} className={cls} onClick={() => setSelected(c.dateKey)}>
                <span className="d">{c.day}</span>
                {ds.slice(0, 2).map((s, j) => <span key={j} className="cal-tag">{routineName(s.routineId)}</span>)}
                {ds.length > 2 && <span className="cal-tag">+{ds.length - 2}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <h2>{+effSelected.slice(5, 7)}월 {+effSelected.slice(8, 10)}일 기록</h2>
      {daySessions.length === 0 && (
        <p className="muted" style={{ marginTop: 0 }}>이날은 운동 기록이 없어요.</p>
      )}
      {daySessions.map((s) => (
        <div className="card" key={s.id} data-tour="day-detail">
          <div className="between" style={{ marginBottom: 4 }}>
            <span className="title-lg">{routineName(s.routineId)}</span>
            <span className="small-muted">
              {new Date(s.date).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}
            </span>
          </div>
          {s.entries.map((e, i) => (
            <div className="rec-entry" key={i}>
              <div className="between">
                <strong>{exName(e.exerciseId)}</strong>
                <span className="small-muted">
                  목표 {e.targetWeight > 0 ? `${e.targetWeight}kg · ` : ''}{e.targetReps}회 × {e.targetSets}세트
                </span>
              </div>
              <div className="rec-sets">
                {e.sets.map((x, j) => (
                  <span key={j} className={`rec-set${x.status === 'skipped' ? ' skip' : ''}`}>
                    {x.status === 'skipped' ? '건너뜀' : `${x.weight > 0 ? `${x.weight}kg ` : ''}${x.reps}회`}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}

      {/* 기록이 없으면 마지막 단계(상세 기록)를 보여줄 수 없으니 첫 기록 후에 안내 */}
      {sessions.length > 0 && <CoachMarks tourId="history" steps={HISTORY_TOUR} />}
    </div>
  )
}
