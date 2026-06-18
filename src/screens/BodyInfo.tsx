import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, Sex } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { getSettings, saveSettings } from '../repo'
import NumberField from '../components/NumberField'

// 신체정보(선택): 시작 무게 추정용. 설정 → 메뉴 행에서 들어온다.
export default function BodyInfo() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })

  useEffect(() => { void getSettings().then(setS) }, [])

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
      <div className="spacer" />
      <button className="dark block" onClick={() => void save()}>저장</button>
    </div>
  )
}
