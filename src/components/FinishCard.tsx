import type { CSSProperties } from 'react'
import { formatElapsed } from '../lib/duration'
import { gritTier, gritTierLabel } from '../logic/grit'
import { t, tn } from '../i18n'
import { kgToDisplay, unitLabel } from '../lib/weight'
import { useCountUp } from './rd/hooks'
import { burstPoints } from './workout/useWorkoutMotion'
import '../styles/rd-workout.css'

interface Props {
  /** 저장한 운동 이름(루틴명/부위). 예: "가슴" */
  title: string
  doneSets: number
  totalVolume: number
  /** 총 운동 시간(초). 있으면 운동 시간 칸을 함께 표시. */
  durationSec?: number
  /** 이번 완료로 오른 그릿(0이면 오늘 이미 적립됨 → 그릿 연출 없이 결과만). */
  gritGain?: number
  /** 완료 직후 현재 그릿 총점. 저장 전 점수 = gritScore − gritGain. */
  gritScore?: number
  onHome: () => void
  /** 없으면 "기록에서 보기" 버튼을 숨긴다(체험은 기록에 남지 않으므로 빈 기록으로 보내지 않기 위함). */
  onHistory?: () => void
  /** 1분 체험: '체험' 표시를 달고, 그릿은 '실제라면 오를 값'으로만 보여 주며 저장 문구를 '남지 않아요'로 바꾼다. */
  trial?: boolean
}

type Vars = CSSProperties & Record<`--${string}`, string>

/**
 * 운동 완료 화면(캔버스 fin): 따뜻한 바탕에 조각이 터지고, GRIT 숫자가 저장 전 점수에서 지금 점수로 올라가며 빛나고,
 * "+N GRIT" 칩이 아래에서 날아든다. 아래로 운동 시간·세트·볼륨, "기록이 저장됐어요", 홈으로.
 * 그릿이 오르지 않은 날(하루 1회 적립)은 그릿 대신 초록 체크와 "잘했어요!".
 */
export default function FinishCard({ title, doneSets, totalVolume, durationSec, gritGain, gritScore, onHome, onHistory, trial }: Props) {
  const showGrit = gritGain != null && gritGain > 0 && gritScore != null
  const gain = showGrit ? gritGain! : 0
  const from = showGrit ? gritScore! - gain : 0
  const up = useCountUp(gain, { delay: 700, duration: 1200, enabled: showGrit })
  const shown = Math.round(from + up)
  const tier = showGrit ? gritTier(gritScore!) : null
  const tierUp = showGrit ? gritTier(from).name !== tier!.name : false

  const vol = unitLabel() === 'kg'
    ? t('rdw.fin.tons', { v: (totalVolume / 1000).toFixed(1) })
    : `${Math.round(kgToDisplay(totalVolume)).toLocaleString()} ${unitLabel()}`
  const stats = [
    ...(durationSec != null ? [{ l: t('rdw.fin.time'), v: formatElapsed(durationSec) }] : []),
    { l: t('rdw.fin.sets'), v: tn('rdw.fin.setsN', doneSets) },
    { l: t('rdw.fin.volume'), v: vol },
  ]

  return (
    <div className="rdw-fin" role="dialog" aria-modal="true" aria-label={title ? `${t('rdw.fin.aria')} · ${title}` : t('rdw.fin.aria')}>
      <div className="rdw-fin-in">
        <div className="rdw-fin-burst" aria-hidden>
          {burstPoints(16, 150).map((p, i) => <span key={i} className="rdw-burst-p" style={{ '--x': p.x, '--y': p.y, '--d': p.d, background: p.c } as Vars} />)}
        </div>
        {trial && <span className="rdw-fin-trial nw">{t('rdw.trial.badge')}</span>}
        {showGrit ? (
          <>
            <span className="rdw-fin-label nw">GRIT</span>
            <span className="rdw-fin-num num nw">{shown.toLocaleString()}</span>
            <span className="rdw-fin-chip rdw-fly num nw" style={{ '--d': '300ms' } as Vars}>{`+${gain} GRIT`}</span>
            <span className="rdw-fin-line rdw-up" style={{ '--d': '900ms' } as Vars}>
              {trial ? t('rdw.trial.gritNote') : tierUp ? t('grit.tierUp', { tier: gritTierLabel(tier!.name) }) : t('rdw.fin.keepGoing')}
            </span>
          </>
        ) : (
          <>
            <span className="rdw-fin-hero rdw-pop" aria-hidden>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path className="rdw-check-path" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span className="rdw-fin-title rdw-up">{t('finish.wellDone')}</span>
          </>
        )}
        <div className="rdw-fin-stats rdw-up" style={{ '--d': '1100ms', gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` } as Vars}>
          {stats.map((m) => (
            <div key={m.l} className="rdw-fin-stat">
              <span className="ell rdw-fin-stat-l">{m.l}</span>
              <span className="num nw rdw-fin-stat-v">{m.v}</span>
            </div>
          ))}
        </div>
        <span className={`rdw-fin-saved rdw-up${trial ? ' trial' : ' nw'}`} style={{ '--d': '1300ms' } as Vars}>{trial ? t('rdw.trial.notSaved') : t('rdw.fin.saved')}</span>
        <button type="button" className="rdw-fin-home rdw-up m-press nw" style={{ '--d': '1400ms' } as Vars} onClick={onHome}>{t('finish.goHome')}</button>
        {onHistory && <button type="button" className="rdw-fin-hist rdw-up nw" style={{ '--d': '1450ms' } as Vars} onClick={onHistory}>{t('finish.viewInHistory')}</button>}
      </div>
    </div>
  )
}
