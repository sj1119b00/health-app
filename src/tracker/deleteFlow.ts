import { t } from '../i18n'
import { appConfirm } from '../lib/dialog'
import { showToast } from '../components/rd/toastBus'
import { deleteTracker, listEntries } from './store'

/** 기록장 완전 삭제: 적은 기록 수를 알려 확인받은 뒤에만 지운다. 지웠으면 true. */
export async function confirmDeleteTracker(tr: { uid: string; name: string }): Promise<boolean> {
  const n = (await listEntries(tr.uid)).length
  const ok = await appConfirm(t('rdt.delete.title', { name: tr.name }), { message: n ? t('rdt.delete.msg', { n }) : t('rdt.delete.msgEmpty'), confirmText: t('rdt.menu.delete'), danger: true })
  if (!ok) return false
  await deleteTracker(tr.uid)
  showToast(t('rdt.trackerDeleted'))
  return true
}
