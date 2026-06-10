// 기록 달력용 날짜 계산. 모두 기기 로컬 시간대 기준.

export interface CalendarCell {
  day: number
  dateKey: string
}

/** 로컬 기준 YYYY-MM-DD */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 세션의 ISO 날짜(UTC 포함)를 로컬 날짜 키로 */
export function sessionDateKey(iso: string): string {
  return dateKey(new Date(iso))
}

/**
 * 해당 월의 달력 칸 목록. 1일의 요일만큼 앞을 null로 채워서
 * 일요일 시작 7열 그리드에 바로 얹을 수 있게 한다.
 */
export function monthCells(year: number, month0: number): (CalendarCell | null)[] {
  const startPad = new Date(year, month0, 1).getDay()
  const daysInMonth = new Date(year, month0 + 1, 0).getDate()
  const cells: (CalendarCell | null)[] = Array<null>(startPad).fill(null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, dateKey: dateKey(new Date(year, month0, d)) })
  }
  return cells
}
