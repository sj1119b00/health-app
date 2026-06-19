import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Exercise, Session, Settings } from '../types'
import { DEFAULT_SETTINGS, EQUIPMENT_LABELS } from '../types'
import { listExercises, updateExercise, listAllSessions, getSettings } from '../repo'
import { resolveOneRm, type OneRmResult } from '../logic/oneRepMax'
import Stepper from '../components/Stepper'

// 5대 운동만 1RM을 직접 입력받는다(나머지는 기록으로 자동 추정). 카탈로그의 정확한 이름과 일치해야 한다.
const KEY_LIFTS = ['벤치프레스', '백스쿼트', '데드리프트', '오버헤드 프레스(바벨)', '바벨 로우']

// 추정 1RM이 '어떤 계산'에서 나왔는지 한 줄로 설명한다(사용자 신뢰용).
function oneRmBasis(r: OneRmResult, ex: Exercise): string {
  if (r.source === 'manual') return '직접 입력한 값'
  if (r.source === 'epley') {
    const dl = ex.name.includes('데드리프트') ? ' · 데드 +10% 보정' : ''
    return `최근 기록을 Epley 공식으로 환산${dl}${r.lowConfidence ? ' · 참고' : ''}`
  }
  return '신체정보로 대략 추정 · 참고'
}

export default function OneRmManage() {
  const navigate = useNavigate()
  const [list, setList] = useState<Exercise[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS })

  useEffect(() => {
    void (async () => {
      const [xs, ss, st] = await Promise.all([listExercises(), listAllSessions(), getSettings()])
      const byName = new Map(xs.map((e) => [e.name, e]))
      setList(KEY_LIFTS.map((n) => byName.get(n)).filter((e): e is Exercise => e != null))
      setSessions(ss)
      setSettings(st)
    })()
  }, [])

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
        대표 5대 운동만 직접 입력받아요. 몰라도 돼요 — 다른 운동은 기록으로 자동 추정해요. 알고 있으면 입력할수록 더 정확한 무게 제안을 받아요.
        추정은 최근 기록(Epley 공식)이나 신체정보로 계산하고, 직접 입력한 값이 있으면 그 값을 우선해요.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map((ex) => {
          const r = resolveOneRm(ex, sessions, settings)
          return (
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
              <div className="small-muted" style={{ marginTop: 9, fontSize: 12, fontWeight: 600 }}>
                {r
                  ? <>추정 1RM <b style={{ color: 'var(--accent)' }}>~{Math.round(r.value)}kg</b> · {oneRmBasis(r, ex)}</>
                  : '아직 추정할 기록이 없어요. 운동하면 자동으로 추정해요'}
              </div>
            </div>
          </div>
          )
        })}
      </div>
    </div>
  )
}
