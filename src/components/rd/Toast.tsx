import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { setToastListener } from './toastBus'
import './ui.css'

/**
 * 전역 짧은 토스트(화면이 바뀌어도 보인다) — 예: AI 상담에서 [이 루틴으로 시작]을 눌러 운동 화면으로 넘어갈 때
 * "상담을 끝내고 운동을 시작해요 · 요약은 지난 상담에". 보내기는 toastBus.showToast.
 */
export function ToastHost() {
  const [msg, setMsg] = useState<{ text: string; at: number } | null>(null)
  useEffect(() => { setToastListener((text) => setMsg({ text, at: Date.now() })); return () => setToastListener(null) }, [])
  useEffect(() => {
    if (!msg) return
    const id = setTimeout(() => setMsg(null), 3200)
    return () => clearTimeout(id)
  }, [msg])
  return msg ? createPortal(<div key={msg.at} className="rd-toast" role="status">{msg.text}</div>, document.body) : null
}
