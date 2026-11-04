/** 위젯 공용 SVG 수치·색(컴포넌트 파일과 분리 — fast refresh 규칙). */
// 색은 index.css 토큰만(주계열 accent, 보조 slate 점선, 현재 막대만 accent)
export const C = { accent: 'var(--accent)', soft: 'var(--accent-soft)', mid: '#5b8def', slate: 'var(--slate-400)', ink: 'var(--ink)', empty: 'var(--surface-50)' }

export function scaleY(vals: number[], h: number, pad = 5, lo?: number, hi?: number) {
  const min = lo ?? Math.min(...vals), max = hi ?? Math.max(...vals), span = max - min || 1
  return (v: number) => pad + (h - pad * 2) * (1 - (v - min) / span)
}
export function linePath(vals: number[], w: number, h: number, o: { pad?: number; lo?: number; hi?: number; x1?: number } = {}) {
  const y = scaleY(vals, h, o.pad ?? 5, o.lo, o.hi)
  const x = (i: number) => ((w - (o.x1 ?? 0)) * i) / Math.max(1, vals.length - 1)
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  return { d, x, y, area: `${d}L${x(vals.length - 1).toFixed(1)},${h}L0,${h}Z` }
}

/** 부위 비중용 accent 명도 단계(마지막은 기타) */
export const PART_RAMP = [C.accent, C.mid, C.soft, '#dfe8fb', '#cbd5e1']

