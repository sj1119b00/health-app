import type { Session } from '../types'
import { gritToday, gritTier, gritStateLine, gritSeries, daysSinceLastWorkout, GRIT_GRACE_DAYS, gritTierLabel } from '../logic/grit'
import { useLaunchCountUp } from '../hooks/useLaunchCountUp'

interface Props { sessions: Session[]; now: Date; onOpen: () => void }

/** 홈 최상단 그릿 히어로. 카드 박스 없이 배경에 얹힌 큰 숫자 + 칭호·설명 + 하단 옅은 추이. 탭하면 상세로. */
export default function GritCard({ sessions, now, onOpen }: Props) {
  const score = gritToday(sessions, now)
  const shownScore = useLaunchCountUp(score) // 앱 켤 때마다 0→점수로 굴러가는 표시값
  const { name } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)

  // 오름/유지 국면(오늘 운동 또는 유예 1~3일)이면 불타는 연출. 감소(4일~)·무이력이면 끔.
  const d = daysSinceLastWorkout(sessions, now)
  const rising = d !== null && d <= GRIT_GRACE_DAYS
  const trendColor = rising ? '#ea580c' : '#94a3b8'

  // 하단 배경 추이(최근 42점) area+line. 값 2개 미만이면 생략.
  const pts = series.slice(-42)
  const trend = (() => {
    if (pts.length < 2) return null
    const max = Math.max(1, ...pts.map((p) => p.score))
    const W = 400, H = 44
    const x = (i: number) => (W * i) / (pts.length - 1)
    const y = (v: number) => H - 4 - (H - 8) * (v / max)
    const l = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
    return { line: l, area: `${l} L${W},${H} L0,${H} Z` }
  })()

  return (
    <button className="grit-hero" onClick={onOpen}>
      {trend && (
        <svg className="grit-trend" data-testid="grit-trend" viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="gritTrendGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={trendColor} stopOpacity="0.16" />
              <stop offset="1" stopColor={trendColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={trend.area} fill="url(#gritTrendGrad)" />
          <path d={trend.line} fill="none" stroke={trendColor} strokeWidth="2" strokeOpacity="0.45" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
      <span className="grit-hero-top">
        <span className="grit-tierline" style={{ color: rising ? '#c2410c' : 'var(--accent)' }}>
          {rising && <span className="grit-flame" data-testid="grit-flame" aria-hidden />}GRIT · {gritTierLabel(name)}
        </span>
        <span className="grit-desc">{line}</span>
      </span>
      <span className={'grit-num num-font' + (rising ? ' grit-score-hot' : '')} style={{ color: rising ? '#ea580c' : 'var(--ink)' }}>{shownScore.toLocaleString()}</span>
    </button>
  )
}
