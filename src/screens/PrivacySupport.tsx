import { useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { MePanel, MeRow } from '../components/MeRows'
import { t } from '../i18n'

/** Bundled policy stays inside the app, including when offline or AI is unavailable. */
export default function PrivacySupport() {
  const [policy, setPolicy] = useState(false)
  const [support, setSupport] = useState(false)
  const entry = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={entry} type="button" className="me-row" aria-expanded={policy} onClick={() => setPolicy(v => !v)}>
      <span className="me-l"><span className="ell">{t('settings.privacy')}</span></span>
    </button>
    {policy && <MePanel>
      <button type="button" className="me-btn m-press" onClick={() => { setPolicy(false); entry.current?.focus() }}>{t('settings.policyBack')}</button>
      <iframe title={t('settings.privacy')} src={Capacitor.getPlatform() === 'ios' ? '/privacy-ios.html' : '/privacy.html'} style={{ width: '100%', height: '60vh', border: 0 }} />
    </MePanel>}
    <MeRow label={t('settings.support')} expanded={support} onClick={() => setSupport(v => !v)} />
    {support && <MePanel>
      <button type="button" className="me-btn m-press" onClick={() => setSupport(false)}>{t('settings.policyBack')}</button>
      <iframe title={t('settings.support')} src="/support.html" style={{ width: '100%', height: '60vh', border: 0 }} />
      <p>{t('settings.supportHint')}</p>
      <a href="mailto:sj1119b00@gmail.com">sj1119b00@gmail.com</a>
    </MePanel>}
  </>
}
