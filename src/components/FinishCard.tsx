import { formatElapsed } from '../lib/duration'
import { gritTier, gritTierLabel } from '../logic/grit'
import { t } from '../i18n'
import { kgToDisplay, unitLabel } from '../lib/weight'

interface Props {
  /** 저장한 운동 이름(루틴명/부위). 예: "가슴" */
  title: string
  doneSets: number
  totalVolume: number
  /** 총 운동 시간(초). 있으면 "⏱ N분"을 함께 표시. */
  durationSec?: number
  gritGain?: number
  gritScore?: number
  onHome: () => void
  /** 없으면 "기록에서 보기" 버튼을 숨긴다(데모 세션은 기록 화면에서 제외되므로 빈 기록으로 보내지 않기 위함). */
  onHistory?: () => void
}

/** 운동 완료 화면(디자인 프레임 8): ⏱ 시간 · 완료 세트 · 총 볼륨 요약 후 홈/기록으로. */
export default function FinishCard({ title, doneSets, totalVolume, durationSec, gritGain, gritScore, onHome, onHistory }: Props) {
  // 카운트업 연출은 전용 전체 화면(GritCelebration)이 담당한다. 여기선 결과 요약만 정적으로.
  const showGrit = gritGain != null && gritGain > 0 && gritScore != null
  const tier = showGrit ? gritTier(gritScore!) : null
  const tierUp = showGrit ? gritTier(gritScore! - gritGain!).name !== tier!.name : false
  return (
    <div style={{ minHeight: '70vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 12px' }}>
      <div style={{ width: 96, height: 96, borderRadius: '50%', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 36px -14px rgba(34,197,94,.45)' }}>
        <span style={{ fontSize: 48, fontWeight: 800, color: '#fff' }}>✓</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--ink)', marginTop: 24, letterSpacing: '-0.01em' }}>{t('finish.wellDone')}</div>
      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)', marginTop: 5 }}>{t('finish.savedRecord', { title })}</div>

      <div className="stat-grid" style={{ width: '100%', marginTop: 24 }}>
        {durationSec != null && (
          <div className="stat"><div className="v">{formatElapsed(durationSec)}</div><div className="l">{t('finish.durationLabel')}</div></div>
        )}
        <div className="stat"><div className="v">{doneSets}</div><div className="l">{t('finish.doneSetsLabel')}</div></div>
        <div className="stat"><div className="v accent">{kgToDisplay(totalVolume).toLocaleString()}</div><div className="l">{t('finish.volumeLabel', { unit: unitLabel() })}</div></div>
      </div>

      {showGrit && (
        // 그릿은 엠버 주황 불 정체성(그릿 상세·홈 불꽃·상승 연출과 동일 팔레트) — 파랑 액센트와 구분한다.
        <div style={{ width: '100%', marginTop: 18, padding: '14px 16px', borderRadius: 16, background: '#fff2e0', border: '1px solid #fed7aa', textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#c2410c' }}>
            {tierUp ? t('grit.tierUp', { tier: gritTierLabel(tier!.name) }) : t('grit.tierLabel', { tier: gritTierLabel(tier!.name) })}
          </div>
          <div className="num-font" style={{ fontSize: 30, fontWeight: 900, color: '#ea580c', lineHeight: 1.1, marginTop: 4 }}>
            {gritScore!.toLocaleString()} <span style={{ fontSize: 15 }}>GRIT</span>
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#c2410c', marginTop: 2 }}>+{gritGain} GRIT</div>
        </div>
      )}

      <button className="dark block" style={{ marginTop: 28 }} onClick={onHome}>{t('finish.goHome')}</button>
      {onHistory && <button className="ghost" style={{ marginTop: 12 }} onClick={onHistory}>{t('finish.viewInHistory')}</button>}
    </div>
  )
}
