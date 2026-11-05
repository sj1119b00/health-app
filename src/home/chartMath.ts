import type { CSSProperties } from 'react'
import type { WidgetSize } from './blueprint'

/** 위젯 공용 색(컴포넌트 파일과 분리 — fast refresh 규칙). 캔버스 Widget.dc.html 값 그대로(파랑 계열은 앱 accent 토큰 단계). */
export const W = {
  blue: '#2563eb', deep: '#1d4ed8', mid: '#60a5fa', soft: '#bfd3fb', tint: '#eff6ff', tintBorder: '#dce7fb',
  ink: '#0f172a', slate: '#94a3b8', empty: '#eef2f7', line: '#e2e8f0', grid: '#e2e8f0',
  green: '#16a34a', amber: '#d97706', caution: '#fde68a',
}

/** 차트 높이(캔버스 ch): S 54 · M 66 · L 140 */
export const CH: Record<WidgetSize, number> = { s: 54, m: 66, l: 140 }
/** 차례로 나타나기 지연(--i) */
export const ms = (i: number, step = 40) => ({ '--i': `${i * step}ms` }) as CSSProperties

/** 값 배열 → viewBox(w×h) 안 polyline 좌표. lo·hi를 주면 여러 선이 같은 눈금을 쓴다. */
export function points(vals: number[], w: number, h: number, pad = 8, lo?: number, hi?: number): string {
  const min = lo ?? Math.min(...vals), max = hi ?? Math.max(...vals), span = max - min || 1
  return vals.map((v, i) => `${((w * i) / Math.max(1, vals.length - 1)).toFixed(1)},${(pad + (h - pad * 2) * (1 - (v - min) / span)).toFixed(1)}`).join(' ')
}
