interface Props {
  secondsLeft: number
  /** 이번 휴식 총 시간(초). 0이면 링은 비운다. */
  total: number
  onAddTime: () => void
  onSkip: () => void
}

/** 운동 중 하단 어두운 휴식 바(디자인 프레임 6): 원형 카운트다운 링 + +30초 / 건너뛰기. */
export default function RestTimerBar({ secondsLeft, total, onAddTime, onSkip }: Props) {
  const frac = total > 0 ? Math.min(1, secondsLeft / total) : 0
  const mmss = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
  return (
    <div className="timer">
      <div aria-hidden style={{
        flex: '0 0 auto', width: 42, height: 42, borderRadius: '50%',
        display: 'grid', placeItems: 'center',
        background: `conic-gradient(var(--accent) ${frac * 360}deg, #334155 0)`,
      }}>
        <span style={{
          width: 32, height: 32, borderRadius: '50%', background: 'var(--ink)',
          display: 'grid', placeItems: 'center',
          fontSize: 13, fontWeight: 800, color: '#fff',
          fontVariantNumeric: 'tabular-nums', fontFamily: 'var(--font-num)',
        }}>{mmss}</span>
      </div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>휴식 중</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--slate-400)' }}>다음 세트까지 잠깐 쉬어요</div>
      </div>
      <button onClick={onAddTime}>+30초</button>
      <button className="light" onClick={onSkip}>건너뛰기</button>
    </div>
  )
}
