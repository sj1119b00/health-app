import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import { isChatGPTAvailable } from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { loadCoach } from '../ai/storage'
import { ensureModel } from '../ai/aiSwitch'
import { recordAIError } from '../ai/lastError'

// 개발 서버 전용 화면 확인 스위치(VITE_HOME_AI_PREVIEW=1). 출시 빌드에서는 import.meta.env.DEV가 false라 제거된다.
const PREVIEW = import.meta.env.DEV && import.meta.env.VITE_HOME_AI_PREVIEW === '1'

/**
 * AI 상태: 'checking' = 아직 확인 중(화면을 단정하지 않는다), 'unsupported' = 이 기기·빌드에선 AI 자체가 없음(웹 등 — 나 › AI 그룹도 숨겨지는 조건),
 * 'off' = 동의 안 함, 'needLink' = 동의했지만 ChatGPT 연결·플랜 허락이 없음, 'fail' = 연결 상태 확인 자체가 실패(동의한 사용자만),
 * 'ready' = 전송 동의 + ChatGPT 연결 + 플랜 사용 허락이 모두 있음. 'ready'가 아니면 AI 기능은 쓰지 않는다.
 */
export type AIStatus = 'checking' | 'unsupported' | 'off' | 'needLink' | 'fail' | 'ready'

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
          const consent = loadCoach().consent
          const ok = !!(consent && c.connected && c.planEnabled)
          if (ok) await ensureModel(provider).catch(() => {}) // 모델이 비면 모든 AI 요청이 MODEL_REQUIRED로 실패한다
          if (alive && current === generation) setStatus(ok ? 'ready' : consent ? 'needLink' : 'off')
        })
        .catch((e) => {
          const consent = loadCoach().consent
          if (consent) recordAIError('connection', e)
          if (alive && current === generation) setStatus(consent ? 'fail' : 'off')
        })
    }
    sync()
    window.addEventListener('gritset-coach', sync)
    window.addEventListener('focus', sync)
    return () => { alive = false; generation++; window.removeEventListener('gritset-coach', sync); window.removeEventListener('focus', sync) }
  }, [provider])
  return status
}

/** 이 기기·빌드에서 AI를 쓸 수 있는지(바로 판단 — 기다림 없이 그리는 하단 바용). false면 useAIStatus도 'unsupported'. */
export const aiSupported = (): boolean => PREVIEW || isChatGPTAvailable()

/** 전송 동의 + ChatGPT 연결 + 플랜 사용 허락이 모두 있을 때만 AI 홈을 켠다(Hermes 에이전트 홈과 같은 조건). */
export function useAIReady(provider: Provider = nativeProvider): boolean {
  return useAIStatus(provider) === 'ready'
}
