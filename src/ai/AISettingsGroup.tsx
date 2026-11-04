import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import type { Connection, Provider } from './controller'
import { loadCoach } from './storage'
import { enableAI, disableAI } from './aiSwitch'
import { coachError } from './copy'
import AIConsentSheet from './AIConsentSheet'
import { DEFAULT_BLUEPRINT } from '../home/blueprint'
import { saveLayout } from '../home/layoutStore'
import { appConfirm, appAlert } from '../lib/dialog'
import { RefreshIcon, ShieldIcon } from '../components/icons'
import { t } from '../i18n'
import './ai-consent.css'

/** 설정 › AI 그룹(목업 01 설정 프레임). 앱(지원 기기)에서만 보인다 — 웹·출시 잠금 빌드에선 그룹째 숨김. */
export default function AISettingsGroup({ provider = nativeProvider }: { provider?: Provider }) {
  const [conn, setConn] = useState<Connection | null>(null)
  const [consent, setConsent] = useState(() => loadCoach().consent)
  const [sheet, setSheet] = useState<'ask' | 'info' | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    const sync = () => { setConsent(loadCoach().consent); provider.getChatGPTConnection().then((c) => { if (alive) setConn(c) }).catch(() => { if (alive) setConn(null) }) }
    sync()
    window.addEventListener('gritset-coach', sync)
    return () => { alive = false; window.removeEventListener('gritset-coach', sync) }
  }, [provider])

  if (!conn?.supported) return null
  const linked = conn.connected && conn.planEnabled
  const sub = !consent ? t('aiSet.off') : linked ? t('aiSet.on') : t('aiSet.needLink')

  async function turnOn() {
    setBusy(true)
    try { setConn(await enableAI(provider)); setSheet(null) } catch (e) { setSheet(null); await appAlert(coachError(e)) } finally { setBusy(false); setConsent(loadCoach().consent) }
  }
  async function toggleLink() {
    if (conn?.connected) {
      if (!(await appConfirm(t('aiSet.unlinkQ'), { message: t('aiSet.unlinkMsg'), confirmText: t('aiSet.unlink'), danger: true }))) return
      await provider.disconnectChatGPT()
      setConn(await provider.getChatGPTConnection())
    } else if (!consent) setSheet('ask')
    else await turnOn()
  }
  async function resetLayout() {
    if (!(await appConfirm(t('aiSet.resetQ'), { message: t('aiSet.resetMsg'), confirmText: t('aiSet.resetCta') }))) return
    saveLayout({ items: DEFAULT_BLUEPRINT, composedAt: new Date().toISOString(), hidden: [], pinned: [] })
  }

  return (
    <>
      <div className="section-title">AI</div>
      <div className="menu-group">
        <button className="menurow" aria-pressed={consent} disabled={busy} onClick={() => { if (consent) { disableAI(); setConsent(false) } else setSheet('ask') }}>
          <span className="mr-icon aic-badge">AI</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('aiSet.title')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{sub}</span>
          </span>
          <span className={`switch${consent ? ' on' : ''}`} />
        </button>
        <button className="menurow" disabled={busy} onClick={() => void toggleLink()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><ShieldIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('aiSet.link')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{conn.connected ? (conn.account ? t('aiSet.linkedAs', { account: conn.account }) : t('aiSet.linked')) : t('aiSet.notLinked')}</span>
          </span>
          {conn.connected ? <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>{t('aiSet.unlink')}</span> : <span className="mr-chev">›</span>}
        </button>
        <button className="menurow" onClick={() => setSheet('info')}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><span aria-hidden="true" style={{ fontWeight: 900 }}>i</span></span>
          <span className="mr-label" style={{ flex: 1 }}>{t('aiSet.info')}</span>
          <span className="mr-chev">›</span>
        </button>
        <button className="menurow" onClick={() => void resetLayout()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><RefreshIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('aiSet.reset')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{t('aiSet.resetSub')}</span>
          </span>
        </button>
      </div>
      {sheet && <AIConsentSheet mode={sheet} busy={busy} onEnable={() => void turnOn()} onClose={() => setSheet(null)} />}
    </>
  )
}
