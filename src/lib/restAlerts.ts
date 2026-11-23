import { cancelRestEndNotification, clearDeliveredRestNotification } from './restTimerNative'
import { stopRestOverlay } from './restOverlayNative'
import { stopRestLiveActivity } from './restLiveActivityNative'
import { clearRestNotification } from './notify'

/**
 * 운동이 끝나거나 지워질 때 휴식 알림을 전부 끈다: 예약된 휴식 끝 알림·이미 뜬 알림(네이티브·웹),
 * 안드로이드 플로팅 팝업, iOS Live Activity. 운동 화면이 바로 사라지면 endsAt 변화로 끄는 훅이 돌 틈이 없어 따로 부른다.
 */
export function stopRestAlerts(): void {
  const quiet = (p: Promise<void>) => { p.catch(() => { /* 이미 꺼져 있으면 그만 */ }) }
  quiet(cancelRestEndNotification())
  quiet(clearDeliveredRestNotification())
  quiet(stopRestOverlay())
  quiet(stopRestLiveActivity())
  quiet(clearRestNotification())
}
