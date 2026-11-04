import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { t } from '../i18n'
import { shortMonthDay } from '../lib/dateFmt'
import { DEFAULT_BLUEPRINT, WIDGETS, itemKey, type WidgetSize } from './blueprint'
import { loadLayout } from './layoutStore'
import { WIDGET_DEFS, PERIODS, type Period } from './widgets'
import { WidgetCard } from './HomeGrid'
import { useHomeData } from './useHomeData'
import { CountUpContext } from './countUp'
import './home-widgets.css'

/**
 * 홈 카드 상세(전체 화면 — 기존 추이·통계 화면과 같은 패턴).
 * 큰 그래프 + "AI 분석". AI 문장은 앱 전체에서 여기에만 나온다. 분석이 없으면 블록 자체를 숨긴다.
 */
export default function CardDetail() {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const base = useHomeData()
  const layout = loadLayout()
  const item = [...(layout?.items ?? []), ...DEFAULT_BLUEPRINT].find((it) => itemKey(it) === decodeURIComponent(key))
  const periods = item ? PERIODS[item.type] : undefined
  const [period, setPeriod] = useState<Period | undefined>(periods?.def)
  const data = period ? { ...base, period } : base
  if (!item) return <div className="app"><button className="backbtn" onClick={() => navigate('/')} aria-label={t('common.back')}>‹</button></div>
  const sizes = WIDGETS[item.type] as readonly WidgetSize[]
  const big = { ...item, size: sizes.includes('l') ? 'l' : sizes.includes('m') ? 'm' : 's' } as typeof item
  // 기록을 불러오기 전(빈 데이터)에는 그리지 않는다 — 빈 시계열로 그래프 좌표가 깨지지 않게
  const drawable = WIDGET_DEFS[big.type].ok(big, data)
  const sum = drawable ? WIDGET_DEFS[big.type].summary?.(big, data) ?? [] : []
  return (
    <div className="hw-detail">
      <div className="topbar">
        <button className="backbtn" onClick={() => navigate(-1)} aria-label={t('common.back')}>‹</button>
        <h1 style={{ margin: 0, fontSize: '1.3rem', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{WIDGET_DEFS[item.type].title(item, data)}</h1>
      </div>
      {periods && <div className="seg hw-periods" role="group" aria-label={t('hw.period.aria')}>{periods.options.map((p) => (
        <button key={p} type="button" className={`seg-item${p === period ? ' on' : ''}`} aria-pressed={p === period} onClick={() => setPeriod(p)}><span className="t">{t(`hw.period.${p}` as 'hw.period.3m')}</span></button>
      ))}</div>}
      {/* 기간을 바꾸면 다시 그린다(선 그리기·카운트업) */}
      <div key={period ?? 'all'} className="hw-grid hw-animate" style={{ gridTemplateColumns: '1fr' }}>{drawable && <CountUpContext.Provider value><WidgetCard item={big} data={data} hideHead /></CountUpContext.Provider>}</div>
      {base.loaded !== false && !drawable && <p className="small-muted hw-few">{t('hw.detail.few')}</p>}
      {sum.length > 0 && <div className="hw-sum">{sum.map((c) => <div key={c.label}><b className={c.warn ? 'warn' : undefined}>{c.v}</b><span>{c.label}</span></div>)}</div>}
      {item.analysis && (
        <section className="hw-ai" aria-label={t('hw.detail.ai')}>
          <div className="h"><span className="ai-tag">AI</span>{t('hw.detail.ai')}</div>
          <p>{item.analysis}</p>
          {layout && <div className="src">{t('hw.detail.basis', { date: shortMonthDay(layout.composedAt.slice(0, 10)) })}</div>}
        </section>
      )}
    </div>
  )
}
