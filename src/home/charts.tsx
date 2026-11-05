import { useRef, type CSSProperties, type ReactNode } from 'react'
import { t } from '../i18n'
import { dowLabel } from '../lib/dateFmt'
import type { WidgetSize } from './blueprint'
import { W, CH, ms, points } from './chartMath'
import { useCountUpText } from './countUp'

/** 위젯 공용 그림(캔버스 Widget.dc.html) — 수치 계산은 chartMath. */

/** 큰 숫자 + 작은 단위(숫자와 단위는 한 덩어리로 줄바꿈 안 됨). 카운트업은 CountUpContext가 켤 때만. */
export function Num({ v, unit, fs, className = '' }: { v: ReactNode; unit?: string; fs: number; className?: string }) {
  return <span className={`hw-n num nw ${className}`} style={{ fontSize: fs }}>{typeof v === 'string' || typeof v === 'number' ? <CountText text={String(v)} /> : v}{unit && <span className="u">{unit}</span>}</span>
}
function CountText({ text }: { text: string }) { const ref = useRef<HTMLSpanElement>(null); return <span ref={ref} data-motion-count>{useCountUpText(text, ref)}</span> }

/** 그려지는 선(여러 줄 가능). viewBox 300×100을 카드 폭에 맞춰 늘린다 — 선 굵기는 그대로. */
export function Line({ series, h, w, grid, lo, hi, sw = 3, fixed }: { series: { vals: number[]; color?: string; dash?: string }[]; h: number; w?: number; grid?: boolean; lo?: number; hi?: number; sw?: number; fixed?: boolean }) {
  const vw = fixed && w ? w : 300, vh = fixed ? h : 100
  return (
    <svg className="hw-svg" width={w ?? '100%'} height={h} viewBox={`0 0 ${vw} ${vh}`} preserveAspectRatio="none" aria-hidden="true">
      {grid && <g stroke={W.empty} strokeWidth="1">{[25, 50, 75].map((y) => <line key={y} x1="0" y1={y} x2={vw} y2={y} vectorEffect="non-scaling-stroke" />)}</g>}
      {series.map((s, i) => (
        <polyline key={i} className={s.dash ? 'hw-w-fade' : 'hw-w-draw'} points={points(s.vals, vw, vh, fixed ? 3 : 8, lo, hi)} fill="none" stroke={s.color ?? W.blue} strokeWidth={sw}
          strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}

/** 아래에서 자라는 막대(마지막 막대만 진한 파랑, hi를 주면 그 조건). 0이면 바탕색 작은 막대. */
export function VBars({ vals, h, gap, hi, step = 40 }: { vals: number[]; h: number; gap: number; hi?: (v: number, i: number) => boolean; step?: number }) {
  const max = Math.max(1, ...vals)
  return (
    <div className="hw-vbars" style={{ height: h, gap }} aria-hidden="true">
      {vals.map((v, i) => {
        const on = hi ? hi(v, i) : i === vals.length - 1
        return <span key={i} className="hw-w-gy" style={{ '--i': `${i * step}ms`, height: `${Math.max(v ? 4 : 8, (v / max) * 100)}%`, background: !v ? W.empty : on ? W.blue : W.soft } as CSSProperties} />
      })}
    </div>
  )
}

/** 채워지는 고리(92px). 가운데 글자는 children. */
export function Ring({ frac, children }: { frac: number; children?: ReactNode }) {
  const c = 2 * Math.PI * 38
  return (
    <div className="hw-ring">
      <svg width="92" height="92" viewBox="0 0 92 92" aria-hidden="true">
        <circle cx="46" cy="46" r="38" fill="none" stroke={W.empty} strokeWidth="10" />
        <circle className="hw-w-ring" style={{ '--c': c } as CSSProperties} cx="46" cy="46" r="38" fill="none" stroke={W.blue} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, frac)))} transform="rotate(-90 46 46)" />
      </svg>
      <span className="hw-ring-c">{children}</span>
    </div>
  )
}

/** 표 한 줄(캔버스 tTable): 앞칸 · 이름(말줄임) · 값 */
export function Rows({ cols, rows }: { cols: string; rows: { a: ReactNode; b: ReactNode; c: ReactNode; tone?: 'up' | 'dim' }[] }) {
  return <div className="hw-rows">{rows.map((r, i) => (
    <div key={i} className="hw-tr hw-w-fade" style={{ ...ms(i, 60), gridTemplateColumns: cols }}>
      <span className="num nw hw-tr-a">{r.a}</span><span className="ell hw-tr-b">{r.b}</span><span className={`num nw hw-tr-c ${r.tone ?? ''}`}>{r.c}</span>
    </div>
  ))}</div>
}

/** 이번 주 7칸 점(월~일, 월요일 = 0) */
export function WeekDots({ on, today, size }: { on: number[]; today: number; size: number }) {
  return <div className="hw-week">{Array.from({ length: 7 }, (_, i) => (
    <span key={i}><span className={`hw-w-pop hw-dot${on.includes(i) ? ' on' : ''}${i === today ? ' today' : ''}`} style={{ ...ms(i), width: size, height: size }} />{dowLabel((i + 1) % 7)}</span>
  ))}</div>
}

export function Medal({ style }: { style?: CSSProperties }) {
  return <svg className="hw-w-pop" style={style} width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={W.blue} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6" fill={W.tint} /><path d="M9 14.5L7.5 21l4.5-2.5 4.5 2.5L15 14.5" /></svg>
}

export function Arrow({ c = W.green }: { c?: string }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M5 12h13M13 6l6 6-6 6" /></svg>
}

/** 선 하나짜리 추이(lineEx·bodyTrend): 큰 숫자 + 그려지는 선, L은 눈금·기간 라벨 */
export function LineBody({ v, size, color, weeks: nW }: { v: number[]; size: WidgetSize; color: string; weeks?: number }) {
  const last = v[v.length - 1]
  return <div className="hw-fill" style={{ gap: 6 }}>
    <Num v={last} unit="kg" fs={size === 's' ? 24 : 28} />
    <Line series={[{ vals: v, color }]} h={CH[size]} grid={size === 'l'} />
    {size === 'l' && <div className="hw-axis"><span className="nw">{nW ? t('rdh.w.weeksAgo', { n: nW }) : ''}</span><span className="nw">{t('hw.now')}</span></div>}
  </div>
}
