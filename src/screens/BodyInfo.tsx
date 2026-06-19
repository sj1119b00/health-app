import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, Sex, Muscle } from '../types'
import { DEFAULT_SETTINGS, incrementForMuscle } from '../types'
import { getSettings, saveSettings } from '../repo'
import { estimateOneRmFromBody } from '../logic/bodyEstimate'
import { prescribe } from '../logic/prescription'
import NumberField from '../components/NumberField'

// 미리보기에 쓸 대표 운동(부위)
const PREVIEW_LIFTS: { name: string; muscle: Muscle }[] = [
  { name: '벤치프레스', muscle: '가슴' },
  { name: '스쿼트', muscle: '하체' },
]

// 신체정보(선택): 시작 무게 추정용. 설정 → 메뉴 행에서 들어온다.
export default function BodyInfo() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })

  useEffect(() => { void getSettings().then(setS) }, [])

  // 입력값으로 실제 엔진(estimateOneRmFromBody → 목표별 처방)을 돌려 시작 무게를 미리 보여준다.
  // "시작 무게를 잡아준다"는 안내가 실제 동작과 일치하도록.
  const preview = useMemo(() => {
    if (!s.bodyWeightKg || s.bodyWeightKg <= 0) return []
    return PREVIEW_LIFTS.flatMap((lift) => {
      const est = estimateOneRmFromBody(lift.muscle, s)
      if (!est) return []
      const p = prescribe(s.goal, est.value, incrementForMuscle(lift.muscle))
      return [{ name: lift.name, weight: p.weight, reps: p.reps }]
    })
  }, [s])

  async function save() {
    await saveSettings(s)
    navigate('/settings')
  }

  return (
    <div>
      <div className="topbar">
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/settings')}>‹</button>
        <h1 className="title-lg">신체정보</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 16px', lineHeight: 1.6 }}>
        성별·키·몸무게·골격근량은 없어도 돼요. 적어두면 처음 해보는 운동의 시작 무게를 대략 잡아줄 뿐이에요. 기록이 쌓이면 기록을 우선으로 계산해요.
      </p>
      <div className="card">
        <label className="field">성별
          <select value={s.sex ?? ''} onChange={(e) => setS({ ...s, sex: (e.target.value || undefined) as Sex | undefined })}>
            <option value="">선택 안 함</option>
            <option value="male">남</option>
            <option value="female">여</option>
          </select>
        </label>
        <div className="spacer" />
        <div className="row">
          <label className="field">키(cm)
            <NumberField value={s.heightCm ?? 0} onChange={(n) => setS({ ...s, heightCm: n || undefined })} />
          </label>
          <label className="field">몸무게(kg)
            <NumberField decimal value={s.bodyWeightKg ?? 0} onChange={(n) => setS({ ...s, bodyWeightKg: n || undefined })} />
          </label>
        </div>
        <div className="spacer" />
        <label className="field">골격근량(kg)
          <NumberField decimal value={s.skeletalMuscleKg ?? 0} onChange={(n) => setS({ ...s, skeletalMuscleKg: n || undefined })} />
        </label>
        <div className="spacer" />
        <label className="field">나이(세)
          <NumberField value={s.ageYears ?? 0} onChange={(n) => setS({ ...s, ageYears: n || undefined })} />
        </label>
      </div>

      {preview.length > 0 && (
        <div style={{ marginTop: 14, padding: 14, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--slate-600)', marginBottom: 7 }}>
            예상 시작 무게 <span style={{ fontWeight: 600, color: 'var(--slate-400)' }}>· 대략 추정 · 참고</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {preview.map((p) => (
              <div key={p.name} style={{ fontSize: 13, fontWeight: 600, color: 'var(--slate-700)' }}>
                {p.name} <b style={{ color: 'var(--accent)' }}>~{p.weight}kg</b> × {p.reps}회
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', marginTop: 8, lineHeight: 1.5 }}>
            처음 해보는 운동의 시작 무게로만 써요. 기록이 쌓이면 기록을 우선으로 다시 계산해요.
          </div>
        </div>
      )}

      <div className="spacer" />
      <button className="dark block" onClick={() => void save()}>저장</button>
    </div>
  )
}
