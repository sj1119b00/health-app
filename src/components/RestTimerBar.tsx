interface Props {
  secondsLeft: number
  /** 이번 휴식 총 시간(초). 0이면 링은 비운다. */
  total: number
  onAddTime: () => void
  onSkip: () => void
}

/** 운동 중 큰 원형 휴식 타이머 카드(최종 시안 .timercard): 어두운 네이비 + conic 링 + +30초 / 건너뛰기. */
export default function RestTimerBar({ secondsLeft, total, onAddTime, onSkip }: Props) {
  const frac = total > 0 ? Math.min(1, secondsLeft / total) : 0
  const mmss = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
  return (
    <div style={{
      background: '#111a2e', borderRadius: 24, padding: '20px 18px', marginBottom: 14,
      boxShadow: '0 18px 40px -22px rgba(15,23,42,.55)',
    }}>
      <div style={{ textAlign: 'center', color: '#fff', fontSize: 16, fontWeight: 800, marginBottom: 4 }}>
        휴식 중 · 다음 세트까지
      </div>
      <div aria-hidden style={{
        width: 184, height: 184, borderRadius: '50%', margin: '8px auto 16px',
        display: 'grid', placeItems: 'center',
        background: `conic-gradient(var(--accent) ${frac * 360}deg, #2c3a55 0)`,
      }}>
        <div style={{
          width: 148, height: 148, borderRadius: '50%', background: '#111a2e',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontFamily: 'var(--font-num)', fontVariantNumeric: 'tabular-nums', fontSize: 48, fontWeight: 900, color: '#fff', lineHeight: 1 }}>{mmss}</span>
          <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600, marginTop: 4 }}>남음</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button onClick={onAddTime} style={{ flex: 1, minHeight: 54, borderRadius: 15, border: 'none', fontWeight: 800, fontSize: 15, background: '#2c3a55', color: '#fff', boxShadow: 'none' }}>+30초</button>
        <button onClick={onSkip} style={{ flex: 1, minHeight: 54, borderRadius: 15, border: 'none', fontWeight: 800, fontSize: 15, background: '#fff', color: 'var(--ink)', boxShadow: 'none' }}>건너뛰기</button>
      </div>
    </div>
  )
}
