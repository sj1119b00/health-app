import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { t } from '../i18n'

const REST_NOTIF_ID = 1
const restNotifTitle = () => t('notif.restDone.title')
const restNotifBody = () => t('notif.restDone.body')

/** 휴식 끝 알림을 언제 띄울지 결정(순수). 미래면 {at}, 과거/무효면 null. */
export function restNotificationSchedule(
  endsAt: number | null,
  now: number,
): { at: Date } | null {
  if (!endsAt || endsAt <= now) return null
  return { at: new Date(endsAt) }
}

/** 휴식 시작 시 endsAt에 로컬 알림 예약. 웹에선 no-op(기존 웹 알림이 담당). */
export async function scheduleRestEndNotification(endsAt: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const sched = restNotificationSchedule(endsAt, Date.now())
  if (!sched) return
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions()
    if (req.display !== 'granted') return
  }
  await LocalNotifications.schedule({
    notifications: [{
      id: REST_NOTIF_ID,
      title: restNotifTitle(),
      body: restNotifBody(),
      schedule: { at: sched.at, allowWhileIdle: true },
    }],
  })
}

/** 예약된 휴식 끝 알림 취소(완료/건너뛰기/+30초 재예약 전). */
export async function cancelRestEndNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIF_ID }] })
}

/**
 * 알림을 탭하지 않고 앱으로 돌아온 경우, 트레이에 이미 뜬 휴식 끝 알림을 지운다.
 * cancel()은 '예약된' 알림만 지우므로 '이미 뜬' 것에는 이 API가 따로 필요하다.
 * 웹에선 no-op(notify.ts의 clearRestNotification이 담당).
 */
export async function clearDeliveredRestNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  // 휴식 알림만 지정해서 지운다. removeAllDeliveredNotifications는 cancelAll()이라
  // 휴식 오버레이 포그라운드 서비스 알림까지 건드린다.
  // (title/body는 타입상 필수일 뿐, 안드로이드 구현은 id/tag만 본다)
  await LocalNotifications.removeDeliveredNotifications({
    notifications: [{ id: REST_NOTIF_ID, title: restNotifTitle(), body: restNotifBody() }],
  })
}

// 정확한 알람은 안드로이드 전용 개념(12+에서 기본 거부, 사용자가 설정에서 켬).
// USE_EXACT_ALARM(자동 부여)은 Play 제한 권한이라 쓰지 않는다 — AndroidManifest 주석 참고.
const isAndroid = () => Capacitor.getPlatform() === 'android'

/**
 * 휴식 끝 알림이 정시에 울릴 수 있는 상태인가.
 * 안드로이드가 아니면 물어볼 게 없으므로 true(=안내 배너 불필요).
 * 꺼져 있어도 알림이 안 오는 건 아니고, 플러그인이 부정확 알람으로 폴백해 늦게 울린다.
 */
export async function hasExactAlarmPermission(): Promise<boolean> {
  if (!isAndroid()) return true
  try {
    const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting()
    return exact_alarm === 'granted'
  } catch {
    return true // 조회 실패로 배너를 띄워 헷갈리게 하지 않는다
  }
}

/** '알람 및 리마인더' 설정 화면 띄우기. 안드로이드가 아니면 no-op. */
export async function requestExactAlarmPermission(): Promise<void> {
  if (!isAndroid()) return
  try {
    await LocalNotifications.changeExactNotificationSetting()
  } catch { /* 사용자가 그냥 돌아온 경우 등 — 무시 */ }
}

/** 포그라운드에서 휴식이 끝났을 때의 진동(네이티브). 웹에선 no-op(sound.ts vibrate가 담당). */
export async function restEndHaptic(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await Haptics.impact({ style: ImpactStyle.Medium })
}

/** endsAt 변화에 따라 알림을 예약/취소한다(휴식 시작=예약, 끝/건너뛰기=취소, +30초=재예약). */
export function useRestEndNotification(endsAt: number | null): void {
  useEffect(() => {
    if (endsAt && endsAt > Date.now()) void scheduleRestEndNotification(endsAt)
    else void cancelRestEndNotification()
  }, [endsAt])
}
