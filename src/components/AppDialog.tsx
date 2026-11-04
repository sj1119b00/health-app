import { useEffect, useSyncExternalStore } from 'react'
import { observeVisibleMotion, setGlobalMotionOverlay } from '../lib/motion'
import { subscribeDialog, currentDialog, answerDialog } from '../lib/dialog'

// GritSet 확인창·알림창 호스트 — 앱의 시트 언어(.sheet-backdrop/.sheet)로 렌더.
// App에 딱 한 번 마운트한다. 다른 시트(z-50)·코치마크(z-1000~1001) 위에서도
// 항상 최상단이어야 해서(막는 질문이 안내보다 우선) z-1100.

function observeGlobalDialog(el: HTMLDivElement | null) {
  setGlobalMotionOverlay(el)
  if (!el) return
  const stop = observeVisibleMotion(el)
  return () => { stop(); setGlobalMotionOverlay(null) }
}

export default function AppDialog() {
  const req = useSyncExternalStore(subscribeDialog, currentDialog)

  // ESC = 취소(알림창은 닫기). 시트가 떠 있을 때만 듣는다.
  useEffect(() => {
    if (!req) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') answerDialog(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [req])

  if (!req) return null

  return (
    <div ref={observeGlobalDialog} className="sheet-backdrop" style={{ zIndex: 1100 }} onClick={() => answerDialog(false)}>
      <div className="sheet" role="alertdialog" aria-modal="true" aria-label={req.title}
        onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: req.message ? 6 : 16 }}>{req.title}</div>
        {req.message && (
          <p className="muted" style={{ margin: '0 0 18px', fontSize: '.84rem', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
            {req.message}
          </p>
        )}
        {req.kind === 'confirm' ? (
          <>
            {/* 파괴 동작은 빨간 확인 버튼 + 포커스는 안전한 취소 쪽에 */}
            <button autoFocus={!req.danger} className="primary block"
              style={req.danger ? { background: '#DC2626' } : undefined}
              onClick={() => answerDialog(true)}>
              {req.confirmText}
            </button>
            <button autoFocus={req.danger} className="ghost block" style={{ marginTop: 6 }}
              onClick={() => answerDialog(false)}>
              {req.cancelText}
            </button>
          </>
        ) : (
          <button autoFocus className="primary block" onClick={() => answerDialog(true)}>
            {req.confirmText}
          </button>
        )}
      </div>
    </div>
  )
}
