import { t, type MsgKey } from '../i18n'
import { Loader } from '../components/rd/Loader'
import { loaderName, LOADER_COUNT } from '../components/rd/loaderPick'

/** 20초부터 "평소보다 오래 걸려요"(캔버스 Motion.dc.html 시간 기준). 60초 실패는 AgentService의 기존 제한 시간 그대로. */
export const SLOW_AT = 20
const TIPS: MsgKey[] = ['rdo.tip.0', 'rdo.tip.1', 'rdo.tip.2', 'rdo.tip.3', 'rdo.tip.4']

/**
 * AI 대기 무대(캔버스 AICoach.dc.html isWait): 실제 경과 초 + 운동 장면 하나 + 5초마다 바뀌는 팁 한 줄.
 * 진행 막대는 없다(실제 진행률을 모르니까). 버튼은 처음부터 누를 수 있다.
 */
export function AIWaitStage({ label, elapsed, loader, slow, onKeep, onCancel }: {
  label: string; elapsed: number; loader: number; slow: boolean; onKeep: () => void; onCancel: () => void
}) {
  const tip = Math.floor(elapsed / 5) % TIPS.length
  return (
    <div className="rdo-wait" aria-busy="true">
      <div className="rdo-stage">
        <div className="rdo-scan" aria-hidden><div /></div>
        <div className="rdo-stage-top">
          <span className="ell">{label}</span>
          <span className="num nw rdo-sec">{t('rdo.wait.sec', { n: elapsed })}</span>
        </div>
        <Loader kind={loader} />
        <span className="nw rdo-ldname">{t('rdo.wait.loader', { name: loaderName(loader), n: loader + 1, total: LOADER_COUNT })}</span>
        <p key={tip} className="rdo-tip"><span className="nw rdo-tip-k">{t('rdo.tip')}</span>{t(TIPS[tip])}</p>
      </div>
      {slow ? (
        <div className="rdo-slow" role="status">
          <b>{t('rdo.slow.title')}</b>
          <span>{t('rdo.slow.msg')}</span>
          <div className="rdo-two">
            <button type="button" className="rdo-btn line m-press" onClick={onKeep}>{t('rdo.keepWaiting')}</button>
            <button type="button" className="rdo-btn navy m-press" onClick={onCancel}>{t('rdo.cancel')}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="rdo-cancel m-press" onClick={onCancel}>{t('rdo.cancel')}</button>
      )}
    </div>
  )
}
