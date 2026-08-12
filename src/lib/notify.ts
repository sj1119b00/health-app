// 휴식 타이머 종료를 다른 앱을 보는 중에도 알리기 위한 시스템 알림.
// 알림 탭 → 앱 복귀는 public/sw-notify.js(서비스워커)에서 처리한다.

import { t } from '../i18n'

const TAG = 'rest-timer'

/** 사용자 제스처(운동 시작 탭)에서 호출. 아직 묻지 않았을 때만 권한을 요청한다. */
export function requestNotifyPermission(): void {
  try {
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission()
    }
  } catch { /* 무시 */ }
}

// dev 환경 등 서비스워커가 영영 준비되지 않는 경우에 매달리지 않게 3초 제한
function swReady(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null)
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
  ])
}

/** 휴식 끝 알림 표시. 권한이 없거나 서비스워커가 없으면 조용히 넘어간다. */
export async function notifyRestDone(): Promise<void> {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    const reg = await swReady()
    if (!reg) return
    if (document.visibilityState === 'visible') return // 기다리는 사이 이미 돌아왔으면 띡 소리로 충분
    await reg.showNotification(t('notif.restDone.title'), {
      body: t('notif.restDone.webBody'),
      tag: TAG, // 같은 태그면 알림이 쌓이지 않고 교체된다
      renotify: true, // 교체될 때도 소리/진동을 다시 울린다 (없으면 두 번째부터 무음)
      icon: 'icon-192.png',
      vibrate: [300, 100, 300],
    } as NotificationOptions)
  } catch { /* 무시 */ }
}

/** 알림을 탭하지 않고 앱으로 돌아온 경우, 트레이에 남은 휴식 끝 알림을 정리한다. */
export async function clearRestNotification(): Promise<void> {
  try {
    const reg = await swReady()
    if (!reg) return
    const list = await reg.getNotifications({ tag: TAG })
    list.forEach((n) => n.close())
  } catch { /* 무시 */ }
}
