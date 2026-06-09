import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Exercise, Routine } from '../types'

export default function History() {
  const sessions = useLiveQuery(() => db.sessions.reverse().sortBy('date'), [], [])
  const routines = useLiveQuery(() => db.routines.toArray(), [], []) as Routine[]
  const exercises = useLiveQuery(() => db.exercises.toArray(), [], []) as Exercise[]

  const routineName = (id: number) => routines.find((r) => r.id === id)?.name ?? '(루틴)'
  const exName = (id: number) => exercises.find((e) => e.id === id)?.name ?? '(운동)'

  return (
    <div>
      <div className="topbar">
        <h1>기록</h1>
        <Link to="/"><button className="ghost">홈</button></Link>
      </div>

      {sessions.length === 0 && (
        <div className="card"><p className="muted" style={{ margin: 0 }}>아직 기록이 없어요.</p></div>
      )}

      {sessions.map((s) => (
        <div className="card" key={s.id}>
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="title-lg">{routineName(s.routineId)}</span>
            <span className="small-muted">{new Date(s.date).toLocaleDateString()}</span>
          </div>
          {s.entries.map((e, i) => (
            <div className="small-muted" key={i} style={{ lineHeight: 1.7 }}>
              <strong style={{ color: 'var(--text)' }}>{exName(e.exerciseId)}</strong>{' '}
              {e.targetWeight > 0 ? `${e.targetWeight}kg · ` : ''}
              {e.sets.map((x) => (x.status === 'skipped' ? '—' : x.reps)).join('/')}회
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
