import { useLiveQuery } from 'dexie-react-hooks'
import { listEntries, listTrackers } from './store'
import { dayKeys } from './summary'
import type { Tracker, TrackerEntry } from './types'

export interface TrackerView { tr: Tracker; entries: TrackerEntry[] }

/** 기록장과 기록(실시간). days = 최근 며칠치만(홈 카드), 없으면 전부(목록의 마지막 기록 날짜) */
export function useTrackerViews(opts: { archived?: boolean; days?: number } = {}): TrackerView[] {
  const { archived = false, days } = opts
  return useLiveQuery(async () => {
    const since = days ? dayKeys(new Date(), days)[0] : undefined
    const list = await listTrackers({ archived })
    return Promise.all(list.map(async (tr) => ({ tr, entries: await listEntries(tr.uid, since) })))
  }, [archived, days], [] as TrackerView[])
}
