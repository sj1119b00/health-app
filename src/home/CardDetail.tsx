import { useNavigate, useParams } from 'react-router-dom'
import { t } from '../i18n'
import { shortMonthDay } from '../lib/dateFmt'
import { DEFAULT_BLUEPRINT, WIDGETS, itemKey, type WidgetSize } from './blueprint'
import { loadLayout } from './layoutStore'
import { WIDGET_DEFS } from './widgets'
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
  const data = useHomeData()
  const layout = loadLayout()
  const item = [...(layout?.items ?? []), ...DEFAULT_BLUEPRINT].find((it) => itemKey(it) === decodeURIComponent(key))
  if (!item) return <div className="app"><button className="backbtn" onClick={() => navigate('/')} aria-label={t('common.back')}>‹</button></div>
  const sizes = WIDGETS[item.type] as readonly WidgetSize[]
  const big = { ...item, size: sizes.includes('l') ? 'l' : sizes.includes('m') ? 'm' : 's' } as typeof item
  // 기록을 불러오기 전(빈 데이터)에는 그리지 않는다 — 빈 시계열로 그래프 좌표가 깨지지 않게
  const drawable = WIDGET_DEFS[big.type].ok(big, data)
  return (
    <div className="hw-detail">
      <div className="topbar">
        <button className="backbtn" onClick={() => navigate(-1)} aria-label={t('common.back')}>‹</button>
        <h1 style={{ margin: 0, fontSize: '1.3rem', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{WIDGET_DEFS[item.type].title(item, data)}</h1>
      </div>
      <div className="hw-grid hw-animate" style={{ gridTemplateColumns: '1fr' }}>{drawable && <CountUpContext.Provider value><WidgetCard item={big} data={data} hideHead /></CountUpContext.Provider>}</div>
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
