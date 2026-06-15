import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Exercise, Routine } from '../types'
import { getRoutine, listExercises, listAllSessions, getSettings, saveRoutine } from '../repo'
import { suggestNextTargets, type Suggestion } from '../logic/suggest'
import NumberField from '../components/NumberField'

export default function Suggest() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [routine, setRoutine] = useState<Routine | null>(null)
  const [exById, setExById] = useState<Record<number, Exercise>>({})
  const [sugg, setSugg] = useState<Suggestion[]>([])
  const [values, setValues] = useState<number[]>([])

  useEffect(() => {
    void (async () => {
      const r = await getRoutine(Number(id))
      if (!r) { navigate('/'); return }
      const [exs, sessions, settings] = await Promise.all([listExercises(), listAllSessions(), getSettings()])
      const map: Record<number, Exercise> = {}
      exs.forEach((e) => { if (e.id != null) map[e.id] = e })
      const s = suggestNextTargets(r, sessions, map, settings, Date.now())
      setRoutine(r); setExById(map); setSugg(s)
      setValues(r.exercises.map((re, i) => (s[i].basis === 'none' ? re.targetWeight : s[i].suggestedWeight)))
    })()
  }, [id, navigate])

  async function apply() {
    if (!routine) return
    await saveRoutine({
      ...routine,
      exercises: routine.exercises.map((re, i) => {
        const ex = exById[re.exerciseId]
        if (!ex || ex.equipment === 'bodyweight' || sugg[i].basis === 'none') return re
        const w = values[i]
        return w > 0 ? { ...re, targetWeight: w } : re
      }),
    })
    alert('무게를 루틴에 반영했어요.')
    navigate(`/routine/${routine.id}`)
  }

  if (!routine) return <p className="muted">불러오는 중…</p>

  return (
    <div>
      <div className="topbar">
        <h1>무게 제안</h1>
        <button className="ghost" onClick={() => navigate(`/routine/${routine.id}`)}>닫기</button>
      </div>
      <p className="small-muted" style={{ marginTop: 0 }}>
        그동안의 기록으로 다음 무게를 계산해 제안해요. 숫자는 직접 고칠 수 있고, 아래 "적용하기"를 눌러야만 루틴에 반영돼요.
      </p>

      {routine.exercises.map((re, i) => {
        const ex = exById[re.exerciseId]
        const s = sugg[i]
        const none = s.basis === 'none'
        const dir = s.raised ? { icon: '▲', color: '#16a34a' } : s.lowered ? { icon: '▼', color: '#ea580c' } : { icon: '–', color: 'var(--muted)' }
        return (
          <div className="card" key={re.exerciseId}>
            <div className="between" style={{ marginBottom: 8 }}>
              <span className="title-lg">{ex?.name ?? '(운동)'}</span>
              {s.lowConfidence && <span className="badge warn">참고</span>}
            </div>
            <div className="row" style={{ alignItems: 'center', gap: 12 }}>
              <span className="small-muted">지금 {re.targetWeight || '–'}kg</span>
              <span style={{ color: dir.color, fontWeight: 700 }}>{dir.icon}</span>
              {none ? (
                <span className="muted">제안 없음</span>
              ) : (
                <label className="field" style={{ margin: 0 }}>제안(kg)
                  <NumberField decimal value={values[i]} onChange={(n) => setValues((v) => v.map((x, k) => (k === i ? n : x)))} />
                </label>
              )}
            </div>
            <div className="small-muted" style={{ marginTop: 8 }}>💡 {s.reason}</div>
            {s.lastSets && (
              <div className="small-muted" style={{ marginTop: 4 }}>
                지난번 {s.lastTargetWeight ? `${s.lastTargetWeight}kg ` : ''}
                {s.lastSets.map((x) => (x.status === 'skipped' ? '—' : x.reps)).join('/')}회
              </div>
            )}
          </div>
        )
      })}

      <div className="spacer" />
      <button className="primary block" onClick={() => void apply()}>내 루틴에 적용하기</button>
      <div className="spacer" />
      <button className="ghost block" onClick={() => navigate(`/routine/${routine.id}`)}>그냥 닫기</button>
    </div>
  )
}
