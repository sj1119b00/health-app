import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { loadCoach } from '../ai/storage'
import { ensureModel } from '../ai/aiSwitch'
import { recordAIError } from '../ai/lastError'

/** 전송 동의 + ChatGPT 연결 + 플랜 사용 허락이 모두 있을 때만 AI 홈을 켠다(Hermes 에이전트 홈과 같은 조건). */
// 개발 서버 전용 화면 확인 스위치(VITE_HOME_AI_PREVIEW=1). 출시 빌드에서는 import.meta.env.DEV가 false라 제거된다.
const PREVIEW = import.meta.env.DEV && import.meta.env.VITE_HOME_AI_PREVIEW === '1'

/**
 * 홈 헤더 AI 칩용 실제 상태.
 * hidden = AI를 쓸 수 없는 빌드(웹 등 — 설정 › AI 그룹도 숨겨지는 조건) 또는 아직 확인 전,
 * off = 동의 안 함, needLink = 동의했지만 연결·플랜 허락이 없음, ok = 사용 가능, fail = 연결 상태 확인 자체가 실패.
 */
export type AIStatus = 'hidden' | 'off' | 'needLink' | 'ok' | 'fail'

export function useAIStatus(provider: Provider = nativeProvider): AIStatus {
  const [status, setStatus] = useState<AIStatus>(PREVIEW ? 'ok' : 'hidden')
  useEffect(() => {
    if (PREVIEW) return
    let alive = true, generation = 0
    const sync = () => {
      const current = ++generation
      provider.getChatGPTConnection()
        .then(async (c) => {
          if (!c.supported) { if (alive && current === generation) setStatus('hidden'); return }
          const consent = loadCoach().consent
          const ok = !!(consent && c.connected && c.planEnabled)
          if (ok) await ensureModel(provider).catch(() => {}) // 모델이 비면 모든 AI 요청이 MODEL_REQUIRED로 실패한다
          if (alive && current === generation) setStatus(ok ? 'ok' : consent ? 'needLink' : 'off')
        })
        .catch((e) => { recordAIError('connection', e); if (alive && current === generation) setStatus('fail') })
    }
    sync()
    window.addEventListener('gritset-coach', sync)
    window.addEventListener('focus', sync)
    return () => { alive = false; generation++; window.removeEventListener('gritset-coach', sync); window.removeEventListener('focus', sync) }
  }, [provider])
  return status
}

export function useAIReady(provider: Provider = nativeProvider): boolean {
  return useAIStatus(provider) === 'ok'
}
