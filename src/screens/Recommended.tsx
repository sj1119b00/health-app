import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RECOMMENDED_ROUTINES, type RecommendedRoutine } from '../data/recommendedRoutines'
import { importRoutines } from '../repo'
import { appAlert } from '../lib/dialog'

export default function Recommended() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function add(rec: RecommendedRoutine) {
    if (busy) return
    setBusy(true)
    try {
      const [id] = await importRoutines([rec.routine])
      await appAlert(`"${rec.routine.name}" 루틴을 추가했어요`, { message: '이어지는 화면에서 각 운동의 무게를 내 수준에 맞게 입력해 주세요.' })
      navigate(`/routine/${id}`)
    } catch (err) {
      await appAlert('추가 실패', { message: (err as Error).message })
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="topbar">
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate(-1)}>‹</button>
        <h1 style={{ margin: 0 }}>추천 루틴</h1>
      </div>

      <p className="muted" style={{ margin: '0 0 18px', fontSize: 13, lineHeight: 1.6 }}>
        유명 보디빌더들의 대표 루틴이에요. 무게는 추가한 뒤 내 수준에 맞게 직접 입력해요.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {RECOMMENDED_ROUTINES.map((rec) => (
          <div className="card" key={rec.routine.name} style={{ padding: '16px 18px' }}>
            <div style={{ font: '800 17px Pretendard', color: 'var(--ink)' }}>{rec.bodybuilder}</div>
            <div style={{ font: '500 12px Pretendard', color: 'var(--muted)', margin: '2px 0 9px' }}>{rec.tagline}</div>
            {(() => {
              const exs = rec.routine.exercises
              const muscles = [...new Set(exs.map((e) => e.muscle))].join('·')
              const totalSets = exs.reduce((a, e) => a + e.sets, 0)
              const avgReps = Math.round(exs.reduce((a, e) => a + e.reps, 0) / exs.length)
              const emphasis = avgReps <= 6 ? '근력 중심' : avgReps <= 12 ? '근비대 중심' : '근지구력 중심'
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 11 }}>
                  <span className="badge" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}>{muscles}</span>
                  <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>{emphasis}</span>
                  <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>{exs.length}개 · {totalSets}세트</span>
                </div>
              )
            })()}
            {/* 의도적 편차: 에디토리얼 레퍼런스는 '운동 목록 보기 ▾' 디스클로저로 접지만,
                여기선 운동 목록을 항상 펼쳐 표시한다. 추가 탭 없이 루틴 구성을 바로 보여주는
                편이 더 유용하고(앱이 먼저 보여주는 UX) 실제 데이터에 정직하다. */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 13 }}>
              {rec.routine.exercises.map((e) => (
                <div className="between" key={e.name}>
                  <span style={{ font: '600 13px Pretendard', color: 'var(--slate-600)' }}>{e.name}</span>
                  <span style={{ font: '600 11px Pretendard', color: 'var(--slate-400)' }}>{e.reps}회 × {e.sets}세트</span>
                </div>
              ))}
            </div>
            <button
              className="tint block"
              disabled={busy}
              onClick={() => void add(rec)}
              style={{ borderRadius: 11 }}
            >
              ＋ 내 루틴에 추가
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
