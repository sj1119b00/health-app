import type { Routine, Session } from '../types'

// 루틴 없이 끝낸 운동이 자동으로 남기는 날짜 이름 루틴(Workout.tsx dateRoutineName: ko '{y}년 {m}월 {day}일 루틴', en '{date} Routine', 같은 날이면 ' (2)').
// 이름을 바꾸면 사용자가 고른 진짜 루틴으로 본다.
const AUTO_DATE_NAME = [/^\d{4}년 \d{1,2}월 \d{1,2}일 루틴( \(\d+\))?$/, /^[A-Z][a-z]{2} \d{1,2}, \d{4} Routine( \(\d+\))?$/] // i18n-ok 자동 이름 비교값
export const isAutoDateRoutine = (r: Routine): boolean => AUTO_DATE_NAME.some((re) => re.test(r.name))

/**
 * 다음 차례 루틴: 마지막으로 한 루틴의 다음(목록 순서대로 돌아감). 루틴 기록이 없으면 첫 루틴.
 * 자동 날짜 루틴은 순환에서 뺀다 — 자유 운동 하루가 분할 순서를 처음으로 되돌리거나 '다음 차례'가 되지 않게.
 */
export function nextRoutine(routines: Routine[], sessions: Session[]): Routine | undefined {
  const cycle = routines.filter((r) => !isAutoDateRoutine(r))
  if (!cycle.length) return undefined
  const last = sessions.filter((s) => cycle.some((r) => r.id === s.routineId)).reduce<Session | undefined>((a, s) => (!a || s.date > a.date ? s : a), undefined)
  const idx = last ? cycle.findIndex((r) => r.id === last.routineId) : -1
  return cycle[(idx + 1) % cycle.length]
}
