import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listBodyMetrics, addBodyMetric, deleteBodyMetric, getSettings, saveSettings } from '../repo'
import NumberField from '../components/NumberField'

// 체성분 추이: 생각날 때 수동으로 적어두면 저장 시점마다 한 줄씩 쌓여 변화를 본다(매일 강요 X).
export default function BodyLog() {
  const navigate = useNavigate()
  const metrics = useLiveQuery(listBodyMetrics, [], [])
  const [weight, setWeight] = useState(0)
  const [smm, setSmm] = useState(0)
  const [fat, setFat] = useState(0)

  async function record() {
    if (weight <= 0 && smm <= 0 && fat <= 0) { alert('몸무게·골격근량·체지방 중 하나는 입력해 주세요'); return }
    await addBodyMetric({
      date: new Date().toISOString(),
      ...(weight > 0 ? { weightKg: weight } : {}),
      ...(smm > 0 ? { skeletalMuscleKg: smm } : {}),
      ...(fat > 0 ? { bodyFatPct: fat } : {}),
    })
    // 최신 몸무게·골격근량을 신체정보(추정용)에도 반영 → 자동 무게 추천이 최신 상태를 쓴다.
    if (weight > 0 || smm > 0) {
      const s = await getSettings()
      await saveSettings({ ...s, ...(weight > 0 ? { bodyWeightKg: weight } : {}), ...(smm > 0 ? { skeletalMuscleKg: smm } : {}) })
    }
    setWeight(0); setSmm(0); setFat(0)
  }

  async function remove(id?: number) {
    if (id == null) return
    if (!confirm('이 기록을 삭제할까요?')) return
    await deleteBodyMetric(id)
  }

  const fmtDate = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}` }
  const round1 = (n: number) => Math.round(n * 10) / 10

  return (
    <div>
      <div className="topbar">
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/settings/personal')}>‹</button>
        <h1 className="title-lg">체성분 기록</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 16px', lineHeight: 1.6 }}>
        생각날 때 적어두면 돼요. 매일 안 해도 괜찮아요 — 적은 만큼 변화가 쌓여요.
      </p>

      <div className="card">
        <div className="row">
          <label className="field">몸무게(kg)
            <NumberField decimal value={weight} onChange={setWeight} ariaLabel="몸무게" />
          </label>
          <label className="field">골격근량(kg)
            <NumberField decimal value={smm} onChange={setSmm} ariaLabel="골격근량" />
          </label>
        </div>
        <div className="spacer" />
        <label className="field">체지방(%)
          <NumberField decimal value={fat} onChange={setFat} ariaLabel="체지방" />
        </label>
        <div className="spacer" />
        <button className="dark block" onClick={() => void record()}>기록</button>
      </div>

      <h2 style={{ marginTop: 22 }}>추이 <span className="faint">({metrics.length})</span></h2>
      {metrics.length === 0 ? (
        <div className="card" style={{ border: '1px dashed var(--border)', background: 'var(--bg)', boxShadow: 'none', textAlign: 'center', padding: 22, color: 'var(--slate-400)', fontSize: 13, fontWeight: 500 }}>
          아직 기록이 없어요. 위에서 첫 기록을 남겨보세요.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {metrics.map((m, i) => {
            const prev = metrics[i + 1] // 목록은 최신순 → 다음 항목이 더 과거
            const dw = m.weightKg != null && prev?.weightKg != null ? round1(m.weightKg - prev.weightKg) : null
            return (
              <div className="card between" key={m.id} style={{ marginBottom: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--slate-700)' }}>{fmtDate(m.date)}</div>
                  <div className="small-muted" style={{ marginTop: 3 }}>
                    {m.weightKg != null && <span>몸무게 {m.weightKg}kg{dw != null && dw !== 0 ? ` (${dw > 0 ? '+' : ''}${dw})` : ''} </span>}
                    {m.skeletalMuscleKg != null && <span>· 골격근 {m.skeletalMuscleKg}kg </span>}
                    {m.bodyFatPct != null && <span>· 체지방 {m.bodyFatPct}%</span>}
                  </div>
                </div>
                <button className="ghost" aria-label="기록 삭제" onClick={() => void remove(m.id)} style={{ color: 'var(--slate-400)', fontSize: 15 }}>🗑</button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
