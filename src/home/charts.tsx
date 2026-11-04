import { useRef, type ReactNode } from 'react'

import { dowLabel } from '../lib/dateFmt'
import { C, PART_RAMP, linePath } from './chartMath'
import { useCountUpText } from './countUp'

/** 위젯 공용 SVG 컴포넌트(수치 계산은 chartMath). */
let gradId = 0
export function LineChart({ vals, w, h, area = true, dots = 'last', grid, x1, pad, extra, dash, color = C.accent, sw = 2.2 }: {
  vals: number[]; w: number; h: number; area?: boolean; dots?: 'last' | 'all' | 'none'; grid?: boolean; x1?: number; pad?: number; extra?: ReactNode; dash?: string; color?: string; sw?: number
}) {
  const p = linePath(vals, w, h, { pad, x1 }), id = `hwg${++gradId}`, last = vals.length - 1
  return (
    <svg className="hw-chart" viewBox={`0 0 ${w} ${h}`} style={{ height: h }} aria-hidden="true">
      {grid && [0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={w} y1={h * f} y2={h * f} stroke="var(--border)" strokeDasharray="2 4" />)}
      {area && <><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563eb" stopOpacity=".16" /><stop offset="1" stopColor="#2563eb" stopOpacity="0" /></linearGradient></defs><path d={p.area} fill={`url(#${id})`} /></>}
      <path className={dash ? undefined : 'hw-draw'} pathLength={dash ? undefined : 1} d={p.d} fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash} />
      {dots === 'all' && vals.map((v, i) => <circle key={i} cx={p.x(i)} cy={p.y(v)} r={2.6} fill="#fff" stroke={C.accent} strokeWidth={1.8} />)}
      {dots !== 'none' && <circle cx={p.x(last)} cy={p.y(vals[last])} r={4} fill={C.accent} stroke="#fff" strokeWidth={2} />}
      {extra}
    </svg>
  )
}

export function Bars({ vals, w, h, labels, hi, koLabels }: { vals: number[]; w: number; h: number; labels?: string[]; hi?: (i: number) => boolean; koLabels?: boolean }) {
  const n = vals.length, gap = Math.max(3, (w / n) * 0.28), bw = (w - gap * (n - 1)) / n, max = Math.max(...vals, 1), lh = labels ? 16 : 0
  return (
    <svg className="hw-chart" viewBox={`0 0 ${w} ${h + lh}`} style={{ height: h + lh }} aria-hidden="true">
      {vals.map((v, i) => {
        const bh = Math.max(2, ((h - 2) * v) / max), on = hi ? hi(i) : i === n - 1
        return (
          <g key={i}>
            <rect className="hw-bar" x={i * (bw + gap)} y={h - bh} width={bw} height={bh} rx={Math.min(5, bw / 3)} fill={on ? C.accent : C.soft} />
            {labels && <text x={i * (bw + gap) + bw / 2} y={h + 13} textAnchor="middle" className={koLabels ? 'hw-axis-ko' : 'hw-axis'} style={on ? { fill: 'var(--ink)' } : undefined}>{labels[i]}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function Ring({ frac, size, sw, children }: { frac: number; size: number; sw: number; children?: ReactNode }) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', flex: '0 0 auto' }} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.empty} strokeWidth={sw} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.accent} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, frac)} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      {children}
    </svg>
  )
}

export function Donut({ parts, size, sw, children }: { parts: number[]; size: number; sw: number; children?: ReactNode }) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, tot = parts.reduce((a, b) => a + b, 0) || 1
  const lens = parts.map((v) => (c * v) / tot)
  const offsets = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', flex: '0 0 auto' }} aria-hidden="true">
      {lens.map((len, i) => <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={PART_RAMP[i]} strokeWidth={sw} strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-offsets[i]} transform={`rotate(-90 ${size / 2} ${size / 2})`} />)}
      {children}
    </svg>
  )
}

export function Delta({ cur, prev, unit = '' }: { cur: number; prev: number; unit?: string }) {
  const d = Math.round((cur - prev) * 10) / 10
  if (!d) return <span className="hw-delta">± 0</span>
  return <span className={`hw-delta ${d > 0 ? 'up' : 'down'}`}><i>{d > 0 ? '▲' : '▼'}</i> {Math.abs(d).toLocaleString('en-US')}{unit}</span>
}
export function Num({ v, unit, size = 'lg', accent }: { v: ReactNode; unit?: string; size?: 'xl' | 'lg' | 'md'; accent?: boolean }) {
  return <span className={`hw-num ${size}${accent ? ' accent' : ''}`}>{typeof v === 'string' || typeof v === 'number' ? <CountText text={String(v)} /> : v}{unit && <span className="u">{unit}</span>}</span>
}
function CountText({ text }: { text: string }) { const ref = useRef<HTMLSpanElement>(null); return <span ref={ref} data-motion-count>{useCountUpText(text, ref)}</span> }
/** 월~일 7칸 도트(기존 홈 이번 주 카드와 같은 모양). on·today는 월요일=0 인덱스 */
export function Dots({ on, today, small }: { on: number[]; today?: number; small?: boolean }) {
  return <div className={`hw-dots${small ? ' small' : ''}`}>{Array.from({ length: 7 }, (_, i) => <div key={i} className={`c${on.includes(i) ? ' on' : ''}${i === today ? ' today' : ''}`}><i /><span>{dowLabel((i + 1) % 7)}</span></div>)}</div>
}
