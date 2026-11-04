import { t } from '../i18n'
import './ai-consent.css'

/**
 * AI 첫 사용 안내(목업 01 첫 사용 안내). mode='info'면 설정 › "AI에 보내는 정보"로 같은 내용을 버튼 없이 보여준다.
 * 문구는 실제로 보내는 것(facts.ts·composePrompt·시작 추천 컨텍스트)과 맞춰야 한다 — 신체 정보는 이 세 기능에서 보내지 않는다.
 */
export default function AIConsentSheet({ mode, busy, onEnable, onClose }: { mode: 'ask' | 'info'; busy?: boolean; onEnable?: () => void; onClose: () => void }) {
  const rows: [string, string][] = [
    [t('aiConsent.sendK'), t('aiConsent.sendV')],
    [t('aiConsent.notK'), t('aiConsent.notV')],
    [t('aiConsent.whereK'), t('aiConsent.whereV')],
    [t('aiConsent.anytimeK'), t('aiConsent.anytimeV')],
  ]
  return (
    <div className="sheet-backdrop" onClick={() => { if (!busy) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t(mode === 'ask' ? 'aiConsent.title' : 'aiConsent.infoTitle')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ fontSize: '1.2rem', marginBottom: 6 }}>{t(mode === 'ask' ? 'aiConsent.title' : 'aiConsent.infoTitle')}</div>
        <p className="muted" style={{ margin: '0 0 16px', fontSize: '.86rem' }}>{t('aiConsent.sub')}</p>
        <dl className="aic-rows">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {mode === 'ask' ? <>
          <button className="primary block" disabled={busy} onClick={onEnable}>{busy ? t('aiConsent.connecting') : t('aiConsent.enable')}</button>
          <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }} disabled={busy} onClick={onClose}>{t('aiConsent.later')}</button>
        </> : <button className="ghost block" style={{ color: 'var(--muted)', fontWeight: 700 }} onClick={onClose}>{t('common.close')}</button>}
      </div>
    </div>
  )
}
