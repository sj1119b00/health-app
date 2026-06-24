import { useEffect } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'

interface RestLiveActivityPlugin {
  /** endsAt(epoch ms)로 Live Activity 시작 또는 갱신. */
  start(opts: { endsAt: number }): Promise<void>
  /** Live Activity 종료. */
  stop(): Promise<void>
}

const RestLiveActivity = registerPlugin<RestLiveActivityPlugin>('RestLiveActivity')

const isIOS = () => Capacitor.getPlatform() === 'ios'

/** Live Activity를 띄워야 하는 상태인지(순수). 미래 시각이면 true. */
export function liveActivityShouldRun(endsAt: number | null, now: number): boolean {
  return !!endsAt && endsAt > now
}

/** 휴식 시작/갱신. iOS가 아니면 no-op. 이미 지난 시각이면 시작 안 함. */
export async function startRestLiveActivity(endsAt: number): Promise<void> {
  if (!isIOS()) return
  if (endsAt <= Date.now()) return
  await RestLiveActivity.start({ endsAt }) // 종료 시각만 넘기면 OS가 자체 카운트다운
}

/** 휴식 끝/건너뛰기 시 Live Activity 종료. iOS가 아니면 no-op. */
export async function stopRestLiveActivity(): Promise<void> {
  if (!isIOS()) return
  await RestLiveActivity.stop()
}

/** endsAt 변화에 따라 Live Activity 시작/갱신/종료. 휴식 시작=시작, +30초=갱신, 끝/없음=종료. */
export function useRestLiveActivity(endsAt: number | null): void {
  useEffect(() => {
    if (liveActivityShouldRun(endsAt, Date.now())) void startRestLiveActivity(endsAt!)
    else void stopRestLiveActivity()
  }, [endsAt])
}
