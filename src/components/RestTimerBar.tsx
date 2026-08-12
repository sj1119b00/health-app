import { t } from '../i18n'

interface Props {
  secondsLeft: number
  /** 이번 휴식 총 시간(초). 0이면 링은 비운다. */
  total: number
  onAddTime: () => void
  onSkip: () => void
}

/** 운동 중 컴팩트 휴식 타이머 바(디자인 B): 어두운 가로 바 + 64px conic 링 + +30초 / 건너뛰기. */
export default function RestTimerBar({ secondsLeft, total, onAddTime, onSkip }: Props) {
  const frac = total > 0 ? Math.min(1, secondsLeft / total) : 0
  const mmss = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
  return (
    <div style={{ background: '#0f172a', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 15 }}>
      <div aria-hidden style={{
        position: 'relative', width: 64, height: 64, flex: '0 0 auto', borderRadius: '50%',
        background: `conic-gradient(#f59e0b ${frac * 360}deg, #2b3647 0)`,
      }}>
        <div style={{
          position: 'absolute', inset: 5, borderRadius: '50%', background: '#0f172a',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-num)', fontVariantNumeric: 'tabular-nums', fontSize: 19, fontWeight: 800, color: '#fff',
        }}>{mmss}</div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>{t('rest.inProgress')}</div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: '#94a3b8', marginTop: 2 }}>{t('rest.autoNext')}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '0 0 auto' }}>
        {/* 운동 중(땀 찬 손) 조작 대상이라 히트 영역 42px 이상 확보 */}
        <button onClick={onAddTime} style={{ fontSize: 13, fontWeight: 700, color: '#fff', background: '#334155', borderRadius: 9, padding: '10px 16px', border: 'none', minHeight: 42, boxShadow: 'none' }}>{t('rest.add30')}</button>
        <button onClick={onSkip} style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', background: '#fff', borderRadius: 9, padding: '10px 16px', border: 'none', minHeight: 42, boxShadow: 'none' }}>{t('rest.skip')}</button>
      </div>
    </div>
  )
}
