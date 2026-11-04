import { useEffect, useState } from 'react'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from './controller'
import { enableAI, markAIAsked, shouldOfferAI } from './aiSwitch'
import { coachError } from './copy'
import { appAlert } from '../lib/dialog'
import AIConsentSheet from './AIConsentSheet'

/** 홈에서 한 번만 여는 AI 첫 사용 안내. "지금은 안 할게요" = 꺼진 채로, 다시 묻지 않음(설정에서 켤 수 있음). */
export default function AIFirstOffer({ workouts, blocked, provider = nativeProvider }: { workouts: number; blocked: boolean; provider?: Provider }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (blocked || workouts === 0) return
    let alive = true
    provider.getChatGPTConnection().then((c) => { if (alive && shouldOfferAI(c, workouts)) setOpen(true) }).catch(() => {})
    return () => { alive = false }
  }, [blocked, workouts, provider])
  if (!open) return null
  async function enable() {
    setBusy(true)
    try { await enableAI(provider) } catch (e) { await appAlert(coachError(e)) } finally { setBusy(false); setOpen(false) }
  }
  return <AIConsentSheet mode="ask" busy={busy} onEnable={() => void enable()} onClose={() => { markAIAsked(); setOpen(false) }} />
}
