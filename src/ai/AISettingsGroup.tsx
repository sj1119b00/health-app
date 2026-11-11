import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import * as nativeProvider from '../lib/chatgptNative'
import type { Connection, Provider } from './controller'
import { loadCoach } from './storage'
import { enableAI, disableAI } from './aiSwitch'
import { accountEmail, coachError, connectionReason } from './copy'
import AIConsentSheet from './AIConsentSheet'
import { AI_ERROR_EVENT, loadAIError } from './lastError'
import { shortMonthDay } from '../lib/dateFmt'
import { defaultLayout } from '../home/blueprint'
import { saveLayout } from '../home/layoutStore'
import { appConfirm } from '../lib/dialog'
import { clearAIRecords } from '../chat/store'
import { showToast as showGlobalToast } from '../components/rd/toastBus'
import { StatusChip, Switch, type ChipKind } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'
import { MeGroup, MeRow } from '../components/MeRows'
import { t } from '../i18n'
import './ai-consent.css'

type Phase = 'off' | 'busy' | 'on' | 'fail'
/** 연결 중 단계: 로그인 창에서 기다림 → 로그인 확인(모델 목록·플랜). 시각은 실제 경과 초를 재는 기준점. */
type Run = { step: 'login' | 'check'; t0: number; t1: number }

const CHIP: Record<Phase, ChipKind> = { off: 'off', busy: 'busy', on: 'ok', fail: 'fail' }
const TOAST_MS = 4000

/**
 * 나 탭의 AI 부분(캔버스 AIConnect.dc.html): 제목 줄 상태 칩 + ChatGPT 연결 카드 + (children = 다른 설정 묶음) + AI 묶음.
 * 앱(지원 기기)에서만 보인다 — 웹·출시 잠금 빌드에선 칩·카드·AI 묶음을 모두 숨기고 heading·children만 그린다.
 */
export default function AISettingsGroup({ provider = nativeProvider, heading, children }: { provider?: Provider; heading?: ReactNode; children?: ReactNode }) {
  const navigate = useNavigate()
  const [conn, setConn] = useState<Connection | null>(null)
  // 상태 확인 자체가 실패하면(저장된 연결이 깨짐 등) 숨기지 않고 원인과 초기화를 보여 준다
  const [connError, setConnError] = useState<string | null>(null)
  const [consent, setConsent] = useState(() => loadCoach().consent)
  const [sheet, setSheet] = useState<'connect' | 'info' | null>(null)
  const sheetMotion = useClosable()
  const [run, setRun] = useState<Run | null>(null)
  const [failMsg, setFailMsg] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [toast, setToast] = useState(false)
  const [lastError, setLastError] = useState(loadAIError)
  const attempt = useRef(0) // 연결 취소 = 진행 중 시도의 결과를 화면에 반영하지 않음
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    let alive = true
    const sync = () => { setConsent(loadCoach().consent); provider.getChatGPTConnection().then((c) => { if (alive) { setConn(c); setConnError(null) } }).catch((e) => { if (alive) { setConn({ supported: true, connected: false, planEnabled: false }); setConnError(e instanceof Error ? e.message : String(e)) } }) }
    sync()
    const onError = () => setLastError(loadAIError())
    window.addEventListener('gritset-coach', sync)
    window.addEventListener(AI_ERROR_EVENT, onError)
    return () => { alive = false; window.removeEventListener('gritset-coach', sync); window.removeEventListener(AI_ERROR_EVENT, onError) }
  }, [provider])

  // 연결 중에는 단계 옆 초를 실제로 센다
  useEffect(() => {
    if (!run) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [run])
  useEffect(() => () => { clearTimeout(toastTimer.current); attempt.current++ }, [])
  // 루틴 변경의 "AI 연결하기"로 들어오면(라우터 state.focus='ai') 연결 카드까지 내려 준다(main #12)
  const cardRef = useRef<HTMLElement>(null)
  const supported = !!conn?.supported
  useEffect(() => {
    const focus = (window.history.state as { usr?: { focus?: string } } | null)?.usr?.focus
    if (supported && focus === 'ai') cardRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [supported])

  if (!conn?.supported) return heading || children ? <>{heading && <div className="me-head">{heading}</div>}{children}</> : null
  const linked = conn.connected && conn.planEnabled
  // 연결은 됐는데 구독 플랜을 확인하지 못한 경우도 실패로 보여 준다(조용히 "꺼짐"으로 두지 않음)
  const planIssue = consent && conn.connected && !conn.planEnabled ? connectionReason(conn) : null
  const phase: Phase = run ? 'busy' : consent && linked ? 'on' : failMsg || connError || planIssue ? 'fail' : 'off'
  const line = phase === 'busy' ? t(run!.step === 'login' ? 'rdm.line.login' : 'rdm.line.check')
    : phase === 'on' ? t('rdm.line.on')
    : phase === 'fail' ? t('rdm.line.fail')
    : consent ? t('aiSet.needLink') : t('rdm.line.off')

  function showToast() {
    clearTimeout(toastTimer.current)
    setToast(true)
    toastTimer.current = setTimeout(() => setToast(false), TOAST_MS)
  }

  async function connect() {
    const my = ++attempt.current
    const live = () => attempt.current === my
    setFailMsg(null)
    const t0 = Date.now()
    setNow(t0)
    setRun({ step: 'login', t0, t1: t0 })
    const toCheck = () => { if (live()) setRun((r) => (r && r.step === 'login' ? { ...r, step: 'check', t1: Date.now() } : r)) }
    // enableAI 흐름은 그대로 두고, 브리지 호출만 지켜봐서 실제 단계·시각을 잰다
    const tracked: Provider = {
      ...provider,
      getChatGPTConnection: async () => { const c = await provider.getChatGPTConnection(); if (c.connected) toCheck(); return c },
      connectChatGPT: async () => { const c = await provider.connectChatGPT(); toCheck(); return c },
    }
    try {
      const c = await enableAI(tracked)
      setConn(c) // 취소했더라도 실제 연결 상태는 반영한다(알림·실패 표시는 안 함)
      if (!live()) return
      setConnError(null)
      if (c.connected && c.planEnabled) showToast()
      else setFailMsg(connectionReason(c))
    } catch (e) {
      if (live()) setFailMsg(coachError(e))
    } finally {
      if (live()) setRun(null)
      setConsent(loadCoach().consent)
    }
  }
  function cancel() {
    attempt.current++
    setRun(null)
  }
  function openSheet(kind: 'connect' | 'info') { setSheet(kind); sheetMotion.show() }
  function closeSheet() { sheetMotion.hide(() => setSheet(null)) }
  function startFromSheet() { setSheet(null); void connect() }
  // 연결하기: 아직 동의 전이면 동의 시트부터, 동의했으면 바로 로그인
  function onConnect() { if (!consent) openSheet('connect'); else void connect() }

  async function unlink() {
    if (!(await appConfirm(t('aiSet.unlinkQ'), { message: t('aiSet.unlinkMsg'), confirmText: t('aiSet.unlink'), danger: true }))) return
    setToast(false)
    await provider.disconnectChatGPT()
    setConn(await provider.getChatGPTConnection())
  }
  async function resetLink() {
    if (!(await appConfirm(t('aiSet.resetLinkQ'), { message: t('aiSet.resetLinkMsg'), confirmText: t('aiSet.resetLink'), danger: true }))) return
    await provider.resetChatGPT?.()
    setFailMsg(null)
    try { setConn(await provider.getChatGPTConnection()); setConnError(null) } catch (e) { setConnError(e instanceof Error ? e.message : String(e)) }
  }
  async function resetLayout() {
    if (!(await appConfirm(t('aiSet.resetQ'), { message: t('aiSet.resetMsg'), confirmText: t('aiSet.resetCta') }))) return
    saveLayout(defaultLayout(new Date()))
  }
  function toggleAI(on: boolean) {
    if (!on) { disableAI(); setConsent(false); setFailMsg(null) } else openSheet('connect')
  }

  const sec = (from: number) => t('rdm.sec', { n: Math.max(0, Math.floor((now - from) / 1000)) })
  const steps = run && [
    { label: t('rdm.step.open'), state: 'done', time: '' },
    { label: t('rdm.step.login'), state: run.step === 'login' ? 'cur' : 'done', time: run.step === 'login' ? sec(run.t0) : '' },
    { label: t('rdm.step.check'), state: run.step === 'check' ? 'cur' : 'todo', time: run.step === 'check' ? sec(run.t1) : '' },
  ]
  // 켜 두었는데 아직 연결 전이면 "AI 꺼짐"이 아니라 "연결 안 됨"(회색)
  const chipLabel = t(phase === 'busy' ? 'rdm.chip.busy' : phase === 'on' ? 'rdm.chip.on' : phase === 'fail' || consent ? 'rdm.chip.fail' : 'rdm.chip.off')
  const failTitle = failMsg ?? (connError ? t('aiSet.connError') : planIssue)
  const failDetail = !failMsg && connError ? connError : null

  async function clearChats() {
    if (!(await appConfirm(t('rdc.set.clearConfirm'), { message: t('rdc.set.clearMsg'), confirmText: t('rdc.set.clearCta'), danger: true }))) return
    await clearAIRecords()
    showGlobalToast(t('rdc.set.cleared'))
  }

  return (
    <>
      <div className="me-head">{heading}<StatusChip kind={CHIP[phase]} label={chipLabel} /></div>

      <section ref={cardRef} className="aic-card m-rise" style={{ '--d': '50ms', scrollMarginTop: 12 } as CSSProperties} aria-label={t('aiSet.link')}>
        <div className="aic-top">
          <span className="aic-logo nw" aria-hidden>AI</span>
          <div className="aic-name">
            <b className="ell">{t('aiSet.link')}</b>
            <span className={`aic-line ${phase}`}>{line}</span>
          </div>
          {phase === 'busy' && (
            <svg className="aic-spin" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="#e6eaf0" strokeWidth="3" /><path d="M12 3a9 9 0 0 1 9 9" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" /></svg>
          )}
          {phase === 'on' && (
            <span className="aic-ok m-pop" aria-hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
          )}
        </div>

        {steps && (
          <ol className="aic-steps" aria-live="polite">
            {steps.map((s) => (
              <li key={s.label} className={s.state} aria-current={s.state === 'cur' ? 'step' : undefined}>
                <span className="aic-dot" aria-hidden />
                <span className="aic-st-l ell">{s.label}</span>
                {s.time && <span className="aic-st-t num nw">{s.time}</span>}
              </li>
            ))}
          </ol>
        )}

        {phase === 'fail' && failTitle && (
          <div className="aic-fail" role="alert">
            <b>{failTitle}</b>
            {failDetail && <span>{failDetail}</span>}
            <span>{t('rdm.fail.keep')}</span>
          </div>
        )}

        {(phase === 'off' || phase === 'fail') && (
          <button type="button" className="aic-primary m-press nw" onClick={onConnect}>{phase === 'fail' ? t('rdm.reconnect') : t('rdm.connect')}</button>
        )}
        {phase === 'busy' && <button type="button" className="aic-ghost m-press nw" onClick={cancel}>{t('rdm.cancel')}</button>}
        {phase === 'on' && (
          <>
            {conn.account && (
              <dl className="aic-dl">
                <div><dt className="nw">{t('rdm.account')}</dt><dd className="ell">{accountEmail(conn.account) ?? t('rdm.chip.on')}</dd></div>
              </dl>
            )}
            <button type="button" className="aic-ghost m-press nw" onClick={() => void unlink()}>{t('aiSet.unlink')}</button>
          </>
        )}
      </section>

      {children}

      <MeGroup label="AI" delay={250}>
        <MeRow label={t('aiSet.title')} sub={!consent ? t('aiSet.off') : linked ? t('aiSet.on') : t('aiSet.needLink')}
          right={<Switch checked={consent} onChange={toggleAI} label={t('aiSet.title')} disabled={!!run} />} />
        {consent && lastError && (
          <div className="aic-error" role="status">
            <b>{t('aiSet.lastError', { where: t(`aiSet.where.${lastError.where}` as 'aiSet.where.home'), date: shortMonthDay(lastError.at.slice(0, 10)), time: lastError.at.slice(11, 16) })}</b>
            <span>{coachError(new Error(lastError.code))}</span>
          </div>
        )}
        {(connError || conn.connected) && !run && <MeRow label={t('aiSet.resetLink')} sub={t('aiSet.resetLinkSub')} onClick={() => void resetLink()} />}
        <MeRow label={t('aiSet.info')} onClick={() => openSheet('info')} />
        <MeRow label={t('aiSet.reset')} sub={t('aiSet.resetSub')} onClick={() => void resetLayout()} />
        {/* AI 상담 기록 — AI를 꺼도 보고 지울 수 있게(스펙 9.3) */}
        <MeRow label={t('rdc.set.memory')} onClick={() => navigate('/ai-chat/memory')} />
        <MeRow label={t('rdc.set.past')} onClick={() => navigate('/ai-chat/past')} />
        <MeRow label={t('rdc.set.clear')} sub={t('rdc.set.clearSub')} onClick={() => void clearChats()} />
      </MeGroup>

      {sheet && <AIConsentSheet mode={sheet} closing={sheetMotion.closing} onEnable={startFromSheet} onClose={closeSheet} />}
      {toast && createPortal(
        <div className="aic-toast" role="status">
          <span className="aic-toast-dot" aria-hidden />
          <span className="aic-toast-txt"><b>{t('rdm.toast.title')}</b><span>{t('rdm.toast.sub')}</span></span>
          <button type="button" className="aic-toast-open nw" onClick={() => { setToast(false); navigate('/ai-routines') }}>{t('rdm.toast.open')}</button>
        </div>,
        document.body,
      )}
    </>
  )
}
