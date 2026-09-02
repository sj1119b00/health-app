import { useMemo, useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions } from '../repo'
import type { Session } from '../types'
import { gritSeries, gritToday, gritTier, gritStateLine, gritTierLabel } from '../logic/grit'
import { useLaunchCountUp } from '../hooks/useLaunchCountUp'
import { t } from '../i18n'

type Range = 'week' | 'month' | 'all'
const RANGE_DAYS: Record<Range, number> = { week: 7, month: 30, all: 3650 }

export default function Grit() {
  const navigate = useNavigate()
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const now = useMemo(() => new Date(), [])
  const [range, setRange] = useState<Range>('month')
  // 화면이 보일 때마다(진입·백그라운드 복귀) 큰 숫자를 한 번 회전시킨다. key가 바뀌면 애니메이션 재생.
  const [spinKey, setSpinKey] = useState(0)
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') setSpinKey((k) => k + 1) }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const score = gritToday(sessions, now)
  const shownScore = useLaunchCountUp(score) // 앱 켤 때마다 0→점수로 굴러가는 표시값(홈에서 이미 굴렀으면 정지값)
  const { name, next } = gritTier(score)
  const line = gritStateLine(sessions, now)
  const series = gritSeries(sessions, now)
  const view = series.slice(-RANGE_DAYS[range])

  // ── 단련로: 큰 숫자 뒤 불티 Canvas ──
  const cvRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    cv.width = cv.clientWidth; cv.height = cv.clientHeight
    let raf = 0
    const embers: { x: number; y: number; vy: number; vx: number; life: number; size: number }[] = []
    const draw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height)
      if (Math.random() < 0.5) embers.push({ x: cv.width / 2 + (Math.random() - 0.5) * 130, y: cv.height / 2 + 26, vy: -(0.4 + Math.random() * 0.8), vx: (Math.random() - 0.5) * 0.3, life: 1, size: 1 + Math.random() * 2.2 })
      for (const e of embers) { e.x += e.vx; e.y += e.vy; e.vy -= 0.004; e.life -= 0.012; ctx.globalAlpha = Math.max(0, e.life) * 0.8; ctx.fillStyle = `rgb(255,${(120 + 80 * Math.random()) | 0},40)`; ctx.beginPath(); ctx.arc(e.x, e.y, e.size, 0, 7); ctx.fill() }
      for (let i = embers.length - 1; i >= 0; i--) if (embers[i].life <= 0 || embers[i].y < -10) embers.splice(i, 1)
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    // reduced-motion 존중: 애니메이션 끄기 (jsdom엔 matchMedia가 없을 수 있어 가드)
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  // ── 추이 그래프 ──
  const chart = (() => {
    if (view.length < 2) return null
    const max = Math.max(1, ...view.map((p) => p.score))
    const W = 320, H = 120, P = 6
    const x = (i: number) => P + (W - 2 * P) * i / (view.length - 1)
    const y = (v: number) => H - P - (H - 2 * P) * v / max
    const line2 = view.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
    const area = `${line2} L${x(view.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`
    return { W, H, line2, area, last: { cx: x(view.length - 1), cy: y(view[view.length - 1].score) } }
  })()

  return (
    <div>
      <div className="topbar" style={{ marginBottom: 6 }}>
        <button className="backbtn" aria-label={t('common.back')} onClick={() => navigate('/')}>‹</button>
        <h1 style={{ margin: 0 }}>{t('grit.pageTitle')}</h1>
      </div>

      {/* 단련로 히어로 */}
      <div className="card" style={{ position: 'relative', textAlign: 'center', padding: '26px 16px 20px', overflow: 'hidden' }}>
        <canvas ref={cvRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden />
        <div style={{ position: 'relative' }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: '#c2410c', background: '#fff2e0', border: '1px solid #fed7aa', borderRadius: 999, padding: '4px 12px' }}>{gritTierLabel(name)}</span>
          <div className="num-font" style={{ fontSize: 56, fontWeight: 900, lineHeight: 1, marginTop: 10, color: '#ea580c', textShadow: '0 0 18px rgba(255,120,30,.55), 0 0 40px rgba(255,60,0,.3)' }}>
            <span key={spinKey} className="grit-spin" data-testid="grit-spin">{shownScore.toLocaleString()}</span><span style={{ fontSize: 18, color: 'var(--muted)', textShadow: 'none' }}> GRIT</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>{line}</div>
          {next && <div style={{ fontSize: 12, color: 'var(--slate-400)', marginTop: 4 }}>{t('grit.nextTierGap', { tier: gritTierLabel(next.name), n: next.min - score })}</div>}
        </div>
      </div>

      {/* 추이 그래프 */}
      <div className="card" style={{ marginTop: 12 }}>
        <div className="between" style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--slate-600)' }}>{t('grit.trend.title')}</span>
          <span style={{ display: 'flex', gap: 6 }}>
            {(['week', 'month', 'all'] as Range[]).map((r) => (
              <button key={r} className="tap44" onClick={() => setRange(r)} aria-pressed={range === r}
                style={{ padding: '5px 11px', borderRadius: 999, fontSize: 12, fontWeight: 700, minHeight: 0, boxShadow: 'none',
                  border: '1px solid ' + (range === r ? 'var(--accent)' : 'var(--border)'),
                  background: range === r ? 'var(--accent)' : '#fff', color: range === r ? '#fff' : 'var(--muted)' }}>
                {r === 'week' ? t('grit.range.week') : r === 'month' ? t('grit.range.month') : t('grit.range.all')}
              </button>
            ))}
          </span>
        </div>
        {chart ? (
          <svg viewBox={`0 0 ${chart.W} ${chart.H}`} style={{ width: '100%', display: 'block' }}>
            <defs><linearGradient id="gritg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2563eb" stopOpacity=".18" /><stop offset="1" stopColor="#2563eb" stopOpacity="0" />
            </linearGradient></defs>
            <path d={chart.area} fill="url(#gritg)" />
            <path d={chart.line2} fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={chart.last.cx} cy={chart.last.cy} r="4" fill="#2563eb" stroke="#fff" strokeWidth="2" />
          </svg>
        ) : (
          <p className="small-muted" style={{ margin: '6px 0' }}>
            {/* 첫 운동 당일은 점이 하나뿐이라 선을 못 그림 — 기록이 있는데 "기록하면"이라 하지 않는다 */}
            {view.length === 1 ? t('grit.trend.emptyFirstDay') : t('grit.trend.empty')}
          </p>
        )}
      </div>

      {/* 그릿 지수란? (간단 설명 — 수치·규칙 디테일 비노출, 어떻게 오르는지는 쓰면서 발견하게) */}
      <div className="card" style={{ marginTop: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--slate-600)', marginBottom: 8 }}>{t('grit.about.title')}</div>
        <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>{t('grit.about.intro')}</p>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
          <li>{t('grit.about.li1')}</li>
          <li>{t('grit.about.li2')}</li>
          <li>{t('grit.about.li3Pre')}<b style={{ color: 'var(--ink)' }}>{t('grit.about.li3Bold')}</b>{t('grit.about.li3Post')}</li>
        </ul>
      </div>
    </div>
  )
}
