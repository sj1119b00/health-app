import { useEffect } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { t } from '../i18n'

interface RestOverlayPlugin {
  hasOverlayPermission(): Promise<{ granted: boolean }>
  requestOverlayPermission(): Promise<void>
  startRestOverlay(opts: { remainingMs: number; notifTitle?: string; channelName?: string }): Promise<void>
  stopRestOverlay(): Promise<void>
}

const RestOverlay = registerPlugin<RestOverlayPlugin>('RestOverlay')

// 오버레이는 안드로이드 전용. iOS도 isNativePlatform()이 true라 플랫폼을 명시해야
// iOS에서 안드로이드 전용 플러그인을 호출해 에러나는 일을 막는다(iOS는 Live Activity가 담당).
const isAndroid = () => Capacitor.getPlatform() === 'android'

/** 오버레이를 띄워야 하는 상태인지(순수). 미래 시각이면 true. */
export function overlayShouldRun(endsAt: number | null, now: number): boolean {
  return !!endsAt && endsAt > now
}

/** '다른 앱 위에 표시' 권한 여부. 안드로이드가 아니면 false. */
export async function hasOverlayPermission(): Promise<boolean> {
  if (!isAndroid()) return false
  return (await RestOverlay.hasOverlayPermission()).granted
}

/** 권한 설정 화면 띄우기. 안드로이드가 아니면 no-op. */
export async function requestOverlayPermission(): Promise<void> {
  if (!isAndroid()) return
  await RestOverlay.requestOverlayPermission()
}

/** 휴식 시작 시 플로팅 오버레이(+알림 카운트다운) 시작. 안드로이드가 아니면 no-op. */
export async function startRestOverlay(endsAt: number): Promise<void> {
  if (!isAndroid()) return
  const remainingMs = endsAt - Date.now() // 앱 안 타이머와 동일한 시계로 남은시간 계산 → 표시 일치
  if (remainingMs <= 0) return
  await RestOverlay.startRestOverlay({
    remainingMs,
    notifTitle: t('notif.overlay.title'),      // ko '휴식 중' / en 'Resting'
    channelName: t('notif.overlay.channel'),   // ko '휴식 타이머' / en 'Rest timer'
  })
}

/** 휴식 끝/건너뛰기 시 오버레이 중지. 안드로이드가 아니면 no-op. */
export async function stopRestOverlay(): Promise<void> {
  if (!isAndroid()) return
  await RestOverlay.stopRestOverlay()
}

/** endsAt 변화에 따라 오버레이 시작/중지. 휴식 시작=시작, 끝/없음=중지. */
export function useRestOverlay(endsAt: number | null): void {
  useEffect(() => {
    if (overlayShouldRun(endsAt, Date.now())) void startRestOverlay(endsAt!)
    else void stopRestOverlay()
  }, [endsAt])
}
