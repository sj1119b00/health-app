import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, Sex, Muscle } from '../types'
import { DEFAULT_SETTINGS, incrementForMuscle } from '../types'
import { getSettings, saveSettings } from '../repo'
import { estimateOneRmFromBody } from '../logic/bodyEstimate'
import { prescribe } from '../logic/prescription'
import NumberField from '../components/NumberField'
import { t, tn } from '../i18n'
import { kgToDisplay, displayToKg, unitLabel } from '../lib/weight'
import { exName } from '../data/exerciseNamesEn'

// 미리보기에 쓸 대표 운동(부위)
const PREVIEW_LIFTS: { name: string; muscle: Muscle }[] = [
  { name: '벤치프레스', muscle: '가슴' }, // i18n-ok — exName()으로 렌더 시 변환
  { name: '스쿼트', muscle: '하체' }, // i18n-ok — exName()으로 렌더 시 변환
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
        <button className="backbtn" aria-label={t('common.back')} onClick={() => navigate('/settings')}>‹</button>
        <h1 className="title-lg">{t('body.info.title')}</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 16px', lineHeight: 1.6 }}>
        {t('body.info.intro')}
      </p>
      <div className="card">
        <label className="field">{t('body.sex')}
          <select value={s.sex ?? ''} onChange={(e) => setS({ ...s, sex: (e.target.value || undefined) as Sex | undefined })}>
            <option value="">{t('body.sex.none')}</option>
            <option value="male">{t('body.sex.male')}</option>
            <option value="female">{t('body.sex.female')}</option>
          </select>
        </label>
        <div className="spacer" />
        <div className="row">
          <label className="field">{t('body.height')}
            <NumberField value={s.heightCm ?? 0} onChange={(n) => setS({ ...s, heightCm: n || undefined })} />
          </label>
          <label className="field">{t('body.weight')}({unitLabel()})
            <NumberField decimal value={kgToDisplay(s.bodyWeightKg ?? 0)} onChange={(n) => setS({ ...s, bodyWeightKg: n ? displayToKg(n) : undefined })} />
          </label>
        </div>
        <div className="spacer" />
        <label className="field">{t('body.muscle')}({unitLabel()})
          <NumberField decimal value={kgToDisplay(s.skeletalMuscleKg ?? 0)} onChange={(n) => setS({ ...s, skeletalMuscleKg: n ? displayToKg(n) : undefined })} />
        </label>
        <div className="spacer" />
        <label className="field">{t('body.age')}
          <NumberField value={s.ageYears ?? 0} onChange={(n) => setS({ ...s, ageYears: n || undefined })} />
        </label>
      </div>

      {preview.length > 0 && (
        <div style={{ marginTop: 14, padding: 14, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--slate-600)', marginBottom: 7 }}>
            {t('body.preview.title')} <span style={{ fontWeight: 600, color: 'var(--slate-400)' }}>{t('body.preview.approxNote')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {preview.map((p) => (
              <div key={p.name} style={{ fontSize: 13, fontWeight: 600, color: 'var(--slate-700)' }}>
                {exName(p.name)} <b style={{ color: 'var(--accent)' }}>~{kgToDisplay(p.weight)}{unitLabel()}</b> × {tn('unit.repsN', p.reps)}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', marginTop: 8, lineHeight: 1.5 }}>
            {t('body.preview.note')}
          </div>
        </div>
      )}

      <div className="spacer" />
      <button className="dark block" onClick={() => void save()}>{t('common.save')}</button>
    </div>
  )
}
