import { useState } from 'react'
import { t } from '../i18n'
import { useClosable } from '../components/rd/hooks'
import { EntrySheet } from './EntrySheet'
import { fmtNum, primaryField, todayKey, withUnit } from './format'
import { fieldStats } from './summary'
import { TrackerIcon } from './TrackerIcon'
import type { TrackerView } from './useTrackerViews'
import './tracker.css'

/** 홈 기록장 카드 하나: 오늘 값(한 주 목표면 최근 7일 합) / 목표 + 막대. preview = 채팅 제안 속 미리보기(누를 수 없음) */
export function TrackerCard({ view, onOpen, preview = false }: { view: TrackerView; onOpen?: () => void; preview?: boolean }) {
  const { tr, entries } = view
  const pf = primaryField(tr)
  const g = tr.goal && pf?.key === tr.goal.key ? tr.goal : undefined
  const st = pf ? fieldStats(tr, entries, pf.key, new Date()) : undefined
  const cur = g?.per === 'week' ? st?.sum7 : st?.today
  const todays = entries.filter((e) => e.date === todayKey()).length
  const big = pf && pf.type !== 'check' ? (cur !== undefined ? fmtNum(cur, pf.decimals) : g ? '0' : '—') : String(todays)
  const unit = g ? `/ ${withUnit(g.lo, pf)}` : pf && pf.type === 'number' ? pf.unit ?? '' : ''
  const sub = g?.per === 'week' ? t('rdt.card.week') : todays ? (tr.entryMode === 'multi' ? t('rdt.card.count', { n: todays }) : t('rdt.today')) : t('rdt.card.none')
  const body = (
    <>
      <span className="rdt-cardx-h"><TrackerIcon icon={tr.icon} size={16} /><b className="ell">{tr.name}</b></span>
      <span className="rdt-cardx-v nw">{big}{unit && <span>{unit}</span>}</span>
      {g && <span className="rdt-cardx-bar"><i style={{ width: `${Math.min(100, Math.round(((cur ?? 0) / g.lo) * 100))}%` }} /></span>}
      <span className="rdt-cardx-s ell">{sub}</span>
      <span className="rdt-cardx-plus" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M5 12h14M12 5v14" /></svg></span>
    </>
  )
  if (preview) return <div className="rdt-cardx preview" aria-hidden="true">{body}</div>
  return <button type="button" className="rdt-cardx m-press" aria-label={t('rdt.card.aria', { name: tr.name, v: `${big}${unit ? ` ${unit}` : ''}` })} onClick={onOpen}>{body}</button>
}

/** 홈 기록장 카드 줄(스펙 17.5): 기록장마다 하나, 위젯 격자 위 고정 줄. 누르면 빠른 입력 시트. */
export function TrackerCards({ views }: { views: TrackerView[] }) {
  const sheet = useClosable()
  const [uid, setUid] = useState<string | null>(null)
  if (!views.length) return null
  return (
    <>
      <div className={`rdt-cards${views.length === 1 ? ' one' : ''}`}>
        {views.map((v) => <TrackerCard key={v.tr.uid} view={v} onOpen={() => { setUid(v.tr.uid); sheet.show() }} />)}
      </div>
      {sheet.open && uid && <EntrySheet uid={uid} closing={sheet.closing} onClose={() => sheet.hide()} />}
    </>
  )
}
