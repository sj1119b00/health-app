import type { CSSProperties } from 'react'
import type { Session } from '../types'
import { gritToday, gritTier, gritStateLine, gritSeries, daysSinceLastWorkout, GRIT_GRACE_DAYS, gritTierLabel } from '../logic/grit'
import { useLaunchCountUp } from '../hooks/useLaunchCountUp'
import { t } from '../i18n'
import '../styles/rd-home.css'

interface Props { sessions: Session[]; now: Date; onOpen: () => void }

/**
 * 홈 그릿 카드(캔버스 App.dc.html): "GRIT · 칭호" · 64px 주황 숫자(앱 켤 때 0부터) · 오늘 오른 만큼 칩 · 아래 그려지는 추이.
 * 오늘 운동 전이면 칩 대신 상태 한 줄(유예·감소 안내). 감소 구간(4일~)이면 불꽃을 끄고 추이를 회색으로.
 */
export default function GritCard({ sessions, now, onOpen }: Props) {
  const score = gritToday(sessions, now)
  const shownScore = useLaunchCountUp(score) // 앱 켤 때마다 0→점수로 굴러가는 표시값
  const { name } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)

  // 오름/유지 국면(오늘 운동 또는 유예 1~3일)이면 불꽃. 감소(4일~)·무이력이면 끔.
  const d = daysSinceLastWorkout(sessions, now)
  const rising = d !== null && d <= GRIT_GRACE_DAYS
  const trendColor = rising ? '#ea580c' : '#94a3b8'
  // 오늘 운동해서 오른 만큼(시리즈 마지막 두 점 차이)
  const gain = d === 0 && series.length ? series[series.length - 1].score - (series.length > 1 ? series[series.length - 2].score : 0) : 0

  // 최근 42점 추이(값 2개 미만이면 생략)
  const pts = series.slice(-42)
  const trend = (() => {
    if (pts.length < 2) return null
    const max = Math.max(1, ...pts.map((p) => p.score))
    const xy = pts.map((p, i) => `${((354 * i) / (pts.length - 1)).toFixed(1)},${(58 - 52 * (p.score / max)).toFixed(1)}`)
    return { line: xy.join(' '), area: `M${xy.join(' L')} L354,64 L0,64 Z` }
  })()

  return (
    <button type="button" className="rdh-grit m-sl-r m-press" style={{ '--d': '60ms' } as CSSProperties} onClick={onOpen}>
      <span className="rdh-grit-top">
        <span className="rdh-grit-left">
          <span className="rdh-grit-label nw">
            {rising && <span className="grit-flame" data-testid="grit-flame" aria-hidden />}GRIT · {gritTierLabel(name)}
          </span>
          <span className="rdh-grit-num num nw">{shownScore.toLocaleString()}</span>
        </span>
        {gain > 0 && <span className="rdh-grit-chip nw">{t('rdh.grit.today', { n: gain })}</span>}
      </span>
      {gain <= 0 && <span className="rdh-grit-line">{line}</span>}
      {trend && (
        <svg className="rdh-grit-trend" data-testid="grit-trend" width="100%" height="64" viewBox="0 0 354 64" preserveAspectRatio="none" aria-hidden>
          <path className="m-fade" style={{ '--d': '500ms' } as CSSProperties} d={trend.area} fill={trendColor} fillOpacity=".1" />
          <polyline className="m-draw" points={trend.line} fill="none" stroke={trendColor} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
    </button>
  )
}
