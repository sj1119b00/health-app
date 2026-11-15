import type { Routine, Session } from '../types'

/** 다음 차례 루틴: 마지막으로 한 루틴의 다음(목록 순서대로 돌아감). 루틴 기록이 없으면 첫 루틴. */
export function nextRoutine(routines: Routine[], sessions: Session[]): Routine | undefined {
  if (!routines.length) return undefined
  const last = sessions.filter((s) => routines.some((r) => r.id === s.routineId)).reduce<Session | undefined>((a, s) => (!a || s.date > a.date ? s : a), undefined)
  const idx = last ? routines.findIndex((r) => r.id === last.routineId) : -1
  return routines[(idx + 1) % routines.length]
}
