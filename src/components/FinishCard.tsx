import { useEffect, useState } from 'react'
import { formatElapsed } from '../lib/duration'
import { gritTier } from '../logic/grit'

interface Props {
  /** 저장한 운동 이름(루틴명/부위). 예: "가슴" */
  title: string
  doneSets: number
  totalVolume: number
  /** 총 운동 시간(초). 있으면 "⏱ N분"을 함께 표시. */
  durationSec?: number
  gritGain?: number
  gritScore?: number
  onHome: () => void
  /** 없으면 "기록에서 보기" 버튼을 숨긴다(데모 세션은 기록 화면에서 제외되므로 빈 기록으로 보내지 않기 위함). */
  onHistory?: () => void
}

/** 운동 완료 화면(디자인 프레임 8): ⏱ 시간 · 완료 세트 · 총 볼륨 요약 후 홈/기록으로. */
export default function FinishCard({ title, doneSets, totalVolume, durationSec, gritGain, gritScore, onHome, onHistory }: Props) {
  const showGrit = gritGain != null && gritGain > 0 && gritScore != null
  const tier = showGrit ? gritTier(gritScore!) : null
  const tierUp = showGrit ? gritTier(gritScore! - gritGain!).name !== tier!.name : false

  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!showGrit) return
    // reduced-motion 존중 (jsdom엔 matchMedia가 없을 수 있어 가드 — Grit.tsx와 동일 관용구)
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(gritScore!); return }
    const to = gritScore!, from = Math.max(0, to - gritGain!), t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 600)
      setShown(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [showGrit, gritScore, gritGain])
  return (
    <div style={{ minHeight: '70vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 12px' }}>
      <div style={{ width: 96, height: 96, borderRadius: '50%', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 36px -14px rgba(34,197,94,.45)' }}>
        <span style={{ fontSize: 48, fontWeight: 800, color: '#fff' }}>✓</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--ink)', marginTop: 24, letterSpacing: '-0.01em' }}>잘했어요!</div>
      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)', marginTop: 5 }}>{title} 기록을 저장했어요</div>

      <div className="stat-grid" style={{ width: '100%', marginTop: 24 }}>
        {durationSec != null && (
          <div className="stat"><div className="v">{formatElapsed(durationSec)}</div><div className="l">운동 시간</div></div>
        )}
        <div className="stat"><div className="v">{doneSets}</div><div className="l">완료 세트</div></div>
        <div className="stat"><div className="v accent">{totalVolume.toLocaleString()}</div><div className="l">볼륨(kg)</div></div>
      </div>

      {showGrit && (
        <div style={{ width: '100%', marginTop: 18, padding: '14px 16px', borderRadius: 16, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>
            {tierUp ? `칭호 상승! ${tier!.name} 🎉` : `그릿 ${tier!.name}`}
          </div>
          <div className="num-font" style={{ fontSize: 30, fontWeight: 900, color: 'var(--accent)', lineHeight: 1.1, marginTop: 4 }}>
            {shown.toLocaleString()} <span style={{ fontSize: 15 }}>GRIT</span>
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--green-600)', marginTop: 2 }}>+{gritGain} GRIT</div>
        </div>
      )}

      <button className="dark block" style={{ marginTop: 28 }} onClick={onHome}>홈으로</button>
      {onHistory && <button className="ghost" style={{ marginTop: 12 }} onClick={onHistory}>기록에서 보기</button>}
    </div>
  )
}
