import { useEffect, useState } from 'react'
import { hasExactAlarmPermission, requestExactAlarmPermission } from '../lib/restTimerNative'
import OverlayPermissionBanner from './OverlayPermissionBanner'
import { t } from '../i18n'

/**
 * 휴식 중에 앱을 떠나도 괜찮게 해주는 권한 안내 — 한 번에 하나만.
 * 알람(끝나는 순간 알림)을 먼저, 켜거나 닫으면 그때 오버레이(화면 위 타이머)를 보여준다.
 * 둘을 동시에 쌓으면 운동 화면이 안내로 뒤덮인다.
 * (메모리 ux-automatic-surfacing: 알맞은 순간에 보여주되, 켜는 건 사용자.)
 */
export default function RestPermissionBanner() {
  const [granted, setGranted] = useState(true) // 확인 전·웹에선 숨김
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    let alive = true
    const check = () => { void hasExactAlarmPermission().then((g) => { if (alive) setGranted(g) }) }
    check()
    // 설정에서 켜고 앱으로 돌아오면 다시 확인 → 배너가 사라지고 오버레이 안내로 넘어간다.
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { alive = false; document.removeEventListener('visibilitychange', onVisible) }
  }, [])

  if (granted || dismissed) return <OverlayPermissionBanner />

  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, background: 'var(--accent-tint)' }}>
      <span aria-hidden style={{ fontSize: 18 }}>⏰</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{t('banner.restAlarm.title')}</div>
        <div className="small-muted" style={{ fontSize: 11 }}>{t('banner.restAlarm.desc')}</div>
      </div>
      <button className="hchip" style={{ background: 'var(--accent)', color: '#fff' }}
        onClick={() => void requestExactAlarmPermission()}>{t('banner.turnOn')}</button>
      <button className="hchip muted-chip" aria-label={t('common.dismissGuide')} onClick={() => setDismissed(true)}>✕</button>
    </div>
  )
}
