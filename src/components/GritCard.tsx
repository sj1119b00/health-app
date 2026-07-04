import type { Session } from '../types'
import { gritToday, gritTier, gritStateLine, gritSeries, daysSinceLastWorkout, GRIT_GRACE_DAYS } from '../logic/grit'

interface Props { sessions: Session[]; now: Date; onOpen: () => void }

/** 홈 상시 그릿 카드. 은은한 톤 — 숫자·칭호·상태문구·미니 스파크라인. 탭하면 상세로. */
export default function GritCard({ sessions, now, onOpen }: Props) {
  const score = gritToday(sessions, now)
  const { name } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)

  // 오름/유지 국면(오늘 운동 또는 유예 1~2일)이면 불타는 연출. 감소(3일~)·무이력이면 끔.
  const d = daysSinceLastWorkout(sessions, now)
  const rising = d !== null && d <= GRIT_GRACE_DAYS

  // 미니 스파크라인(최근 42점). 값이 2개 미만이면 선 대신 여백.
  const pts = series.slice(-42)
  const spark = (() => {
    if (pts.length < 2) return ''
    const max = Math.max(1, ...pts.map((p) => p.score))
    const W = 120, H = 30
    return pts.map((p, i) => {
      const x = (W * i) / (pts.length - 1)
      const y = H - (H - 3) * (p.score / max)
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
    }).join(' ')
  })()

  return (
    <button className="card between block" onClick={onOpen}
      style={{ textAlign: 'left', marginBottom: 14, padding: '14px 16px', alignItems: 'center' }}>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          {rising && <span className="grit-flame" data-testid="grit-flame" aria-hidden />}
          <span className={'num-font' + (rising ? ' grit-score-hot' : '')} style={{ fontSize: 30, fontWeight: 900, color: rising ? '#ea580c' : 'var(--ink)', lineHeight: 1 }}>{score.toLocaleString()}</span>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent)' }}>GRIT · {name}</span>
        </span>
        <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginTop: 5 }}>{line}</span>
      </span>
      {spark && (
        <svg width="120" height="30" style={{ flex: '0 0 auto' }} aria-hidden>
          <path d={spark} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
    </button>
  )
}
