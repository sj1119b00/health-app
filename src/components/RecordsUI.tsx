import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { delay, linePoints } from './recordsFmt'
import '../styles/rd-records.css'

// 기록 탭 상세 화면(통계·운동별 추이·그릿) 공용 조각 — 캔버스 App.dc.html 상세 화면(det2) 머리·선그래프.

/** 상세 화면 머리: 뒤로(앱 안에서 왔으면 이전 화면, 바로 열렸으면 fallback) + 가운데 제목 */
export function DetailHeader({ title, fallback }: { title: string; fallback: string }) {
  const navigate = useNavigate()
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }
  return (
    <header className="rdr-head">
      <button type="button" className="rdr-iconbtn m-press" aria-label={t('common.back')} onClick={back}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <h1 className="rdr-head-title ell">{title}</h1>
      <span aria-hidden />
    </header>
  )
}

/** 그려지는 선(점이 하나면 점만). pathLength=600은 redesign.css .m-draw의 대시 길이와 맞춘 값. */
export function DrawLine({ values, w, h, top, bottom, color = 'var(--accent)', width = 3, className = 'rdr-chart', grid, dot }: {
  values: number[]; w: number; h: number; top: number; bottom: number; color?: string; width?: number; className?: string; grid?: number[]; dot?: boolean
}) {
  const pts = linePoints(values, w, top, bottom)
  const last = pts[pts.length - 1]
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {grid && <g stroke="#eef2f7">{grid.map((y) => <line key={y} x1="0" y1={y} x2={w} y2={y} />)}</g>}
      {pts.length > 1 && (
        <polyline className="m-draw" pathLength={600} points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {last && (dot || pts.length === 1) && <circle className="m-fade" style={delay(pts.length > 1 ? 900 : 0)} cx={last.x} cy={last.y} r={width + 1} fill={color} />}
    </svg>
  )
}
