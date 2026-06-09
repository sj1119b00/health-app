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
      <div className="row"><h1>기록</h1><Link to="/"><button>홈</button></Link></div>
      {sessions.length === 0 && <p className="muted">아직 기록이 없어요.</p>}
      {sessions.map((s) => (
        <div className="card" key={s.id}>
          <div className="row">
            <strong>{routineName(s.routineId)}</strong>
            <span className="muted">{new Date(s.date).toLocaleString()}</span>
          </div>
          {s.entries.map((e, i) => (
            <div className="muted" key={i}>
              {exName(e.exerciseId)}: {e.sets.map((x) =>
                x.status === 'skipped' ? '—' : `${x.reps}`).join('/')}회
              {e.targetWeight > 0 ? ` @${e.targetWeight}kg` : ''}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
