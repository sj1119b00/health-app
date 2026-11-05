import { createPortal } from 'react-dom'
import { Sheet } from '../components/rd/ui'
import { t } from '../i18n'
import './ai-consent.css'

/**
 * AI 동의 시트(캔버스 AIConnect.dc.html "ChatGPT로 연결해요").
 * mode='ask' 홈 첫 안내 · 'connect' 나 탭 연결하기 · 'info' 나 › "AI에 보내는 정보"(버튼 없이 같은 내용).
 * 문구는 실제로 보내는 것(facts.ts collectAgentContext·collectBody → 홈 구성·루틴 변경·시작 추천)과 맞춰야 한다 —
 * 2026-11-05부터 적어 둔 신체 정보(있을 때만)도 보낸다.
 * 화면 전환 중 transform 안에서 fixed가 깨지지 않게 body로 포털한다.
 */
export default function AIConsentSheet({ mode, busy, closing, onEnable, onClose }: { mode: 'ask' | 'connect' | 'info'; busy?: boolean; closing?: boolean; onEnable?: () => void; onClose: () => void }) {
  const rows: [string, string][] = [
    [t('aiConsent.sendK'), t('aiConsent.sendV')],
    [t('aiConsent.notK'), t('aiConsent.notV')],
    [t('aiConsent.whereK'), t('aiConsent.whereV')],
    [t('aiConsent.anytimeK'), t('aiConsent.anytimeV')],
  ]
  const title = mode === 'connect' ? t('rdm.sheet.title') : t(mode === 'ask' ? 'aiConsent.title' : 'aiConsent.infoTitle')
  const sub = mode === 'connect' ? t('rdm.sheet.sub') : t('aiConsent.sub')
  return createPortal(
    <Sheet label={title} closing={closing} onClose={() => { if (!busy) onClose() }} className="aic-sheet">
      <h2 className="aic-sh-title">{title}</h2>
      <p className="aic-sh-sub">{sub}</p>
      <dl className="aic-box">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {mode === 'info'
        ? <button type="button" className="aic-later" onClick={onClose}>{t('common.close')}</button>
        : <>
          <button type="button" className="aic-primary m-press" disabled={busy} onClick={onEnable}>
            {busy ? t('aiConsent.connecting') : mode === 'connect' ? t('rdm.sheet.cta') : t('aiConsent.enable')}
          </button>
          <button type="button" className="aic-later" disabled={busy} onClick={onClose}>{mode === 'connect' ? t('rdm.sheet.later') : t('aiConsent.later')}</button>
        </>}
    </Sheet>,
    document.body,
  )
}
