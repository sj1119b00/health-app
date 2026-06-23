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
      background: '#111a2e', borderRadius: 20, padding: '14px 16px',
      boxShadow: '0 18px 40px -22px rgba(15,23,42,.55)',
    }}>
      <div style={{ textAlign: 'center', color: '#fff', fontSize: 14, fontWeight: 800, marginBottom: 3 }}>
        휴식 중 · 다음 세트까지
      </div>
      <div aria-hidden style={{
        width: 122, height: 122, borderRadius: '50%', margin: '6px auto 12px',
        display: 'grid', placeItems: 'center',
        background: `conic-gradient(var(--accent) ${frac * 360}deg, #2c3a55 0)`,
      }}>
        <div style={{
          width: 98, height: 98, borderRadius: '50%', background: '#111a2e',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontFamily: 'var(--font-num)', fontVariantNumeric: 'tabular-nums', fontSize: 32, fontWeight: 900, color: '#fff', lineHeight: 1 }}>{mmss}</span>
          <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, marginTop: 3 }}>남음</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={onAddTime} style={{ flex: 1, minHeight: 44, borderRadius: 13, border: 'none', fontWeight: 800, fontSize: 14, background: '#2c3a55', color: '#fff', boxShadow: 'none' }}>+30초</button>
        <button onClick={onSkip} style={{ flex: 1, minHeight: 44, borderRadius: 13, border: 'none', fontWeight: 800, fontSize: 14, background: '#fff', color: 'var(--ink)', boxShadow: 'none' }}>건너뛰기</button>
      </div>
    </div>
  )
}
