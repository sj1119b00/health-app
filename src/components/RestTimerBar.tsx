import { t } from '../i18n'
import '../styles/rd-workout.css'

interface Props {
  secondsLeft: number
  /** 이번 휴식 총 시간(초). 0이면 링은 비운다. */
  total: number
  /** 방금 끝낸 세트("백스쿼트 100kg × 6회"). 모르면(앱 재시작 복원 등) 생략. */
  lastDone?: string
  /** 다음에 할 세트 미리보기("다음 백스쿼트 · 100kg × 6회") 또는 마지막 세트 안내. */
  next?: string
  onAddTime: () => void
  onSkip: () => void
}

const REST_C = 175.9 // 2π·28
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** 세트 사이 휴식(캔버스 아래 떠 있는 바): 남은 시간 고리 · 방금 한 세트 · 큰 m:ss · 다음 세트 · +30초 · 건너뛰기 */
export default function RestTimerBar({ secondsLeft, total, lastDone, next, onAddTime, onSkip }: Props) {
  const frac = total > 0 ? Math.min(1, secondsLeft / total) : 0
  return (
    <div className="rdw-rest" role="timer" data-tour="rest-bar" aria-label={t('rdw.rest.aria')}>
      <svg width="46" height="46" viewBox="0 0 66 66" aria-hidden>
        <circle cx="33" cy="33" r="28" fill="none" stroke="#eef2f7" strokeWidth="7" />
        <circle className="rdw-rest-arc" cx="33" cy="33" r="28" fill="none" stroke="#2563eb" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={REST_C} strokeDashoffset={(REST_C * (1 - frac)).toFixed(1)} transform="rotate(-90 33 33)" />
      </svg>
      <div className="rdw-col">
        <span className="ell rdw-rest-l">{lastDone ? t('rdw.rest.titleJust', { v: lastDone }) : t('rdw.rest.title')}</span>
        <span className="num nw rdw-rest-t">{mmss(secondsLeft)}</span>
        {next && <span className="ell rdw-rest-n">{next}</span>}
      </div>
      <button type="button" className="rdw-rest-add m-press nw" aria-label={t('rdw.rest.add30Aria')} onClick={onAddTime}>{t('rest.add30')}</button>
      <button type="button" className="rdw-rest-skip m-press nw" onClick={onSkip}>{t('rest.skip')}</button>
    </div>
  )
}

/** 휴식이 끝나는 순간 3.5초 동안: 파랗게 숨쉬는 "휴식 끝! · 다음 … · 시작" */
export function RestOverBanner({ next, onStart }: { next?: string; onStart: () => void }) {
  return (
    <div className="rdw-restover" role="status">
      <span className="rdw-col">
        <b className="nw rdw-restover-t">{t('rdw.restOver.title')}</b>
        {next && <span className="ell rdw-restover-n">{next}</span>}
      </span>
      <button type="button" className="rdw-restover-go m-press nw" onClick={onStart}>{t('rdw.restOver.start')}</button>
    </div>
  )
}
