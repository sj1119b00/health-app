import type { Part } from './homeData'
import { W } from './chartMath'

/** 추상 판 조각 몸 지도(사람 그림 아님) — 홈 bodyMap 위젯과 AI 상담 몸 지도 블록이 같이 쓴다. fill = 부위별 색. */
export function BodyFigure({ fill, height, className }: { fill: (p: Part) => string; height: number | string; className?: string }) {
  return (
    <svg className={className} width="100%" height={height} viewBox="0 0 120 170" aria-hidden="true">
      <circle cx="60" cy="16" r="11" fill={W.grid} />
      <rect x="26" y="32" width="30" height="16" rx="7" fill={fill('shoulders')} /><rect x="64" y="32" width="30" height="16" rx="7" fill={fill('shoulders')} />
      <rect x="36" y="50" width="22" height="26" rx="6" fill={fill('chest')} /><rect x="62" y="50" width="22" height="26" rx="6" fill={fill('chest')} />
      <rect x="14" y="50" width="16" height="38" rx="7" fill={fill('arms')} /><rect x="90" y="50" width="16" height="38" rx="7" fill={fill('arms')} />
      <rect x="42" y="80" width="36" height="28" rx="7" fill={fill('core')} />
      <rect x="36" y="112" width="22" height="52" rx="8" fill={fill('legs')} /><rect x="62" y="112" width="22" height="52" rx="8" fill={fill('legs')} />
    </svg>
  )
}
