import { useEffect, useRef, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import type { Connection, Provider } from './controller'
import { loadCoach } from './storage'
import { enableAI, disableAI } from './aiSwitch'
import { coachError } from './copy'
import AIConsentSheet from './AIConsentSheet'
import { AI_ERROR_EVENT, loadAIError } from './lastError'
import { shortMonthDay } from '../lib/dateFmt'
import { DEFAULT_BLUEPRINT } from '../home/blueprint'
import { saveLayout } from '../home/layoutStore'
import { appConfirm, appAlert } from '../lib/dialog'
import { RefreshIcon, ShieldIcon } from '../components/icons'
import { t } from '../i18n'
import './ai-consent.css'

/** 설정 › AI 그룹(목업 01 설정 프레임). 앱(지원 기기)에서만 보인다 — 웹·출시 잠금 빌드에선 그룹째 숨김. */
export default function AISettingsGroup({ provider = nativeProvider }: { provider?: Provider }) {
  const [conn, setConn] = useState<Connection | null>(null)
  // 상태 확인 자체가 실패하면(저장된 연결이 깨짐 등) 그룹을 숨기지 않고 원인과 초기화를 보여 준다
  const [connError, setConnError] = useState<string | null>(null)
  const [consent, setConsent] = useState(() => loadCoach().consent)
  const [sheet, setSheet] = useState<'ask' | 'info' | null>(null)
  const [busy, setBusy] = useState(false)
  const [lastError, setLastError] = useState(loadAIError)

  useEffect(() => {
    let alive = true
    const sync = () => { setConsent(loadCoach().consent); provider.getChatGPTConnection().then((c) => { if (alive) { setConn(c); setConnError(null) } }).catch((e) => { if (alive) { setConn({ supported: true, connected: false, planEnabled: false }); setConnError(e instanceof Error ? e.message : String(e)) } }) }
    sync()
    const onError = () => setLastError(loadAIError())
    window.addEventListener('gritset-coach', sync)
    window.addEventListener(AI_ERROR_EVENT, onError)
    return () => { alive = false; window.removeEventListener('gritset-coach', sync); window.removeEventListener(AI_ERROR_EVENT, onError) }
  }, [provider])

  // 루틴 변경의 "AI 연결하기"로 들어오면(라우터 state.focus='ai') AI 항목까지 내려 준다
  const headRef = useRef<HTMLDivElement>(null)
  const supported = !!conn?.supported
  useEffect(() => {
    const focus = (window.history.state as { usr?: { focus?: string } } | null)?.usr?.focus
    if (supported && focus === 'ai') headRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [supported])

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
  async function resetLink() {
    if (!(await appConfirm(t('aiSet.resetLinkQ'), { message: t('aiSet.resetLinkMsg'), confirmText: t('aiSet.resetLink'), danger: true }))) return
    await provider.resetChatGPT?.()
    try { setConn(await provider.getChatGPTConnection()); setConnError(null) } catch (e) { setConnError(e instanceof Error ? e.message : String(e)) }
  }
  async function resetLayout() {
    if (!(await appConfirm(t('aiSet.resetQ'), { message: t('aiSet.resetMsg'), confirmText: t('aiSet.resetCta') }))) return
    saveLayout({ items: DEFAULT_BLUEPRINT, composedAt: new Date().toISOString(), hidden: [], pinned: [] })
  }

  return (
    <>
      <div className="section-title" ref={headRef} style={{ scrollMarginTop: 12 }}>AI</div>
      <div className="menu-group">
        <button className="menurow" aria-pressed={consent} disabled={busy} onClick={() => { if (consent) { disableAI(); setConsent(false) } else setSheet('ask') }}>
          <span className="mr-icon aic-badge">AI</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('aiSet.title')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{sub}</span>
          </span>
          <span className={`switch${consent ? ' on' : ''}`} />
        </button>
        {connError && (
          <div className="aic-error" role="alert">
            <b>{t('aiSet.connError')}</b>
            <span>{connError}</span>
          </div>
        )}
        {consent && lastError && (
          <div className="aic-error" role="status">
            <b>{t('aiSet.lastError', { where: t(`aiSet.where.${lastError.where}` as 'aiSet.where.home'), date: shortMonthDay(lastError.at.slice(0, 10)), time: lastError.at.slice(11, 16) })}</b>
            <span>{coachError(new Error(lastError.code))}</span>
          </div>
        )}
        {(consent || conn.connected) && <button className="menurow" disabled={busy} onClick={() => void toggleLink()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><ShieldIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('aiSet.link')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{conn.connected ? (conn.account ? t('aiSet.linkedAs', { account: conn.account }) : t('aiSet.linked')) : t('aiSet.notLinked')}</span>
          </span>
          {conn.connected ? <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>{t('aiSet.unlink')}</span> : <span className="mr-chev">›</span>}
        </button>}
        {(connError || conn.connected) && <button className="menurow" disabled={busy} onClick={() => void resetLink()}>
          <span className="mr-icon" style={{ background: 'var(--surface-50)', color: 'var(--slate-600)' }}><RefreshIcon /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="mr-label">{t('aiSet.resetLink')}</span>
            <span className="mr-sub" style={{ display: 'block' }}>{t('aiSet.resetLinkSub')}</span>
          </span>
        </button>}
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
