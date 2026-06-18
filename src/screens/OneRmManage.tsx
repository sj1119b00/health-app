import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Exercise } from '../types'
import { EQUIPMENT_LABELS } from '../types'
import { listExercises, updateExercise } from '../repo'
import Stepper from '../components/Stepper'

export default function OneRmManage() {
  const navigate = useNavigate()
  const [list, setList] = useState<Exercise[]>([])

  useEffect(() => { void listExercises().then((xs) => setList(xs.filter((e) => e.equipment !== 'bodyweight'))) }, [])

  async function setOneRm(ex: Exercise, value: number) {
    const manualOneRm = value > 0 ? value : undefined
    await updateExercise(ex.id!, { manualOneRm })
    setList((l) => l.map((e) => (e.id === ex.id ? { ...e, manualOneRm } : e)))
  }

  return (
    <div>
      <div className="row" style={{ gap: 11, marginBottom: 8 }}>
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/settings')}>‹</button>
        <h1 style={{ margin: 0, fontSize: 22 }}>1RM 관리</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 18px', lineHeight: 1.6 }}>
        몰라도 돼요 — 기록으로 자동 추정해요. 직접 알면 입력하면 더 정확한 제안을 받아요. 맨몸 운동은 제외돼요.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map((ex) => (
          <div className="card" key={ex.id} style={{ marginBottom: 0, padding: '15px 16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ marginBottom: 11 }}>
                <div className="title-lg">{ex.name}</div>
                <div className="small-muted">{EQUIPMENT_LABELS[ex.equipment]} · {ex.muscle}</div>
              </div>
              <div className="field">
                <Stepper
                  decimal
                  step={2.5}
                  min={0}
                  unit="kg"
                  className="wide"
                  placeholder="미입력"
                  value={ex.manualOneRm ?? 0}
                  onChange={(n) => void setOneRm(ex, n)}
                  ariaLabel={`${ex.name} 1RM`}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
