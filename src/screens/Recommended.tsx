import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { RECOMMENDED_ROUTINES, type RecommendedRoutine } from '../data/recommendedRoutines'
import { importRoutines } from '../repo'

export default function Recommended() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function add(rec: RecommendedRoutine) {
    if (busy) return
    setBusy(true)
    try {
      const [id] = await importRoutines([rec.routine])
      alert(`"${rec.routine.name}" 루틴을 추가했어요.\n이어지는 화면에서 각 운동의 무게를 내 수준에 맞게 입력해 주세요.`)
      navigate(`/routine/${id}`)
    } catch (err) {
      alert('추가 실패: ' + (err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="topbar">
        <h1>추천 루틴</h1>
        <Link to="/"><button className="ghost">홈</button></Link>
      </div>

      <p className="muted" style={{ marginTop: 0 }}>
        전설적인 보디빌더 10명의 대표 루틴이에요. 추가하면 내 루틴 목록에 들어가고,
        무게는 추가한 뒤 내 수준에 맞게 직접 입력해요.
      </p>

      {RECOMMENDED_ROUTINES.map((rec) => (
        <div className="card" key={rec.routine.name}>
          <div className="title-lg">{rec.bodybuilder}</div>
          <div className="small-muted">{rec.tagline}</div>
          <details style={{ marginTop: 10 }}>
            <summary className="small-muted" style={{ cursor: 'pointer', padding: '14px 0' }}>
              {rec.routine.name} · 운동 {rec.routine.exercises.length}개 보기
            </summary>
            <div style={{ marginTop: 8 }}>
              {rec.routine.exercises.map((e) => (
                <div className="between" key={e.name} style={{ padding: '6px 0', borderTop: '1px solid var(--border)' }}>
                  <span>{e.name}</span>
                  <span className="small-muted">{e.reps}회 × {e.sets}세트</span>
                </div>
              ))}
            </div>
          </details>
          <div className="spacer" />
          <button className="primary block" disabled={busy} onClick={() => void add(rec)}>
            + 내 루틴에 추가
          </button>
        </div>
      ))}
    </div>
  )
}
