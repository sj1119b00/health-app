import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { loadCoach } from '../ai/storage'

/** 전송 동의 + ChatGPT 연결 + 플랜 사용 허락이 모두 있을 때만 AI 홈을 켠다(Hermes AgentHomeBoundary와 같은 조건). */
// 개발 서버 전용 화면 확인 스위치(VITE_HOME_AI_PREVIEW=1). 출시 빌드에서는 import.meta.env.DEV가 false라 제거된다.
const PREVIEW = import.meta.env.DEV && import.meta.env.VITE_HOME_AI_PREVIEW === '1'

export function useAIReady(provider: Provider = nativeProvider): boolean {
  const [ready, setReady] = useState(PREVIEW)
  useEffect(() => {
    if (PREVIEW) return
    let alive = true, generation = 0
    const sync = () => {
      const current = ++generation
      if (!loadCoach().consent) { setReady(false); return }
      provider.getChatGPTConnection()
        .then((c) => { if (alive && current === generation) setReady(!!(loadCoach().consent && c.supported && c.connected && c.planEnabled)) })
        .catch(() => { if (alive && current === generation) setReady(false) })
    }
    sync()
    window.addEventListener('gritset-coach', sync)
    window.addEventListener('focus', sync)
    return () => { alive = false; generation++; window.removeEventListener('gritset-coach', sync); window.removeEventListener('focus', sync) }
  }, [provider])
  return ready
}
