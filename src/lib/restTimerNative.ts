import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

const REST_NOTIF_ID = 1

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
      title: '휴식 끝! 💪',
      body: '다음 세트를 시작하세요.',
      schedule: { at: sched.at, allowWhileIdle: true },
    }],
  })
}

/** 예약된 휴식 끝 알림 취소(완료/건너뛰기/+30초 재예약 전). */
export async function cancelRestEndNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIF_ID }] })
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
