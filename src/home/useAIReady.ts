import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { loadCoach } from '../ai/storage'
import { ensureModel } from '../ai/aiSwitch'
import { recordAIError } from '../ai/lastError'

// 개발 서버 전용 화면 확인 스위치(VITE_HOME_AI_PREVIEW=1). 출시 빌드에서는 import.meta.env.DEV가 false라 제거된다.
const PREVIEW = import.meta.env.DEV && import.meta.env.VITE_HOME_AI_PREVIEW === '1'

/**
 * AI 상태: 'checking' = 아직 확인 중(화면을 단정하지 않는다), 'unsupported' = 이 기기·빌드에선 AI 자체가 없음(웹 등),
 * 'off' = 지원하지만 동의·연결·플랜 중 하나가 없음, 'ready' = 전송 동의 + ChatGPT 연결 + 플랜 사용 허락이 모두 있음.
 */
export type AIStatus = 'checking' | 'unsupported' | 'off' | 'ready'

export function useAIStatus(provider: Provider = nativeProvider): AIStatus {
  const [status, setStatus] = useState<AIStatus>(PREVIEW ? 'ready' : 'checking')
  useEffect(() => {
    if (PREVIEW) return
    let alive = true, generation = 0
    const sync = () => {
      const current = ++generation
      provider.getChatGPTConnection()
        .then(async (c) => {
          if (!c.supported) { if (alive && current === generation) setStatus('unsupported'); return }
          const ok = !!(loadCoach().consent && c.connected && c.planEnabled)
          if (ok) await ensureModel(provider).catch(() => {}) // 모델이 비면 모든 AI 요청이 MODEL_REQUIRED로 실패한다
          if (alive && current === generation) setStatus(ok ? 'ready' : 'off')
        })
        .catch((e) => { if (loadCoach().consent) recordAIError('connection', e); if (alive && current === generation) setStatus('off') })
    }
    sync()
    window.addEventListener('gritset-coach', sync)
    window.addEventListener('focus', sync)
    return () => { alive = false; generation++; window.removeEventListener('gritset-coach', sync); window.removeEventListener('focus', sync) }
  }, [provider])
  return status
}

/** 전송 동의 + ChatGPT 연결 + 플랜 사용 허락이 모두 있을 때만 AI 홈을 켠다(Hermes 에이전트 홈과 같은 조건). */
export function useAIReady(provider: Provider = nativeProvider): boolean {
  return useAIStatus(provider) === 'ready'
}
