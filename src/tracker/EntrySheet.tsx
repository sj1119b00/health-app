import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { Sheet } from '../components/rd/ui'
import { showToast } from '../components/rd/toastBus'
import { EntryForm } from './EntryForm'
import { todayKey } from './format'
import { addEntry, getTracker, listEntries, updateEntry } from './store'
import { TrackerIcon } from './TrackerIcon'
import './tracker.css'

/**
 * 빠른 입력 시트(홈 카드·채팅 [지금 적기]). 하루 한 번 기록장은 오늘 기록이 있으면 그걸 고친다.
 * showOpen = "기록장 열기"(채팅 안에서는 화면을 떠나면 상담이 끝나므로 숨긴다).
 */
export function EntrySheet({ uid, closing, onClose, showOpen = true }: { uid: string; closing?: boolean; onClose: () => void; showOpen?: boolean }) {
  const navigate = useNavigate()
  const got = useLiveQuery(async () => { const tr = await getTracker(uid); return tr ? { tr, entries: await listEntries(uid) } : null }, [uid])
  if (got === undefined) return null
  if (!got || got.tr.archived) return (
    <Sheet closing={closing} onClose={onClose} label={t('rdt.notFound')}>
      <p className="rdh-sheet-desc">{t('rdt.notFound')}</p>
      <button type="button" className="rdh-btn-ghost nw" onClick={onClose}>{t('hw.menu.close')}</button>
    </Sheet>
  )
  const { tr, entries } = got
  const today = tr.entryMode === 'daily' ? entries.filter((e) => e.date === todayKey()).pop() : undefined
  const title = t(today ? 'rdt.sheet.titleEdit' : 'rdt.sheet.title', { name: tr.name })
  return (
    <Sheet closing={closing} onClose={onClose} label={title}>
      <div className="rdt-sheet-h">
        <span className="rdt-ic sm" aria-hidden="true"><TrackerIcon icon={tr.icon} size={17} /></span>
        <h2 className="rdh-sheet-title ell">{title}</h2>
        {showOpen && <button type="button" className="rdt-link nw" onClick={() => { onClose(); navigate(`/tracker/${tr.uid}`) }}>{t('rdt.sheet.open')}</button>}
      </div>
      <EntryForm tracker={tr} compact initial={today?.values} last={entries[entries.length - 1]?.values}
        submitLabel={today ? t('rdt.edit.save') : t('rdt.save')}
        onSubmit={async (values) => {
          if (today) await updateEntry(today.uid, values)
          else await addEntry(tr.uid, values)
          showToast(t('rdt.saved'))
          onClose()
        }} />
    </Sheet>
  )
}
