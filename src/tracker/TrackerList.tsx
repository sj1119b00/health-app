import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { showToast } from '../components/rd/toastBus'
import { confirmDeleteTracker } from './deleteFlow'
import { summaryLine } from './format'
import { unarchiveTracker } from './store'
import { TrackerIcon } from './TrackerIcon'
import { useTrackerViews, type TrackerView } from './useTrackerViews'
import './tracker.css'

const Chevron = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>

/** 기록 탭 › 기록장: 내 기록장 목록과 보관함(되살리기). 기록장은 AI 상담에서 말로 만든다. */
export function TrackerList({ ai }: { ai: boolean }) {
  const navigate = useNavigate()
  const active = useTrackerViews()
  const archived = useTrackerViews({ archived: true })
  const [showArchive, setShowArchive] = useState(false)
  const now = new Date()
  const row = (v: TrackerView) => (
    <button key={v.tr.uid} type="button" className="rdt-lrow m-press" onClick={() => navigate(`/tracker/${v.tr.uid}`)}>
      <span className={`rdt-ic${v.tr.archived ? ' grey' : ''}`} aria-hidden="true"><TrackerIcon icon={v.tr.icon} size={19} /></span>
      <span className="rdt-lrow-b"><b className="ell">{v.tr.name}</b><span className="ell">{summaryLine(v.tr, v.entries, now)}</span></span>
      <Chevron />
    </button>
  )
  async function restore(uid: string) {
    try { await unarchiveTracker(uid); showToast(t('rdt.restored')) } catch { showToast(t('rdt.full')) }
  }

  if (showArchive) return (
    <div className="rdt-list">
      <button type="button" className="rdt-link back nw" onClick={() => setShowArchive(false)}>‹ {t('rdt.list.backToList')}</button>
      <b className="rdt-list-t">{t('rdt.list.archiveTitle')}</b>
      {archived.map((v) => (
        <div key={v.tr.uid} className="rdt-lrow arch">
          <span className="rdt-ic grey" aria-hidden="true"><TrackerIcon icon={v.tr.icon} size={19} /></span>
          <span className="rdt-lrow-b"><b className="ell">{v.tr.name}</b><span className="ell">{summaryLine(v.tr, v.entries, now)}</span></span>
          <span className="rdt-lrow-acts">
            <button type="button" className="rdh-btn-soft m-press nw" onClick={() => void restore(v.tr.uid)}>{t('rdt.restore')}</button>
            <button type="button" className="rdh-btn-soft danger m-press nw" onClick={() => void confirmDeleteTracker(v.tr)}>{t('rdt.menu.delete')}</button>
          </span>
        </div>
      ))}
    </div>
  )
  return (
    <div className="rdt-list">
      {active.map(row)}
      {!active.length && (
        <div className="rdt-emptybox">
          <b>{t('rdt.list.empty')}</b>
          <span>{t('rdt.list.hint')}</span>
          {ai && <button type="button" className="rdt-btn blue m-press" onClick={() => navigate('/ai-chat')}>{t('rdt.list.openChat')}</button>}
        </div>
      )}
      {archived.length > 0 && <button type="button" className="rdt-arch-row m-press nw" onClick={() => setShowArchive(true)}>{t('rdt.list.archive', { n: archived.length })}<Chevron /></button>}
      {active.length > 0 && <span className="rdt-muted rdt-list-hint">{t('rdt.list.hint')}</span>}
    </div>
  )
}
