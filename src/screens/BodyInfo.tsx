import { useEffect, useMemo, useState, type CSSProperties } from 'react'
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
import '../styles/rd-me.css'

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
    <div className="me">
      <div className="me-sub-head m-rise">
        <button type="button" className="me-back m-press" aria-label={t('common.back')} onClick={() => navigate('/settings')}>‹</button>
        <h1 className="me-sub-title ell">{t('body.info.title')}</h1>
      </div>
      <p className="me-note m-rise" style={{ '--d': '40ms', margin: '0 4px 4px' } as CSSProperties}>
        {t('body.info.intro')}
      </p>
      <div className="me-form m-rise" style={{ '--d': '80ms' } as CSSProperties}>
        <label className="field">{t('body.sex')}
          <select value={s.sex ?? ''} onChange={(e) => setS({ ...s, sex: (e.target.value || undefined) as Sex | undefined })}>
            <option value="">{t('body.sex.none')}</option>
            <option value="male">{t('body.sex.male')}</option>
            <option value="female">{t('body.sex.female')}</option>
          </select>
        </label>
        <div className="me-form-row">
          <label className="field">{t('body.height')}
            <NumberField value={s.heightCm ?? 0} onChange={(n) => setS({ ...s, heightCm: n || undefined })} />
          </label>
          <label className="field">{t('body.weight')}({unitLabel()})
            <NumberField decimal value={kgToDisplay(s.bodyWeightKg ?? 0)} onChange={(n) => setS({ ...s, bodyWeightKg: n ? displayToKg(n) : undefined })} />
          </label>
        </div>
        <label className="field">{t('body.muscle')}({unitLabel()})
          <NumberField decimal value={kgToDisplay(s.skeletalMuscleKg ?? 0)} onChange={(n) => setS({ ...s, skeletalMuscleKg: n ? displayToKg(n) : undefined })} />
        </label>
        <label className="field">{t('body.age')}
          <NumberField value={s.ageYears ?? 0} onChange={(n) => setS({ ...s, ageYears: n || undefined })} />
        </label>
      </div>

      {preview.length > 0 && (
        <div className="me-preview m-in-up">
          <div className="me-preview-h">
            {t('body.preview.title')} <span style={{ fontWeight: 600, color: 'var(--slate-400)' }}>{t('body.preview.approxNote')}</span>
          </div>
          {preview.map((p) => (
            <div key={p.name} className="me-preview-row">
              {exName(p.name)} <b className="num nw">~{kgToDisplay(p.weight)}{unitLabel()}</b> <span className="num nw">× {tn('unit.repsN', p.reps)}</span>
            </div>
          ))}
          <div className="me-hint" style={{ lineHeight: 1.5 }}>{t('body.preview.note')}</div>
        </div>
      )}

      <button type="button" className="me-save m-rise nw" style={{ '--d': '120ms', marginTop: 4 } as CSSProperties} onClick={() => void save()}>{t('common.save')}</button>
    </div>
  )
}
