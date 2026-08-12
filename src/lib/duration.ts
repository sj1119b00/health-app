import { tn } from '../i18n'

/** 운동 시간 표시 헬퍼. startedAt~현재 또는 durationSec(초)를 사람이 읽는 형태로. */

/** 완료 화면·기록 상세용. 분 단위로 내림. 1분 미만은 "0분". 예: 2280 → "38분". */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return tn('duration.minutes', Math.floor(s / 60))
}

/** 상단바 실시간 경과 시간. 1시간 미만 "m:ss", 이상은 "h:mm:ss". 예: 1471 → "24:31". */
export function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`
  return `${m}:${ss}`
}
