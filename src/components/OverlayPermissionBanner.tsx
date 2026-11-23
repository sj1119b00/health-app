import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { hasOverlayPermission, requestOverlayPermission } from '../lib/restOverlayNative'
import { t } from '../i18n'
import { isSnoozed, snooze } from './bannerSnooze'

/**
 * '다른 앱 위에 표시'(오버레이) 권한이 없을 때만, 운동 화면에 켜기 안내를 띄운다.
 * 권한이 있어야 휴식 타이머 플로팅 팝업이 다른 앱 위에 뜬다. 웹/권한있음/닫음이면 아무것도 안 보임.
 * 닫으면 14일 동안 다시 안 뜬다(bannerSnooze).
 * (메모리 ux-automatic-surfacing: 알맞은 순간에 보여주되, 켜는 건 사용자.)
 */
export default function OverlayPermissionBanner() {
  const [granted, setGranted] = useState(true) // 확인 전·웹에선 숨김
  const [dismissed, setDismissed] = useState(() => isSnoozed('overlay'))

  useEffect(() => {
    let alive = true
    const check = () => { void hasOverlayPermission().then((g) => { if (alive) setGranted(g) }) }
    check()
    // 설정에서 권한을 켜고 앱으로 돌아오면 다시 확인 → 배너가 사라진다.
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { alive = false; document.removeEventListener('visibilitychange', onVisible) }
  }, [])

  // 오버레이는 안드로이드 전용 기능 → 다른 플랫폼(iOS·웹)에선 배너를 띄우지 않는다.
  if (Capacitor.getPlatform() !== 'android' || granted || dismissed) return null

  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, background: 'var(--accent-tint)' }}>
      <span aria-hidden style={{ fontSize: 18 }}>📌</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{t('banner.overlay.title')}</div>
        <div className="small-muted" style={{ fontSize: 11 }}>{t('banner.overlay.desc')}</div>
      </div>
      <button className="hchip" style={{ background: 'var(--accent)', color: '#fff' }}
        onClick={() => void requestOverlayPermission()}>{t('banner.turnOn')}</button>
      <button className="hchip muted-chip" aria-label={t('common.dismissGuide')} onClick={() => { snooze('overlay'); setDismissed(true) }}>✕</button>
    </div>
  )
}
