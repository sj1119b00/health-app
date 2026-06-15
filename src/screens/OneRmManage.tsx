import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Exercise } from '../types'
import { EQUIPMENT_LABELS } from '../types'
import { listExercises } from '../repo'
import { db } from '../db'
import NumberField from '../components/NumberField'

export default function OneRmManage() {
  const navigate = useNavigate()
  const [list, setList] = useState<Exercise[]>([])

  useEffect(() => { void listExercises().then((xs) => setList(xs.filter((e) => e.equipment !== 'bodyweight'))) }, [])

  async function setOneRm(ex: Exercise, value: number) {
    const manualOneRm = value > 0 ? value : undefined
    await db.exercises.update(ex.id!, { manualOneRm })
    setList((l) => l.map((e) => (e.id === ex.id ? { ...e, manualOneRm } : e)))
  }

  return (
    <div>
      <div className="topbar">
        <h1>1RM 관리</h1>
        <button className="ghost" onClick={() => navigate('/settings')}>설정</button>
      </div>
      <p className="small-muted" style={{ marginTop: 0 }}>
        1RM은 한 번에 들 수 있는 최대 무게예요. 몰라도 돼요 — 기록으로 자동 추정하니, 아는 운동만 적어두면 더 정확해져요. 맨몸 운동은 제외돼요.
      </p>
      {list.map((ex) => (
        <div className="card" key={ex.id}>
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="title-lg">{ex.name}</span>
            <span className="small-muted">{ex.muscle} · {EQUIPMENT_LABELS[ex.equipment]}</span>
          </div>
          <label className="field">내 1RM(kg) · 비우면 자동 추정
            <NumberField decimal value={ex.manualOneRm ?? 0} onChange={(n) => void setOneRm(ex, n)} />
          </label>
        </div>
      ))}
    </div>
  )
}
